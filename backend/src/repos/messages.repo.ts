import { and, desc, eq, lt } from 'drizzle-orm';
import { StatusCodes } from 'http-status-codes';
import {
  ErrorCode,
  MESSAGES_PAGE_SIZE,
  type Message,
  type MessagesPage,
  type SendMessageRequest,
} from '@amity/validation';
import { admin, dbAs } from '../db/index.ts';
import type { Transaction } from '../db/index.ts';
import { conversationMembers, conversations, messages, podMembers, pods } from '../db/schema.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { startChatPush } from '../push/chat.ts';
import { AmityError } from '../util/AmityError.ts';

/** Same answer for a conversation that doesn't exist and one the caller isn't in. */
const NO_CONVERSATION = () => new AmityError(StatusCodes.NOT_FOUND, 'Conversation not found.');

export const messageColumns = {
  id: messages.id,
  conversationId: messages.conversationId,
  userId: messages.userId,
  kind: messages.kind,
  body: messages.body,
  clientId: messages.clientId,
  createdAt: messages.createdAt,
};

type MessageRow = {
  id: number;
  conversationId: string;
  userId: string | null;
  kind: Message['kind'];
  body: string;
  clientId: string | null;
  createdAt: Date;
};

export const toMessage = (row: MessageRow): Message => ({
  id: row.id,
  conversationId: row.conversationId,
  senderId: row.userId,
  kind: row.kind,
  body: row.body,
  clientId: row.clientId,
  createdAt: row.createdAt.toISOString(),
});

/**
 * A pod chat is locked until the caller posts their intro, and closed to a member who left. Read
 * as the caller: row-level security shows them their own pod rows, including after they left.
 * Returns the pod when the conversation is a pod's, null for any other conversation.
 */
async function checkPodAccess(tx: Transaction, auth: AuthLocals, conversationId: string) {
  const [pod] = await tx
    .select({
      status: pods.status,
      closesAt: pods.closesAt,
      introPostedAt: podMembers.introPostedAt,
      leftAt: podMembers.leftAt,
    })
    .from(pods)
    .innerJoin(podMembers, and(eq(podMembers.podId, pods.id), eq(podMembers.userId, auth.user.id)))
    .where(eq(pods.conversationId, conversationId));
  if (!pod) return null;

  if (pod.leftAt) throw NO_CONVERSATION();
  if (!pod.introPostedAt) {
    throw new AmityError(
      StatusCodes.FORBIDDEN,
      'Post your intro to join the chat.',
      ErrorCode.IntroRequired,
    );
  }
  return pod;
}

/** One page of a conversation, newest first. `before` is the id of the oldest message already shown. */
export async function listMessages(
  auth: AuthLocals,
  conversationId: string,
  before?: number,
): Promise<MessagesPage> {
  // read as the caller: row-level security hides conversations they aren't in
  const rows = await dbAs(auth).rls(async (tx) => {
    const [conversation] = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.id, conversationId));
    if (!conversation) throw NO_CONVERSATION();
    // the chat of an ended pod stays readable, so only the intro gate and leaving apply here
    await checkPodAccess(tx, auth, conversationId);

    return (
      tx
        .select(messageColumns)
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, conversationId),
            before === undefined ? undefined : lt(messages.id, before),
          ),
        )
        .orderBy(desc(messages.id))
        // one extra row tells whether an older page exists
        .limit(MESSAGES_PAGE_SIZE + 1)
    );
  });

  const page = rows.slice(0, MESSAGES_PAGE_SIZE);
  return {
    messages: page.map(toMessage),
    nextBefore: rows.length > MESSAGES_PAGE_SIZE ? page[page.length - 1]!.id : null,
  };
}

/**
 * Saves a message from the caller. Retrying a send with the same clientId returns the message
 * already saved (`created: false`) instead of saving it twice.
 */
export async function sendMessage(
  auth: AuthLocals,
  conversationId: string,
  { body, clientId }: SendMessageRequest,
): Promise<{ message: Message; created: boolean }> {
  await dbAs(auth).rls(async (tx) => {
    const [membership] = await tx
      .select({ conversationId: conversationMembers.conversationId })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.conversationId, conversationId),
          eq(conversationMembers.userId, auth.user.id),
        ),
      );
    if (!membership) throw NO_CONVERSATION();

    const pod = await checkPodAccess(tx, auth, conversationId);
    // a pod past its close time is over even before the next drop marks it closed
    if (pod && (pod.status !== 'active' || pod.closesAt <= new Date())) {
      throw new AmityError(StatusCodes.CONFLICT, 'This pod has ended.');
    }
  });

  const [inserted] = await admin
    .insert(messages)
    .values({ conversationId, userId: auth.user.id, kind: 'user', body, clientId })
    .onConflictDoNothing({ target: [messages.userId, messages.clientId] })
    .returning(messageColumns);
  if (inserted) {
    startChatPush({ conversationId, senderId: auth.user.id, body });
    return { message: toMessage(inserted), created: true };
  }

  const [existing] = await admin
    .select(messageColumns)
    .from(messages)
    .where(and(eq(messages.userId, auth.user.id), eq(messages.clientId, clientId)));
  if (!existing) throw new Error('Message conflicted on clientId but could not be found');

  // a clientId belongs to one message; reusing it elsewhere is a client bug, not a retry
  if (existing.conversationId !== conversationId) {
    throw new AmityError(StatusCodes.CONFLICT, 'That message was already sent somewhere else.');
  }

  return { message: toMessage(existing), created: false };
}

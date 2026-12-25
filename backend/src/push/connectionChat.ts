/**
 * Pushes for the chats a reveal opens: every message in a 1-on-1 chat, and in a group chat at most
 * one per member per CHAT_PUSH_COOLDOWN_MS.
 */
import { and, eq, inArray, isNull, lte, or } from 'drizzle-orm';
import { CHAT_PUSH_COOLDOWN_MS } from '@amity/validation';
import type { Database } from '../db/index.ts';
import {
  connectionGroups,
  connections,
  conversationMembers,
  conversations,
  users,
} from '../db/schema.ts';
import type { SavedChatMessage } from './chat.ts';
import { chatMessagePush } from './events.ts';
import type { SendPushes } from './send.ts';

type Db = Pick<Database, 'select' | 'update'>;

/** Used when the sender has no first name on file. */
export const FALLBACK_CONNECTION_NAME = 'New message';

/** Pushes a saved message to the chat's other members. The caller handles errors. */
export async function pushConnectionChatMessage(
  { conversationId, senderId, body }: SavedChatMessage,
  { db, now, send }: { db: Db; now: Date; send: SendPushes },
): Promise<void> {
  const members = await db
    .select({
      kind: conversations.kind,
      connectionPodId: connections.podId,
      groupPodId: connectionGroups.podId,
      userId: conversationMembers.userId,
      firstName: users.firstName,
    })
    .from(conversations)
    .innerJoin(conversationMembers, eq(conversationMembers.conversationId, conversations.id))
    .innerJoin(users, eq(users.id, conversationMembers.userId))
    .leftJoin(connections, eq(connections.conversationId, conversations.id))
    .leftJoin(connectionGroups, eq(connectionGroups.conversationId, conversations.id))
    .where(eq(conversations.id, conversationId));
  const chat = members[0];
  // the pod they met in, which every chat push carries
  const podId = chat?.connectionPodId ?? chat?.groupPodId;
  if (!chat || !podId) return;

  let recipients = members.map((m) => m.userId).filter((id) => id !== senderId);
  if (recipients.length === 0) return;

  if (chat.kind === 'group') {
    // claiming the cooldown in one statement means two messages at once push each member once
    const claimed = await db
      .update(conversationMembers)
      .set({ lastChatPushAt: now })
      .where(
        and(
          eq(conversationMembers.conversationId, conversationId),
          inArray(conversationMembers.userId, recipients),
          or(
            isNull(conversationMembers.lastChatPushAt),
            lte(
              conversationMembers.lastChatPushAt,
              new Date(now.getTime() - CHAT_PUSH_COOLDOWN_MS),
            ),
          ),
        ),
      )
      .returning({ userId: conversationMembers.userId });
    recipients = claimed.map((c) => c.userId);
    if (recipients.length === 0) return;
  }

  const name = members.find((m) => m.userId === senderId)?.firstName?.trim();
  const senderName = !name
    ? FALLBACK_CONNECTION_NAME
    : chat.kind === 'group'
      ? `${name} in your group`
      : name;
  await send([chatMessagePush({ podId, conversationId, senderName, text: body }, recipients)]);
}

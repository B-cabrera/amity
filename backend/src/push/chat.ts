/**
 * Chat pushes: after a user or intro message is saved in a pod chat, the pod's other members who
 * can read the chat hear about it, at most once per CHAT_PUSH_COOLDOWN_MS each. Messages in any
 * other chat go to connectionChat.ts.
 */
import { and, eq, inArray, isNull, lte, or } from 'drizzle-orm';
import { CHAT_PUSH_COOLDOWN_MS } from '@amity/validation';
import { admin, type Database } from '../db/index.ts';
import { podMembers, pods, users } from '../db/schema.ts';
import { getLogger } from '../logger.ts';
import { pushConnectionChatMessage } from './connectionChat.ts';
import { chatMessagePush } from './events.ts';
import { sendPushes, type SendPushes } from './send.ts';

const logger = getLogger('push');

export interface SavedChatMessage {
  conversationId: string;
  senderId: string;
  body: string;
}

type Db = Pick<Database, 'select' | 'update'>;

/** Used when the sender has no first name on file. */
export const FALLBACK_SENDER_NAME = 'Your pod';

/**
 * Pushes a saved message to the pod's other members who posted an intro, haven't left, and whose
 * cooldown has passed, while the pod is still open. Resolves when done; never rejects.
 */
export async function pushChatMessage(
  message: SavedChatMessage,
  {
    db = admin,
    now = new Date(),
    send = sendPushes,
  }: { db?: Db; now?: Date; send?: SendPushes } = {},
): Promise<void> {
  try {
    const members = await db
      .select({
        podId: pods.id,
        status: pods.status,
        closesAt: pods.closesAt,
        userId: podMembers.userId,
        introPostedAt: podMembers.introPostedAt,
        leftAt: podMembers.leftAt,
        firstName: users.firstName,
      })
      .from(pods)
      .innerJoin(podMembers, eq(podMembers.podId, pods.id))
      .innerJoin(users, eq(users.id, podMembers.userId))
      .where(eq(pods.conversationId, message.conversationId));
    const pod = members[0];
    if (!pod) return await pushConnectionChatMessage(message, { db, now, send });
    // a pod that is over
    if (pod.status !== 'active' || pod.closesAt <= now) return;

    const candidates = members
      .filter((m) => m.userId !== message.senderId && m.introPostedAt !== null && m.leftAt === null)
      .map((m) => m.userId);
    if (candidates.length === 0) return;

    // claiming the cooldown in one statement means two messages at once push each member once
    const claimed = await db
      .update(podMembers)
      .set({ lastChatPushAt: now })
      .where(
        and(
          eq(podMembers.podId, pod.podId),
          inArray(podMembers.userId, candidates),
          or(
            isNull(podMembers.lastChatPushAt),
            lte(podMembers.lastChatPushAt, new Date(now.getTime() - CHAT_PUSH_COOLDOWN_MS)),
          ),
        ),
      )
      .returning({ userId: podMembers.userId });
    if (claimed.length === 0) return;

    const senderName =
      members.find((m) => m.userId === message.senderId)?.firstName?.trim() || FALLBACK_SENDER_NAME;
    await send([
      chatMessagePush(
        {
          podId: pod.podId,
          conversationId: message.conversationId,
          senderName,
          text: message.body,
        },
        claimed.map((c) => c.userId),
      ),
    ]);
  } catch (error) {
    logger.error(`Chat push failed: ${String(error)}`);
  }
}

/** Starts the chat push without waiting for it, so the HTTP response isn't held up. */
export function startChatPush(message: SavedChatMessage): void {
  void pushChatMessage(message);
}

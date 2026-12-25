import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { ConversationsResponse, ConversationSummary } from '@amity/validation';
import { dbAs } from '../db/index.ts';
import { conversationMembers, conversations, messages } from '../db/schema.ts';
import type { AuthLocals } from '../middlewares/auth.guard.ts';
import { messageColumns, toMessage } from './messages.repo.ts';
import { podmates } from './podmates.ts';

/** The caller's 1-on-1 and group chats, latest activity first. */
export async function listConversations(auth: AuthLocals): Promise<ConversationsResponse> {
  // read as the caller: row-level security shows only their own conversations and who is in them
  const { chats, memberRows } = await dbAs(auth).rls(async (tx) => {
    // lateral, so each chat reads one message off the index instead of its whole history
    const last = tx
      .select(messageColumns)
      .from(messages)
      .where(eq(messages.conversationId, conversations.id))
      .orderBy(desc(messages.id))
      .limit(1)
      .as('last_message');
    const chats = await tx
      .select({
        id: conversations.id,
        kind: conversations.kind,
        createdAt: conversations.createdAt,
        lastMessage: {
          id: last.id,
          conversationId: last.conversationId,
          userId: last.userId,
          kind: last.kind,
          body: last.body,
          clientId: last.clientId,
          createdAt: last.createdAt,
        },
      })
      .from(conversationMembers)
      .innerJoin(conversations, eq(conversations.id, conversationMembers.conversationId))
      .leftJoinLateral(last, sql`true`)
      .where(
        and(
          eq(conversationMembers.userId, auth.user.id),
          inArray(conversations.kind, ['direct', 'group']),
        ),
      );
    if (chats.length === 0) return { chats, memberRows: [] };

    const memberRows = await tx
      .select({
        conversationId: conversationMembers.conversationId,
        userId: conversationMembers.userId,
      })
      .from(conversationMembers)
      .where(
        and(
          inArray(
            conversationMembers.conversationId,
            chats.map((chat) => chat.id),
          ),
          ne(conversationMembers.userId, auth.user.id),
        ),
      )
      .orderBy(asc(conversationMembers.userId));
    return { chats, memberRows };
  });

  // the ids come from chats the caller is in, so reading these public profiles is allowed
  const profiles = new Map(
    (await podmates(auth, [...new Set(memberRows.map((m) => m.userId))], new Date())).map(
      (podmate) => [podmate.id, podmate],
    ),
  );
  const membersByChat = Map.groupBy(memberRows, (m) => m.conversationId);

  const summaries = chats.map(({ id, kind, createdAt, lastMessage }): ConversationSummary => ({
    id,
    kind: kind as ConversationSummary['kind'],
    members: (membersByChat.get(id) ?? []).flatMap(({ userId }) => profiles.get(userId) ?? []),
    lastMessage: lastMessage && toMessage(lastMessage),
    createdAt: createdAt.toISOString(),
  }));
  const activeAt = (chat: ConversationSummary) => chat.lastMessage?.createdAt ?? chat.createdAt;
  return {
    conversations: summaries
      // nobody left to talk to, e.g. the other person deleted their account
      .filter((chat) => chat.members.length > 0)
      .sort((a, b) => activeAt(b).localeCompare(activeAt(a)) || a.id.localeCompare(b.id)),
  };
}

import { StatusCodes } from 'http-status-codes';
import { z } from 'zod';
import { type api, listMessagesQuerySchema } from '@amity/validation';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as conversationsRepo from '../repos/conversations.repo.ts';
import * as messagesRepo from '../repos/messages.repo.ts';
import type { Handler } from '../routes/endpoint.ts';
import { AmityError } from '../util/AmityError.ts';

const NO_CONVERSATION = () => new AmityError(StatusCodes.NOT_FOUND, 'Conversation not found.');

/** An id that isn't a UUID can't name a conversation, and the database would reject it as a 500. */
function conversationIdOf(params: Record<string, string>) {
  const parsed = z.guid().safeParse(params.conversationId);
  if (!parsed.success) throw NO_CONVERSATION();
  return parsed.data;
}

export const listConversations: Handler<typeof api.conversations.list> = async (_req, res) => {
  res.json(await conversationsRepo.listConversations(getAuth(res)));
};

export const listMessages: Handler<typeof api.conversations.listMessages> = async (req, res) => {
  const conversationId = conversationIdOf(req.params);

  const query = listMessagesQuerySchema.safeParse(req.query);
  const before = query.success ? query.data.before : undefined;
  // ids are bigints, but a number past this range would reach the database as an out-of-range error
  if (!query.success || (before !== undefined && !Number.isSafeInteger(before))) {
    throw new AmityError(
      StatusCodes.BAD_REQUEST,
      query.success ? 'before must be a message id.' : query.error.issues[0]!.message,
    );
  }

  res.json(await messagesRepo.listMessages(getAuth(res), conversationId, before));
};

export const sendMessage: Handler<typeof api.conversations.sendMessage> = async (req, res) => {
  const { message, created } = await messagesRepo.sendMessage(
    getAuth(res),
    conversationIdOf(req.params),
    req.body,
  );

  res.status(created ? StatusCodes.CREATED : StatusCodes.OK).json(message);
};

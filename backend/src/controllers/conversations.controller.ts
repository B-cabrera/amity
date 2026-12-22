import { api } from '@amity/validation';
import type { Handler } from '../routes/endpoint.ts';
import { notImplemented } from '../util/notImplemented.ts';

export const listMessages: Handler<typeof api.conversations.listMessages> = notImplemented;
export const sendMessage: Handler<typeof api.conversations.sendMessage> = notImplemented;

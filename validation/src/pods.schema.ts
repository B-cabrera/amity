import { z } from 'zod';
import type { Avatar } from './user.schema.ts';

export const MESSAGE_MAX = 1000;
export const MESSAGES_PAGE_SIZE = 50;

/** M3 adds intro, prompt and link-up kinds. System messages have no sender. */
export const MESSAGE_KINDS = ['user', 'system'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const sendMessageSchema = z.object({
  body: z
    .string({ error: 'Message is required.' })
    .trim()
    .min(1, 'Message is required.')
    .max(MESSAGE_MAX, `Messages must be ${MESSAGE_MAX} characters or fewer.`),
  /** Made by the app so a retried send isn't saved twice and the live copy can replace the optimistic one. */
  clientId: z.uuid({ error: 'clientId must be a UUID.' }),
});
export type SendMessageRequest = z.input<typeof sendMessageSchema>;

/** Query string for listing messages: `before` is a message id, for the page older than it. */
export const listMessagesQuerySchema = z.object({
  before: z.coerce
    .number({ error: 'before must be a message id.' })
    .int('before must be a message id.')
    .positive('before must be a message id.')
    .optional(),
});
export type ListMessagesQuery = z.input<typeof listMessagesQuerySchema>;

export type Message = {
  id: number;
  conversationId: string;
  /** null for system messages. */
  senderId: string | null;
  kind: MessageKind;
  body: string;
  clientId: string | null;
  createdAt: string;
};

export type MessagesPage = {
  /** Newest first. */
  messages: Message[];
  /** Pass as `before` for the next, older page; null when there are no older messages. */
  nextBefore: number | null;
};

/** What podmates see of each other. Never gender, energy, neighborhood or phone. */
export type Podmate = {
  id: string;
  firstName: string;
  avatar: Avatar | null;
  age: number;
  bio: string | null;
  /** Interest slugs. */
  interests: string[];
  /** Style trait slugs. */
  traits: string[];
};

export type Pod = {
  id: string;
  conversationId: string;
  /** e.g. "You all like hiking, coffee and trivia!" */
  headline: string;
  /** Interest slugs every member picked. */
  commonInterests: string[];
  closesAt: string;
  /** Everyone in the pod, the caller included. */
  members: Podmate[];
};

export type HomeResponse = {
  /** The caller's active pod, or null between pods. */
  pod: Pod | null;
  nextDropAt: string;
  /** True when the caller was in the last drop and wasn't placed: "We couldn't find your people this week". */
  unmatchedLastDrop: boolean;
};

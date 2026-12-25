import { z } from 'zod';
import type { Avatar } from './user.schema.ts';

export const MESSAGE_MAX = 1000;
export const MESSAGES_PAGE_SIZE = 50;

/**
 * `intro`: a member's answer to the pod's intro prompt (it unlocks the chat for them).
 * `prompt`: a daily icebreaker posted by the lifecycle job. `system` and `prompt` have no sender.
 */
export const MESSAGE_KINDS = ['user', 'system', 'intro', 'prompt'] as const;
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

/** An intro is a message too: same limits, same idempotent clientId. */
export const postIntroSchema = sendMessageSchema;
export type PostIntroRequest = z.input<typeof postIntroSchema>;

/** Most podmates one member can pick (pods have at most 6 members). */
export const PICKS_MAX = 5;

/** Replaces the caller's picks in a pod. Picks stay private; only mutual ones are revealed. */
export const savePicksSchema = z.object({
  userIds: z
    .array(z.uuid({ error: 'Pick a podmate.' }))
    .max(PICKS_MAX, `Pick up to ${PICKS_MAX} people.`)
    .refine((ids) => new Set(ids).size === ids.length, 'Each person can only be picked once.'),
});
export type SavePicksRequest = z.input<typeof savePicksSchema>;
export type PicksResponse = { userIds: string[] };

/** "Did any of you link up?" */
export const LINKUP_ANSWERS = ['yes', 'no', 'planning'] as const;
export type LinkupAnswer = (typeof LINKUP_ANSWERS)[number];

export const saveCheckinSchema = z.object({
  answer: z.enum(LINKUP_ANSWERS, { error: 'Choose an answer.' }),
});
export type SaveCheckinRequest = z.input<typeof saveCheckinSchema>;
export type CheckinResponse = { answer: LinkupAnswer };

/** Why a pod dissolved before its close time. */
export const DISSOLVE_REASONS = ['few_intros', 'too_few_members'] as const;
export type DissolveReason = (typeof DISSOLVE_REASONS)[number];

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

export type PodMember = Podmate & {
  /** Only members who posted an intro can pick or be picked. */
  introPosted: boolean;
};

export type Pod = {
  id: string;
  conversationId: string;
  /** e.g. "You all like hiking, coffee and trivia!" */
  headline: string;
  /** Interest slugs every member picked. */
  commonInterests: string[];
  closesAt: string;
  /** What every member answers before the chat unlocks, e.g. "What got you into hiking?" */
  introPrompt: string;
  /** The pod dissolves if fewer than 2 members have posted an intro by then. */
  introDeadline: string;
  /** Whether the caller has posted their intro; until then the chat is locked. */
  introPosted: boolean;
  /** The caller's private picks (user ids). */
  picks: string[];
  /** Everyone still in the pod, the caller included. Members who left aren't listed. */
  members: PodMember[];
};

/** The caller's most recent pod that dissolved or closed, for the reveal and check-in. */
export type EndedPod = {
  id: string;
  status: 'dissolved' | 'closed';
  /** null when the pod closed normally. */
  dissolveReason: DissolveReason | null;
  endedAt: string;
  /** False until the job has worked out the reveal; the app shows a "revealing soon" state meanwhile. */
  revealed: boolean;
  /** Only members who posted an intro (and didn't leave) get a reveal and a check-in. */
  canCheckIn: boolean;
  checkinAnswer: LinkupAnswer | null;
};

/** Someone the caller and they picked each other. */
export type Connection = Podmate & {
  /** Their 1-on-1 chat. */
  conversationId: string;
};

/** A set of 3+ people from one pod who all picked each other. */
export type ConnectionGroup = {
  id: string;
  /** Their group chat. */
  conversationId: string;
  /** The caller included. */
  members: Podmate[];
};

export type Reveal = {
  podId: string;
  status: 'dissolved' | 'closed';
  dissolveReason: DissolveReason | null;
  /** People the caller and they picked each other. Empty: "No connections this time." */
  connections: Connection[];
  groups: ConnectionGroup[];
  canCheckIn: boolean;
  checkinAnswer: LinkupAnswer | null;
};

/** A 1-on-1 or group chat opened by a reveal. Pod chats aren't listed here; Home has them. */
export type ConversationSummary = {
  id: string;
  kind: 'direct' | 'group';
  /** Everyone in the chat except the caller. */
  members: Podmate[];
  /** null until someone writes. */
  lastMessage: Message | null;
  createdAt: string;
};

export type ConversationsResponse = {
  /** Latest activity first: the last message, or the reveal for a chat nobody has written in. */
  conversations: ConversationSummary[];
};

export type HomeResponse = {
  /** The caller's active pod, or null between pods. */
  pod: Pod | null;
  nextDropAt: string;
  /** True when the caller was in the last drop and wasn't placed: "We couldn't find your people this week". */
  unmatchedLastDrop: boolean;
  /** Set between pods when the caller's latest pod ended (and they hadn't left it); null otherwise. */
  lastPod: EndedPod | null;
};

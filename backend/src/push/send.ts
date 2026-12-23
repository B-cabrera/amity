/**
 * Sends pushes through Expo's push API with plain fetch. Sending never throws: a push is a nice
 * extra, so a failure is logged and the job or request that asked for it carries on.
 */
import type { PushData } from '@amity/validation';
import { admin } from '../db/index.ts';
import { getLogger } from '../logger.ts';
import { removeTokens, tokensFor } from '../repos/pushTokens.repo.ts';

const logger = getLogger('push');

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Expo takes at most 100 messages per request. */
export const EXPO_CHUNK_SIZE = 100;

/** One notification, to every device of each user in `userIds`. */
export interface Push {
  userIds: string[];
  title: string;
  body: string;
  data: PushData;
}

/** Sends pushes after the work that caused them is saved. Resolves when done; never rejects. */
export type SendPushes = (pushes: Push[]) => Promise<void>;

export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  sound: 'default';
  data: PushData;
}

type ExpoTicket =
  | { status: 'ok'; id: string }
  | { status: 'error'; message?: string; details?: { error?: string } };

/** POSTs one chunk of messages to Expo and returns the parsed JSON body. */
export type PostToExpo = (messages: ExpoMessage[]) => Promise<unknown>;

export const postToExpo: PostToExpo = async (messages) => {
  const response = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify(messages),
  });
  if (!response.ok) {
    throw new Error(`Expo push API answered ${response.status}: ${await response.text()}`);
  }
  return response.json();
};

type Db = Parameters<typeof tokensFor>[0];

export const chunk = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );

/** One message per device of every recipient. Users with no tokens get none. */
export async function expoMessagesFor(db: Db, pushes: Push[]): Promise<ExpoMessage[]> {
  const userIds = [...new Set(pushes.flatMap((p) => p.userIds))];
  const tokens = Map.groupBy(await tokensFor(db, userIds), (t) => t.userId);
  return pushes.flatMap(({ userIds, title, body, data }) =>
    [...new Set(userIds)].flatMap((userId) =>
      (tokens.get(userId) ?? []).map(({ token }) => ({
        to: token,
        title,
        body,
        sound: 'default' as const,
        data,
      })),
    ),
  );
}

/** Tokens in this chunk Expo says are no longer registered; other ticket errors are logged. */
function deadTokens(messages: ExpoMessage[], response: unknown): string[] {
  const tickets = (response as { data?: ExpoTicket[] } | null)?.data;
  if (!Array.isArray(tickets)) {
    logger.error(`Expo push API answered without tickets: ${JSON.stringify(response)}`);
    return [];
  }
  const dead: string[] = [];
  tickets.forEach((ticket, i) => {
    if (ticket.status !== 'error') return;
    const token = messages[i]?.to;
    if (ticket.details?.error === 'DeviceNotRegistered' && token) dead.push(token);
    else logger.error(`Push ticket error: ${ticket.details?.error ?? ''} ${ticket.message ?? ''}`);
  });
  return dead;
}

export function createSender({
  db = admin,
  post = postToExpo,
}: { db?: Db; post?: PostToExpo } = {}): SendPushes {
  return async (pushes) => {
    if (pushes.every((p) => p.userIds.length === 0)) return;
    try {
      const messages = await expoMessagesFor(db, pushes);
      const dead: string[] = [];
      for (const batch of chunk(messages, EXPO_CHUNK_SIZE)) {
        try {
          dead.push(...deadTokens(batch, await post(batch)));
        } catch (error) {
          logger.error(`Sending ${batch.length} push(es) failed: ${String(error)}`);
        }
      }
      await removeTokens(db, dead);
    } catch (error) {
      logger.error(`Sending pushes failed: ${String(error)}`);
    }
  };
}

/** The sender jobs and requests use by default. */
export const sendPushes: SendPushes = createSender();

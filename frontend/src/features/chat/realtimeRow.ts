import { MESSAGE_KINDS, type Message, type MessageKind } from '@amity/validation';

/** A `public.messages` row as Supabase Realtime sends it. */
export type MessageRow = {
  id: number | string;
  conversation_id: string;
  user_id: string | null;
  kind: string;
  body: string;
  client_id: string | null;
  created_at: string;
};

const isKind = (kind: unknown): kind is MessageKind =>
  typeof kind === 'string' && (MESSAGE_KINDS as readonly string[]).includes(kind);

/**
 * Postgres sends microseconds and a `+00:00` (or `+00`) offset; Hermes only parses up to
 * milliseconds, so the fraction is made exactly 3 digits and the offset filled out before parsing. The result matches the API's `toISOString()` form.
 */
export function normalizeTimestamp(value: string): string | null {
  const trimmed = value
    .replace(' ', 'T')
    .replace(/\.(\d+)/, (_, fraction: string) => `.${fraction.padEnd(3, '0').slice(0, 3)}`)
    .replace(/([+-]\d{2})$/, '$1:00');
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Maps a live row to the API's `Message`; null when the row isn't one we can show. */
export function rowToMessage(row: Partial<MessageRow> | null | undefined): Message | null {
  if (!row) return null;
  const id = Number(row.id);
  const createdAt = typeof row.created_at === 'string' ? normalizeTimestamp(row.created_at) : null;
  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    typeof row.conversation_id !== 'string' ||
    typeof row.body !== 'string' ||
    !isKind(row.kind) ||
    !createdAt
  ) {
    return null;
  }

  return {
    id,
    conversationId: row.conversation_id,
    senderId: row.user_id ?? null,
    kind: row.kind,
    body: row.body,
    clientId: row.client_id ?? null,
    createdAt,
  };
}

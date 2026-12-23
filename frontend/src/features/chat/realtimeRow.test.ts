import { describe, expect, it } from 'vitest';
import { normalizeTimestamp, rowToMessage } from './realtimeRow';

const row = {
  id: 12,
  conversation_id: '7b1f8f8e-6d7a-4c39-9f5e-0a8d0d6c2a11',
  user_id: 'u1',
  kind: 'user',
  body: 'hi all',
  client_id: '3f0c8a52-2f39-4d3b-8a3f-6a1c9e2b7d40',
  created_at: '2026-12-21T12:00:07.123456+00:00',
};

describe('rowToMessage', () => {
  it('maps a realtime row to a Message', () => {
    expect(rowToMessage(row)).toEqual({
      id: 12,
      conversationId: row.conversation_id,
      senderId: 'u1',
      kind: 'user',
      body: 'hi all',
      clientId: row.client_id,
      createdAt: '2026-12-21T12:00:07.123Z',
    });
  });

  it('maps system messages and string ids', () => {
    expect(
      rowToMessage({ ...row, id: '13', kind: 'system', user_id: null, client_id: null }),
    ).toMatchObject({
      id: 13,
      kind: 'system',
      senderId: null,
      clientId: null,
    });
  });

  it('rejects rows it cannot show', () => {
    expect(rowToMessage(null)).toBeNull();
    expect(rowToMessage({ ...row, kind: 'linkup_prompt' })).toBeNull();
    expect(rowToMessage({ ...row, id: 'x' })).toBeNull();
    expect(rowToMessage({ ...row, created_at: 'nope' })).toBeNull();
    expect(rowToMessage({ ...row, body: undefined })).toBeNull();
  });
});

describe('normalizeTimestamp', () => {
  it('handles the Postgres text form and ISO strings', () => {
    expect(normalizeTimestamp('2026-12-21 12:00:07.5+00')).toBe('2026-12-21T12:00:07.500Z');
    expect(normalizeTimestamp('2026-12-21T12:00:07.000Z')).toBe('2026-12-21T12:00:07.000Z');
    expect(normalizeTimestamp('2026-12-21T07:00:07-05:00')).toBe('2026-12-21T12:00:07.000Z');
  });
});

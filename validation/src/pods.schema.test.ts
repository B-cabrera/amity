import { describe, expect, it } from 'vitest';
import {
  MESSAGE_MAX,
  PICKS_MAX,
  listMessagesQuerySchema,
  saveCheckinSchema,
  savePicksSchema,
  sendMessageSchema,
} from './pods.schema.ts';

const clientId = '0b9d5a3e-8f3c-4b5e-9a39-0f1f2f3f4f5f';

describe('sendMessageSchema', () => {
  it('trims the body', () => {
    expect(sendMessageSchema.parse({ body: '  hi all  ', clientId })).toEqual({
      body: 'hi all',
      clientId,
    });
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['too long', 'x'.repeat(MESSAGE_MAX + 1)],
  ])('rejects a body that is %s', (_, body) => {
    expect(sendMessageSchema.safeParse({ body, clientId }).success).toBe(false);
  });

  it('accepts a body at the limit', () => {
    expect(sendMessageSchema.safeParse({ body: 'x'.repeat(MESSAGE_MAX), clientId }).success).toBe(
      true,
    );
  });

  it('requires a uuid clientId', () => {
    expect(sendMessageSchema.safeParse({ body: 'hi', clientId: 'abc' }).success).toBe(false);
    expect(sendMessageSchema.safeParse({ body: 'hi' }).success).toBe(false);
  });
});

describe('listMessagesQuerySchema', () => {
  it('reads before from the query string as a number', () => {
    expect(listMessagesQuerySchema.parse({ before: '120' })).toEqual({ before: 120 });
    expect(listMessagesQuerySchema.parse({})).toEqual({});
  });

  it.each(['abc', '0', '-3', '1.5'])('rejects before=%s', (before) => {
    expect(listMessagesQuerySchema.safeParse({ before }).success).toBe(false);
  });
});

const userId = (n: number) => `0b9d5a3e-8f3c-4b5e-9a39-0f1f2f3f4f${String(n).padStart(2, '0')}`;

describe('savePicksSchema', () => {
  it('accepts no picks and up to the max', () => {
    expect(savePicksSchema.safeParse({ userIds: [] }).success).toBe(true);
    const ids = Array.from({ length: PICKS_MAX }, (_, i) => userId(i));
    expect(savePicksSchema.safeParse({ userIds: ids }).success).toBe(true);
  });

  it('rejects more than the max', () => {
    const ids = Array.from({ length: PICKS_MAX + 1 }, (_, i) => userId(i));
    expect(savePicksSchema.safeParse({ userIds: ids }).success).toBe(false);
  });

  it('rejects the same person twice', () => {
    expect(savePicksSchema.safeParse({ userIds: [userId(1), userId(1)] }).success).toBe(false);
  });

  it('rejects ids that are not uuids', () => {
    expect(savePicksSchema.safeParse({ userIds: ['sam'] }).success).toBe(false);
  });
});

describe('saveCheckinSchema', () => {
  it.each(['yes', 'no', 'planning'])('accepts %s', (answer) => {
    expect(saveCheckinSchema.safeParse({ answer }).success).toBe(true);
  });

  it('rejects anything else', () => {
    expect(saveCheckinSchema.safeParse({ answer: 'maybe' }).success).toBe(false);
  });
});

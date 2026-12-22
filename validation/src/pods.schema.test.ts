import { describe, expect, it } from 'vitest';
import { MESSAGE_MAX, listMessagesQuerySchema, sendMessageSchema } from './pods.schema.ts';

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

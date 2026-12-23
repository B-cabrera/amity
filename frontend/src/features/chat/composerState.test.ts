import { MESSAGE_MAX } from '@amity/validation';
import { describe, expect, it } from 'vitest';
import { composerState } from './composerState';
import { newClientId } from './clientId';

describe('composerState', () => {
  it('needs non-blank text within the limit', () => {
    expect(composerState('   ').canSend).toBe(false);
    expect(composerState(' hi ')).toEqual({
      canSend: true,
      remaining: MESSAGE_MAX - 2,
      showRemaining: false,
    });
    expect(composerState('x'.repeat(MESSAGE_MAX)).canSend).toBe(true);
    expect(composerState('x'.repeat(MESSAGE_MAX + 1))).toMatchObject({
      canSend: false,
      remaining: -1,
    });
  });

  it('shows the counter near the limit', () => {
    expect(composerState('x'.repeat(MESSAGE_MAX - 100)).showRemaining).toBe(true);
    expect(composerState('x'.repeat(MESSAGE_MAX - 101)).showRemaining).toBe(false);
  });
});

describe('newClientId', () => {
  const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('makes v4 UUIDs with and without crypto.randomUUID', () => {
    expect(newClientId()).toMatch(UUID_V4);
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      const a = newClientId();
      expect(a).toMatch(UUID_V4);
      expect(newClientId()).not.toBe(a);
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
    }
  });
});

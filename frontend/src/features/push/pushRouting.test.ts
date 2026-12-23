import { describe, expect, it } from 'vitest';
import {
  parsePushData,
  pushConversation,
  routeForPush,
  shouldPresentInForeground,
} from './pushRouting';

const POD = '7b0c6a51-3f2e-4c1a-9a43-2b7d5c8e9f10';
const CONVERSATION = '1f9d2c3b-4a5e-4d6f-8b7c-9e0a1b2c3d4e';
const OTHER = '2a8e3d4c-5b6f-4e70-8c9d-0f1a2b3c4d5e';

const chatKinds = ['pod_dropped', 'intro_reminder', 'chat_message', 'daily_prompt'] as const;

describe('parsePushData', () => {
  it('parses a known push', () => {
    expect(parsePushData({ kind: 'reveal_ready', podId: POD })).toEqual({
      kind: 'reveal_ready',
      podId: POD,
    });
  });

  it('ignores data it does not know', () => {
    expect(parsePushData(undefined)).toBeNull();
    expect(parsePushData({})).toBeNull();
    expect(parsePushData({ kind: 'party', podId: POD })).toBeNull();
    expect(parsePushData({ kind: 'chat_message', podId: POD })).toBeNull();
  });
});

describe('routeForPush', () => {
  it.each(chatKinds)('opens the chat for %s', (kind) => {
    expect(routeForPush({ kind, podId: POD, conversationId: CONVERSATION })).toEqual({
      pathname: '/chat/[conversationId]',
      params: { conversationId: CONVERSATION },
    });
  });

  it('opens the reveal for its pod', () => {
    expect(routeForPush({ kind: 'reveal_ready', podId: POD })).toEqual({
      pathname: '/reveal/[podId]',
      params: { podId: POD },
    });
  });

  it('opens Home for a dissolved pod', () => {
    expect(routeForPush({ kind: 'pod_dissolved', podId: POD })).toBe('/home');
  });
});

describe('pushConversation', () => {
  it('is the chat a push opens, if any', () => {
    expect(
      pushConversation({ kind: 'chat_message', podId: POD, conversationId: CONVERSATION }),
    ).toBe(CONVERSATION);
    expect(pushConversation({ kind: 'reveal_ready', podId: POD })).toBeNull();
  });
});

describe('shouldPresentInForeground', () => {
  const message = { kind: 'chat_message', podId: POD, conversationId: CONVERSATION } as const;
  const prompt = { kind: 'daily_prompt', podId: POD, conversationId: CONVERSATION } as const;

  it('hides messages and prompts for the open chat', () => {
    expect(shouldPresentInForeground(message, CONVERSATION)).toBe(false);
    expect(shouldPresentInForeground(prompt, CONVERSATION)).toBe(false);
  });

  it('shows them for another chat or when no chat is open', () => {
    expect(shouldPresentInForeground(message, OTHER)).toBe(true);
    expect(shouldPresentInForeground(message, null)).toBe(true);
  });

  it('always shows the other kinds, and pushes it does not know', () => {
    const reminder = { kind: 'intro_reminder', podId: POD, conversationId: CONVERSATION } as const;
    expect(shouldPresentInForeground(reminder, CONVERSATION)).toBe(true);
    expect(shouldPresentInForeground({ kind: 'reveal_ready', podId: POD }, CONVERSATION)).toBe(
      true,
    );
    expect(shouldPresentInForeground(null, CONVERSATION)).toBe(true);
  });
});

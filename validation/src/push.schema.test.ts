import { describe, expect, it } from 'vitest';
import { pushDataSchema, registerPushTokenSchema, removePushTokenSchema } from './push.schema.ts';

const TOKEN = 'ExponentPushToken[AbCdEf0123456789_-xyz]';
const POD = '7b0c6a51-3f2e-4c1a-9a43-2b7d5c8e9f10';
const CONVERSATION = '1f9d2c3b-4a5e-4d6f-8b7c-9e0a1b2c3d4e';

describe('registerPushTokenSchema', () => {
  it('accepts an Expo push token in either spelling', () => {
    expect(registerPushTokenSchema.safeParse({ token: TOKEN, platform: 'ios' }).success).toBe(true);
    const newer = { token: 'ExpoPushToken[abc]', platform: 'android' };
    expect(registerPushTokenSchema.safeParse(newer).success).toBe(true);
  });

  it('rejects anything that is not an Expo push token', () => {
    for (const token of ['', 'abc', 'ExponentPushToken[]', 'ExponentPushToken[a b]', `${TOKEN} `]) {
      expect(registerPushTokenSchema.safeParse({ token, platform: 'ios' }).success).toBe(false);
    }
  });

  it('rejects an unknown platform and an overlong token', () => {
    expect(registerPushTokenSchema.safeParse({ token: TOKEN, platform: 'web' }).success).toBe(
      false,
    );
    const long = `ExponentPushToken[${'a'.repeat(200)}]`;
    expect(removePushTokenSchema.safeParse({ token: long }).success).toBe(false);
  });
});

describe('pushDataSchema', () => {
  it('needs the pod chat for chat-opening kinds', () => {
    const data = { kind: 'chat_message', podId: POD, conversationId: CONVERSATION };
    expect(pushDataSchema.parse(data)).toEqual(data);
    expect(pushDataSchema.safeParse({ kind: 'intro_reminder', podId: POD }).success).toBe(false);
  });

  it('needs only the pod for the reveal and a dissolved pod', () => {
    expect(pushDataSchema.safeParse({ kind: 'reveal_ready', podId: POD }).success).toBe(true);
    expect(pushDataSchema.safeParse({ kind: 'pod_dissolved', podId: POD }).success).toBe(true);
  });

  it('rejects an unknown kind, so an old app ignores pushes it does not know', () => {
    expect(pushDataSchema.safeParse({ kind: 'party', podId: POD }).success).toBe(false);
  });
});

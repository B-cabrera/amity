import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  api,
  withPath,
  type BodyOf,
  type Endpoint,
  type ParsedBodyOf,
  type PathParams,
  type ResponseOf,
} from './api.ts';
import type { SessionResponse } from './auth.schema.ts';
import type { ProfileResponse } from './user.schema.ts';

const endpoints: Endpoint[] = Object.values(api).flatMap((group) => Object.values(group));

describe('api route map', () => {
  it('gives every endpoint a unique method and path', () => {
    const keys = endpoints.map((endpoint) => `${endpoint.method} ${endpoint.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('carries response and body types', () => {
    expectTypeOf<ResponseOf<typeof api.auth.verifyOtp>>().toEqualTypeOf<SessionResponse>();
    expectTypeOf<ResponseOf<typeof api.auth.requestOtp>>().toEqualTypeOf<void>();
    expectTypeOf<ResponseOf<typeof api.me.editProfile>>().toEqualTypeOf<ProfileResponse>();

    expectTypeOf<BodyOf<typeof api.me.getProfile>>().toEqualTypeOf<undefined>();
    expectTypeOf<BodyOf<typeof api.auth.verifyOtp>>().toEqualTypeOf<{
      phoneNumber: string;
      code: string;
    }>();
    expectTypeOf<ParsedBodyOf<typeof api.me.saveAbout>>().toEqualTypeOf<{
      firstName: string;
      birthdate: string;
      gender: 'woman' | 'man' | 'nonbinary';
      genderSelfDescribed?: string | undefined;
      bio?: string | undefined;
    }>();
  });
});

describe('withPath', () => {
  const listMessages = api.conversations.listMessages;

  it('fills in path params and keeps the rest of the endpoint', () => {
    const filled = withPath(listMessages, { conversationId: 'c 1' });
    expect(filled.path).toBe('/conversations/c%201/messages');
    expect(filled.method).toBe('GET');
    expect(filled.protected).toBe(true);
    expect(listMessages.path).toBe('/conversations/:conversationId/messages');
  });

  it('adds a query string and skips undefined values', () => {
    expect(withPath(listMessages, { conversationId: 'c1' }, { before: 42 }).path).toBe(
      '/conversations/c1/messages?before=42',
    );
    expect(withPath(listMessages, { conversationId: 'c1' }, { before: undefined }).path).toBe(
      '/conversations/c1/messages',
    );
  });

  it('requires exactly the params in the path', () => {
    expectTypeOf<PathParams<typeof listMessages>>().toEqualTypeOf<
      Record<'conversationId', string | number>
    >();
    expectTypeOf<PathParams<typeof api.me.getHome>>().toEqualTypeOf<
      Record<never, string | number>
    >();
  });
});

import { describe, expect, expectTypeOf, it } from 'vitest';
import { api, type BodyOf, type Endpoint, type ParsedBodyOf, type ResponseOf } from './api.ts';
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

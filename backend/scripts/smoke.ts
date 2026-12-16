import { api, API_PREFIX, ErrorCode } from '@amity/validation';
import type {
  BodyOf,
  Endpoint,
  ErrorResponse,
  HttpMethod,
  ResponseOf,
  SessionResponse,
} from '@amity/validation';

const REQUEST_TIMEOUT_MS = 15_000;

const { SMOKE_PHONE, SMOKE_OTP } = process.env;
const baseUrl = (process.env.SMOKE_API_URL || 'http://localhost:8090').replace(/\/+$/, '');

if (!SMOKE_PHONE || !SMOKE_OTP) {
  const missing = [!SMOKE_PHONE && 'SMOKE_PHONE', !SMOKE_OTP && 'SMOKE_OTP'].filter(Boolean);
  console.error(
    `Missing ${missing.join(' and ')}. Set them to a Supabase test phone number and its fixed code.`,
  );
  process.exit(1);
}

type RequestOptions<Body> = { body?: Body; token?: string };
type Reply<T> = { route: string; status?: number; body?: T; failure?: string };

async function send<T>(
  method: HttpMethod,
  path: string,
  { body, token }: RequestOptions<unknown> = {},
): Promise<Reply<T>> {
  const route = `${method} ${path}`;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await response.text();
    return { route, status: response.status, body: parseJson(text) as T | undefined };
  } catch (error) {
    // a fetch error's own message can echo header values (tokens), but its cause is safe to print
    const { name, cause } = error as Error & { cause?: { code?: string; message?: string } };
    return { route, failure: cause?.code ?? cause?.message ?? name };
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const routePath = (endpoint: Endpoint) => `${API_PREFIX}${endpoint.path}`;

const request = <E extends Endpoint>(endpoint: E, options?: RequestOptions<BodyOf<E>>) =>
  send<ResponseOf<E>>(endpoint.method, routePath(endpoint), options);

const tally = { passed: 0, failed: 0, skipped: 0 };

const errorBody = (body: unknown) => body as Partial<ErrorResponse> | undefined;

function check<T>(
  step: string,
  reply: Reply<T>,
  expected: number,
  findProblem?: (body: T | undefined) => string | false | undefined,
) {
  const reason =
    reply.status === expected
      ? findProblem?.(reply.body) || undefined
      : (reply.failure ?? errorBody(reply.body)?.message ?? 'unexpected status');
  const passed = reason === undefined;

  tally[passed ? 'passed' : 'failed'] += 1;
  console.log(
    `${passed ? '✓' : '✗'} ${reply.route} (${step}): expected ${expected}, got ${reply.status ?? 'no response'}${passed ? '' : ` - ${reason}`}`,
  );
  return passed;
}

function skip(endpoint: Endpoint, step: string, reason: string) {
  tally.skipped += 1;
  console.log(`- ${endpoint.method} ${routePath(endpoint)} (${step}): skipped - ${reason}`);
}

const missingSessionFields = (body: SessionResponse | undefined) => {
  const missing = (['userId', 'accessToken', 'refreshToken'] as const).filter(
    (field) => !body?.[field],
  );
  return missing.length > 0 && `response is missing ${missing.join(', ')}`;
};

async function checkSignIn(phoneNumber: string, code: string) {
  check('request code', await request(api.auth.requestOtp, { body: { phoneNumber } }), 204);

  const wrongCode = code === '000000' ? '999999' : '000000';
  check(
    'wrong code',
    await request(api.auth.verifyOtp, { body: { phoneNumber, code: wrongCode } }),
    401,
  );

  check(
    'malformed code',
    await request(api.auth.verifyOtp, { body: { phoneNumber, code: '12' } }),
    400,
    (body) => !errorBody(body)?.validationErrors?.length && 'response has no validationErrors',
  );

  const reply = await request(api.auth.verifyOtp, { body: { phoneNumber, code } });
  return check('correct code', reply, 200, missingSessionFields) ? reply.body : undefined;
}

async function checkProfile({ userId, accessToken: token }: SessionResponse) {
  const reply = await request(api.me.getProfile, { token });
  const passed = check(
    'own profile',
    reply,
    200,
    (body) => body?.id !== userId && 'profile id does not match the session userId',
  );
  const profile = reply.body;

  const step = 'complete profile';
  if (!passed || !profile) {
    skip(api.me.completeProfile, step, 'could not read the profile');
    return;
  }
  // completing it for real would permanently change the test account
  if (!profile.profileComplete && profile.avatar !== null) {
    skip(
      api.me.completeProfile,
      step,
      'profile is incomplete but has a photo, so it would succeed',
    );
    return;
  }

  const completion = await request(api.me.completeProfile, {
    token,
    body: { firstName: 'Smoke' },
  });
  if (profile.profileComplete) {
    check(`${step}, already complete`, completion, 409);
    return;
  }
  check(`${step}, no photo`, completion, 400, (body) => {
    const code = errorBody(body)?.code;
    return code !== ErrorCode.AvatarRequired && `expected code "avatar_required", got "${code}"`;
  });
}

async function checkForeignAvatarPath({ accessToken: token }: SessionResponse) {
  const path =
    '00000000-0000-0000-0000-000000000000/avatar/00000000-0000-0000-0000-000000000000.jpg';
  check(
    "set avatar to another user's path",
    await request(api.me.setAvatar, { token, body: { path } }),
    400,
  );
}

async function checkRejectedTokens() {
  check('no token', await request(api.me.getProfile), 401);
  check('garbage token', await request(api.me.getProfile, { token: 'not-a-real-token' }), 401);
}

async function checkRefreshAndLogOut(session: SessionResponse) {
  const refreshed = await request(api.auth.refreshSession, {
    body: { refreshToken: session.refreshToken },
  });
  check('rotate tokens', refreshed, 200, (body) => {
    if (body?.refreshToken === session.refreshToken) return 'refresh token did not change';
    return missingSessionFields(body);
  });
  const newest =
    refreshed.status === 200 && !missingSessionFields(refreshed.body) ? refreshed.body! : session;

  const loggedOut = check(
    'log out',
    await request(api.auth.logOut, { token: newest.accessToken }),
    204,
  );
  if (!loggedOut) {
    skip(api.me.getProfile, 'logged-out access token', 'log out failed');
    skip(api.auth.refreshSession, 'logged-out refresh token', 'log out failed');
    return;
  }

  check(
    'logged-out access token',
    await request(api.me.getProfile, { token: newest.accessToken }),
    401,
  );
  check(
    'logged-out refresh token',
    await request(api.auth.refreshSession, { body: { refreshToken: newest.refreshToken } }),
    401,
  );
}

console.log(
  `Smoke testing ${baseUrl} as ${SMOKE_PHONE.slice(-4).padStart(SMOKE_PHONE.length, '*')}`,
);

check(
  'health',
  await send<{ ok: boolean }>('GET', '/health'),
  200,
  (body) => body?.ok !== true && 'expected { ok: true }',
);

const session = await checkSignIn(SMOKE_PHONE, SMOKE_OTP);

if (session) {
  await checkProfile(session);
  await checkForeignAvatarPath(session);
} else {
  skip(api.me.getProfile, 'own profile', 'no session');
  skip(api.me.completeProfile, 'complete profile', 'no session');
}

await checkRejectedTokens();

if (session) {
  await checkRefreshAndLogOut(session);
} else {
  skip(api.auth.refreshSession, 'rotate tokens', 'no session');
  skip(api.auth.logOut, 'log out', 'no session');
  skip(api.me.getProfile, 'logged-out access token', 'no session');
  skip(api.auth.refreshSession, 'logged-out refresh token', 'no session');
}

console.log(`\n${tally.passed} passed, ${tally.failed} failed, ${tally.skipped} skipped`);
process.exitCode = tally.failed > 0 ? 1 : 0;

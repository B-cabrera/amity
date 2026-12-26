import {
  api,
  ErrorCode,
  MESSAGES_PAGE_SIZE,
  type Endpoint,
  type EndedPod,
  type ErrorResponse,
  type HomeResponse,
  type Message,
  type MessageKind,
  type ParsedBodyOf,
  type Pod,
  type ProfileResponse,
  type ResponseOf,
  type Reveal,
} from '@amity/validation';

import {
  CATALOG,
  CHAT,
  FINISHED_PROFILE,
  INTRO_PROMPT,
  INTROS,
  JORDAN,
  MAYA,
  NEW_PROFILE,
  PRIYA,
  REPLIES,
  SELF_ID,
  THEO,
} from './fixtures';

/** The situations the Home menu can jump to. */
export const SCENARIOS = [
  { key: 'newPod', label: 'New pod' },
  { key: 'chat', label: 'Open chat' },
  { key: 'revealingSoon', label: 'Revealing soon' },
  { key: 'reveal', label: 'Reveal' },
  { key: 'noConnections', label: 'No connections' },
  { key: 'dissolved', label: 'Pod dissolved' },
  { key: 'waiting', label: 'Waiting for drop' },
  { key: 'unmatched', label: 'Unmatched' },
  { key: 'waitlist', label: 'Waitlist' },
  { key: 'onboarding', label: 'Onboarding' },
] as const;
export type Scenario = (typeof SCENARIOS)[number]['key'];

export type SampleResponse = { status: number; body?: unknown };

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
export const REPLY_DELAY_MS = 2_500;

const SESSION = {
  userId: SELF_ID,
  accessToken: 'sample-access-token',
  refreshToken: 'sample-refresh-token',
};

class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: ErrorCode,
  ) {
    super(message);
  }
}

type Request<E extends Endpoint> = {
  body: ParsedBodyOf<E>;
  params: Record<string, string>;
  before: number | null;
};
type Route = {
  endpoint: Endpoint;
  handle: (request: Request<Endpoint>) => unknown;
};

/** Handlers are checked against the shared contract, so an API change shows up as a type error. */
const on = <E extends Endpoint>(
  endpoint: E,
  handle: (request: Request<E>) => ResponseOf<E>,
): Route => ({ endpoint, handle: handle as Route['handle'] });

function match(pattern: string, path: string): Record<string, string> | null {
  const expected = pattern.split('/');
  const actual = path.split('/');
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (const [i, part] of expected.entries()) {
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(actual[i]);
    else if (part !== actual[i]) return null;
  }
  return params;
}

const listNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Next Thursday, 7 PM on this phone's clock. */
function nextDrop(now: number) {
  const drop = new Date(now);
  drop.setHours(19, 0, 0, 0);
  drop.setDate(drop.getDate() + ((4 - drop.getDay() + 7) % 7));
  if (drop.getTime() <= now) drop.setDate(drop.getDate() + 7);
  return drop.toISOString();
}

/** A pretend API that keeps its state in memory, so it starts over when the app restarts. */
export function createSampleServer(clock: () => number = Date.now) {
  let profile: ProfileResponse;
  let pod: Pod | null;
  let lastPod: EndedPod | null;
  let reveal: Reveal | null;
  let unmatched: boolean;
  let messages: Message[];
  let replies: { at: number; senderId: string; body: string }[];
  let repliesSent = 0;
  let lastId = 0;

  // ids are never reused, so what the app cached for an earlier scenario can't show up in a new one
  const newId = () => `00000000-0000-4000-9000-${String(++lastId).padStart(12, '0')}`;
  const iso = (offset = 0) => new Date(clock() + offset).toISOString();

  function addMessage(
    conversationId: string,
    kind: MessageKind,
    senderId: string | null,
    body: string,
    { clientId = null, createdAt = iso() }: { clientId?: string | null; createdAt?: string } = {},
  ) {
    const message: Message = {
      id: ++lastId,
      conversationId,
      senderId,
      kind,
      body,
      clientId,
      createdAt,
    };
    messages.push(message);
    return message;
  }

  function startPod() {
    const names = new Map(
      CATALOG.categories.flatMap((c) => c.interests.map((i) => [i.slug, i.name] as const)),
    );
    const common = profile.interests.slice(0, 3);
    const labels = common.map((slug) => (names.get(slug) ?? slug).toLowerCase());
    const conversationId = newId();

    pod = {
      id: newId(),
      conversationId,
      headline: `You all like ${listNames(labels)}!`,
      commonInterests: common,
      closesAt: iso(4 * DAY_MS + 5 * HOUR_MS),
      introPrompt: INTRO_PROMPT,
      introDeadline: iso(DAY_MS + 20 * HOUR_MS),
      introPosted: false,
      picks: [],
      members: [
        {
          id: SELF_ID,
          firstName: profile.firstName ?? 'You',
          avatar: profile.avatar,
          age: 28,
          bio: profile.bio,
          interests: profile.interests,
          traits: profile.traits,
          introPosted: false,
        },
        ...[MAYA, THEO, PRIYA, JORDAN].map((mate) => ({
          ...mate,
          interests: [...new Set([...common, ...mate.interests])],
          introPosted: mate !== JORDAN,
        })),
      ],
    };
    INTROS.forEach(([mate, body], i) =>
      addMessage(conversationId, 'intro', mate.id, body, {
        createdAt: iso((i - INTROS.length) * HOUR_MS - 2 * HOUR_MS),
      }),
    );
    return pod;
  }

  function unlock(current: Pod) {
    current.introPosted = true;
    current.members[0].introPosted = true;
  }

  function endPod(ended: Partial<EndedPod>, connected: boolean) {
    const base: EndedPod = {
      id: newId(),
      status: 'closed',
      dissolveReason: null,
      endedAt: iso(-10 * MINUTE_MS),
      revealed: true,
      canCheckIn: true,
      checkinAnswer: null,
      ...ended,
    };
    lastPod = base;
    if (!base.revealed || !base.canCheckIn) return;
    reveal = {
      podId: base.id,
      status: base.status,
      dissolveReason: base.dissolveReason,
      connections: connected ? [MAYA, THEO] : [],
      groups: connected
        ? [
            {
              id: newId(),
              members: [
                {
                  id: SELF_ID,
                  firstName: profile.firstName ?? 'You',
                  avatar: profile.avatar,
                  age: 28,
                  bio: profile.bio,
                  interests: profile.interests,
                  traits: profile.traits,
                },
                MAYA,
                THEO,
              ],
            },
          ]
        : [],
      canCheckIn: true,
      checkinAnswer: null,
    };
  }

  /** Jumps to a scenario. A finished profile is kept, so what was entered in onboarding stays. */
  function setScenario(scenario: Scenario) {
    pod = null;
    lastPod = null;
    reveal = null;
    unmatched = false;
    messages = [];
    replies = [];

    if (scenario === 'onboarding') {
      profile = { ...NEW_PROFILE };
      return;
    }
    if (!profile?.profileComplete) profile = { ...FINISHED_PROFILE };
    profile.location =
      scenario === 'waitlist'
        ? { kind: 'waitlist', city: 'Portland' }
        : profile.location?.kind === 'neighborhood'
          ? profile.location
          : FINISHED_PROFILE.location;

    if (scenario === 'newPod') startPod();
    if (scenario === 'chat') {
      const current = startPod();
      unlock(current);
      addMessage(current.conversationId, 'intro', SELF_ID, 'Meeting all of you, honestly.', {
        createdAt: iso(-90 * MINUTE_MS),
      });
      CHAT.forEach(([sender, body], i) =>
        addMessage(
          current.conversationId,
          sender === null ? 'prompt' : 'user',
          sender === null ? null : sender === 'self' ? SELF_ID : sender.id,
          body,
          { createdAt: iso((i - CHAT.length) * 7 * MINUTE_MS) },
        ),
      );
    }
    if (scenario === 'revealingSoon') endPod({ revealed: false }, false);
    if (scenario === 'reveal') endPod({}, true);
    if (scenario === 'noConnections') endPod({}, false);
    if (scenario === 'dissolved') {
      endPod({ status: 'dissolved', dissolveReason: 'few_intros', canCheckIn: false }, false);
    }
    unmatched = scenario === 'unmatched';
  }

  function saveProfile(changes: Partial<ProfileResponse>): ProfileResponse {
    profile = { ...profile, ...changes };
    const step = !profile.avatar
      ? 'photo'
      : !profile.birthdate
        ? 'about'
        : profile.interests.length === 0
          ? 'interests'
          : profile.traits.length === 0
            ? 'traits'
            : !profile.location
              ? 'location'
              : null;
    // the finished sample profile has no photo, and stays finished
    if (!profile.profileComplete) {
      profile = { ...profile, onboardingStep: step, profileComplete: step === null };
      if (step === null && profile.location?.kind === 'neighborhood') startPod();
    }
    return profile;
  }

  function currentPod(params: Record<string, string>) {
    if (pod && (pod.id === params.podId || pod.conversationId === params.conversationId)) {
      return pod;
    }
    throw new Refusal(409, 'This pod has ended.');
  }

  function unlockedPod(params: Record<string, string>) {
    const current = currentPod(params);
    if (!current.introPosted) {
      throw new Refusal(403, 'Post your intro first.', ErrorCode.IntroRequired);
    }
    return current;
  }

  function post(
    current: Pod,
    kind: 'intro' | 'user',
    { body, clientId }: { body: string; clientId: string },
  ) {
    const saved = messages.find((message) => message.clientId === clientId);
    if (saved) return saved;
    const [mate, reply] = REPLIES[repliesSent++ % REPLIES.length];
    replies.push({ at: clock() + REPLY_DELAY_MS, senderId: mate.id, body: reply });
    return addMessage(current.conversationId, kind, SELF_ID, body, { clientId });
  }

  function deliverReplies(conversationId: string) {
    const due = replies.filter((reply) => reply.at <= clock());
    replies = replies.filter((reply) => reply.at > clock());
    for (const reply of due) addMessage(conversationId, 'user', reply.senderId, reply.body);
  }

  const routes: Route[] = [
    on(api.auth.requestOtp, () => undefined),
    on(api.auth.verifyOtp, () => {
      setScenario('onboarding');
      return SESSION;
    }),
    on(api.auth.refreshSession, () => SESSION),
    on(api.auth.logOut, () => undefined),

    on(api.me.getProfile, () => profile),
    on(api.me.editProfile, ({ body }) => saveProfile(body)),
    // never uploaded to: in this mode the app sets the photo straight from the phone
    on(api.me.getAvatarUploadUrl, () => ({ path: '', token: '', signedUrl: '' })),
    on(api.me.setAvatar, ({ body }) =>
      saveProfile({ avatar: { url: body.path, cacheKey: body.path } }),
    ),
    on(api.me.saveAbout, ({ body }) =>
      saveProfile({
        ...body,
        bio: body.bio || null,
        genderSelfDescribed: body.genderSelfDescribed || null,
      }),
    ),
    on(api.me.saveInterests, ({ body }) => saveProfile(body)),
    on(api.me.saveTraits, ({ body }) => saveProfile(body)),
    on(api.me.saveLocation, ({ body }) => saveProfile({ location: body })),
    on(api.me.getHome, (): HomeResponse => ({
      pod,
      nextDropAt: nextDrop(clock()),
      unmatchedLastDrop: unmatched,
      lastPod,
    })),
    on(api.me.registerPushToken, () => undefined),
    on(api.me.removePushToken, () => undefined),

    on(api.pods.postIntro, ({ params, body }) => {
      const current = currentPod(params);
      const message = post(current, 'intro', body);
      unlock(current);
      return message;
    }),
    on(api.pods.leave, ({ params }) => {
      currentPod(params);
      pod = null;
    }),
    on(api.pods.savePicks, ({ params, body }) => {
      unlockedPod(params).picks = body.userIds;
      return { userIds: body.userIds };
    }),
    on(api.pods.getReveal, ({ params }) => {
      if (reveal?.podId !== params.podId) throw new Refusal(404, "We couldn't find that.");
      return reveal;
    }),
    on(api.pods.saveCheckin, ({ params, body }) => {
      if (reveal?.podId !== params.podId || !lastPod) {
        throw new Refusal(404, "We couldn't find that.");
      }
      reveal.checkinAnswer = body.answer;
      lastPod.checkinAnswer = body.answer;
      return { answer: body.answer };
    }),

    on(api.conversations.listMessages, ({ params, before }) => {
      const { conversationId } = unlockedPod(params);
      deliverReplies(conversationId);
      const older = messages.filter((m) => before === null || m.id < before).reverse();
      const page = older.slice(0, MESSAGES_PAGE_SIZE);
      return {
        messages: page,
        nextBefore: older.length > page.length ? page[page.length - 1].id : null,
      };
    }),
    on(api.conversations.sendMessage, ({ params, body }) =>
      post(unlockedPod(params), 'user', body),
    ),

    on(api.catalog.get, () => CATALOG),
  ];

  /** `target` is an endpoint's path and query, without the API's base URL. */
  function handle(method: string, target: string, rawBody?: string): SampleResponse {
    const [path, query = ''] = target.split('?');
    const before = /(?:^|&)before=(\d+)/.exec(query);

    for (const { endpoint, handle: respond } of routes) {
      const params = endpoint.method === method ? match(endpoint.path, path) : null;
      if (!params) continue;

      const parsed = endpoint.body?.safeParse(
        rawBody === undefined ? undefined : JSON.parse(rawBody),
      );
      if (parsed && !parsed.success) {
        const issues = parsed.error.issues.map((issue) => issue.message);
        return refuse({ message: issues[0], validationErrors: issues }, 400);
      }
      try {
        const body = respond({
          body: parsed?.data as undefined,
          params,
          before: before ? Number(before[1]) : null,
        });
        // a copy, as over a network: the app must not share objects with this state
        return body === undefined
          ? { status: 204 }
          : { status: 200, body: JSON.parse(JSON.stringify(body)) };
      } catch (error) {
        if (!(error instanceof Refusal)) throw error;
        return refuse({ message: error.message, code: error.code }, error.status);
      }
    }
    return refuse({ message: `No sample data for ${method} ${path}` }, 404);
  }

  const refuse = (body: ErrorResponse, status: number): SampleResponse => ({ status, body });

  // signed in from an earlier launch: straight to a new pod
  profile = { ...FINISHED_PROFILE };
  setScenario('newPod');

  return { handle, setScenario };
}

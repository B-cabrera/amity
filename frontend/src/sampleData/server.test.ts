import { api, ErrorCode, withPath, type Endpoint } from '@amity/validation';
import { describe, expect, it } from 'vitest';

import { createSampleServer, REPLY_DELAY_MS, SCENARIOS, type Scenario } from './server';

const CLIENT_ID = '7d3f1c1e-6a53-4a8e-9a43-0a4c1f0f6f10';

function setup(scenario?: Scenario) {
  let now = new Date('2026-12-25T12:00:00Z').getTime();
  const server = createSampleServer(() => now);
  if (scenario) server.setScenario(scenario);
  const call = (endpoint: Endpoint, body?: unknown) =>
    server.handle(
      endpoint.method,
      `https://sample.test/api${endpoint.path}`,
      body === undefined ? undefined : JSON.stringify(body),
    ) as { status: number; body: any };
  return { call, home: () => call(api.me.getHome).body, wait: (ms: number) => (now += ms) };
}

describe('sample server', () => {
  it('answers every endpoint in the API', () => {
    const { call } = setup();
    for (const endpoint of Object.values(api).flatMap((group) => Object.values(group))) {
      const { body } = call(endpoint as Endpoint);
      expect(body?.message ?? '').not.toContain('No sample data');
    }
  });

  it('walks a new account through onboarding into a pod', () => {
    const { call, home } = setup();
    call(api.auth.verifyOtp, { phoneNumber: '2025550123', code: '123456' });
    expect(call(api.me.getProfile).body.onboardingStep).toBe('photo');
    expect(home().pod).toBeNull();

    const step = (endpoint: Endpoint, body: unknown) => call(endpoint, body).body.onboardingStep;
    expect(step(api.me.setAvatar, { path: 'file:///me.jpg' })).toBe('about');
    expect(
      step(api.me.saveAbout, { firstName: 'Ana', birthdate: '1999-01-02', gender: 'woman' }),
    ).toBe('interests');
    expect(step(api.me.saveInterests, { interests: ['chess', 'coffee', 'karaoke'] })).toBe(
      'traits',
    );
    expect(step(api.me.saveTraits, { energy: 'outgoing', traits: ['funny'] })).toBe('location');
    const done = call(api.me.saveLocation, { kind: 'neighborhood', neighborhood: 'ballard' });

    expect(done.body).toMatchObject({ firstName: 'Ana', profileComplete: true });
    expect(home().pod.headline).toBe('You all like chess, coffee and karaoke!');
  });

  it('rejects a body the real API would reject', () => {
    const { call } = setup('onboarding');
    expect(call(api.me.saveInterests, { interests: ['chess'] })).toMatchObject({
      status: 400,
      body: { message: 'Pick at least 3 interests.' },
    });
  });

  it('locks the chat until the intro is posted, then podmates reply', () => {
    const { call, home, wait } = setup('newPod');
    const { id: podId, conversationId } = home().pod;
    const list = () => call(withPath(api.conversations.listMessages, { conversationId }));
    expect(list()).toMatchObject({ status: 403, body: { code: ErrorCode.IntroRequired } });

    const intro = { body: 'Hello!', clientId: CLIENT_ID };
    const first = call(withPath(api.pods.postIntro, { podId }), intro).body;
    expect(call(withPath(api.pods.postIntro, { podId }), intro).body.id).toBe(first.id);
    expect(home().pod.introPosted).toBe(true);
    expect(list().body.messages[0]).toMatchObject({ kind: 'intro', body: 'Hello!' });

    wait(REPLY_DELAY_MS);
    expect(list().body.messages[0]).toMatchObject({ kind: 'user', body: 'Love that!' });
  });

  it('keeps picks, and leaving ends the pod', () => {
    const { call, home } = setup('chat');
    const { id: podId, members } = home().pod;
    call(withPath(api.pods.savePicks, { podId }), { userIds: [members[1].id] });
    expect(home().pod.picks).toEqual([members[1].id]);

    expect(call(withPath(api.pods.leave, { podId })).status).toBe(204);
    expect(home()).toMatchObject({ pod: null, lastPod: null });
  });

  it('saves the check-in on the reveal and on Home', () => {
    const { call, home } = setup('reveal');
    const podId = home().lastPod.id;
    call(withPath(api.pods.saveCheckin, { podId }), { answer: 'yes' });
    const { body } = call(withPath(api.pods.getReveal, { podId }));
    expect(body.checkinAnswer).toBe('yes');
    expect(body.connections).toHaveLength(2);
    expect(home().lastPod.checkinAnswer).toBe('yes');
  });

  it('can jump from any scenario to any other', () => {
    for (const { key: from } of SCENARIOS) {
      for (const { key: to } of SCENARIOS) {
        const server = createSampleServer();
        server.setScenario(from);
        server.setScenario(to);
        const { profileComplete, location } = server.handle('GET', '/api/me/profile').body as any;
        expect(profileComplete).toBe(to !== 'onboarding');
        expect(location?.kind === 'waitlist').toBe(to === 'waitlist');
      }
    }
  });
});

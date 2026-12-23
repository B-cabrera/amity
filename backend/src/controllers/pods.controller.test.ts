import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { ErrorCode, type Message, type Reveal } from '@amity/validation';
import { createApp } from '../app.ts';
import * as podsRepo from '../repos/pods.repo.ts';
import { AmityError } from '../util/AmityError.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');
vi.mock('../repos/pods.repo.ts');

const app = createApp();
const podId = '6f1c2d3e-0000-4000-8000-0000000000aa';
const clientId = '0b9d5a3e-8f3c-4b5e-9a39-0f1f2f3f4f5f';
const friend = '7a2d3e4f-0000-4000-8000-0000000000bb';
const callerAuth = { user: { id: 'caller' }, accessToken: 'token-abc' };

const call = (method: 'get' | 'post' | 'put', path: string, body?: object) =>
  request(app)[method](`/api/pods/${path}`).set('Authorization', 'Bearer token-abc').send(body);

const notInPod = () => new AmityError(404, 'Pod not found.');
const intro: Message = {
  id: 31,
  conversationId: '6f1c2d3e-0000-4000-8000-000000000001',
  senderId: 'caller',
  kind: 'intro',
  body: 'I got into hiking in college',
  clientId,
  createdAt: '2026-12-27T18:00:00.000Z',
};

describe('POST /api/pods/:podId/intro', () => {
  it('answers 201 with the saved intro', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.postIntro).mockResolvedValue({ message: intro, created: true });

    const res = await call('post', `${podId}/intro`, {
      body: '  I got into hiking in college ',
      clientId,
    });

    expect(res.status).toBe(201);
    expect(res.body).toEqual(intro);
    expect(podsRepo.postIntro).toHaveBeenCalledWith(callerAuth, podId, {
      body: 'I got into hiking in college',
      clientId,
    });
  });

  it('answers 200 with the existing intro when the send is a retry', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.postIntro).mockResolvedValue({ message: intro, created: false });

    const res = await call('post', `${podId}/intro`, { body: intro.body, clientId });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(intro);
  });

  it('answers 409 for a second, different intro', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.postIntro).mockRejectedValue(
      new AmityError(409, 'You already posted your intro.'),
    );

    const res = await call('post', `${podId}/intro`, { body: intro.body, clientId });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: 'You already posted your intro.' });
  });

  it.each([
    ['an empty body', { body: '   ', clientId }],
    ['a clientId that is not a UUID', { body: 'hi', clientId: 'nope' }],
  ])('rejects %s before the repo', async (_name, body) => {
    signedInAs('caller');

    const res = await call('post', `${podId}/intro`, body);

    expect(res.status).toBe(400);
  });

  it('answers 404 for a pod id that is not a UUID, without asking the database', async () => {
    signedInAs('caller');

    const res = await call('post', 'not-a-uuid/intro', { body: 'hi', clientId });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: 'Pod not found.' });
    expect(podsRepo.postIntro).not.toHaveBeenCalled();
  });

  it('needs a signed-in caller', async () => {
    const res = await request(app).post(`/api/pods/${podId}/intro`).send({ body: 'hi', clientId });

    expect(res.status).toBe(401);
  });
});

describe('POST /api/pods/:podId/leave', () => {
  it('answers 204 with no body', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.leavePod).mockResolvedValue();

    const res = await call('post', `${podId}/leave`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(podsRepo.leavePod).toHaveBeenCalledWith(callerAuth, podId);
  });

  it('answers 404 when the caller is not in the pod', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.leavePod).mockRejectedValue(notInPod());

    const res = await call('post', `${podId}/leave`);

    expect(res.status).toBe(404);
  });

  it('answers 404 for a pod id that is not a UUID', async () => {
    signedInAs('caller');

    const res = await call('post', 'not-a-uuid/leave');

    expect(res.status).toBe(404);
    expect(podsRepo.leavePod).not.toHaveBeenCalled();
  });
});

describe('PUT /api/pods/:podId/picks', () => {
  it('returns the saved picks', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.savePicks).mockResolvedValue({ userIds: [friend] });

    const res = await call('put', `${podId}/picks`, { userIds: [friend] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userIds: [friend] });
    expect(podsRepo.savePicks).toHaveBeenCalledWith(callerAuth, podId, { userIds: [friend] });
  });

  it('answers 403 with the intro_required code before the caller posts their intro', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.savePicks).mockRejectedValue(
      new AmityError(403, 'Post your intro first.', ErrorCode.IntroRequired),
    );

    const res = await call('put', `${podId}/picks`, { userIds: [friend] });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('intro_required');
  });

  it.each([
    ['ids that are not UUIDs', { userIds: ['sam'] }],
    ['the same person twice', { userIds: [friend, friend] }],
    [
      'more than five people',
      { userIds: Array.from({ length: 6 }, (_, i) => `7a2d3e4f-0000-4000-8000-00000000000${i}`) },
    ],
    ['no list', {}],
  ])('rejects %s before the repo', async (_name, body) => {
    signedInAs('caller');

    const res = await call('put', `${podId}/picks`, body);

    expect(res.status).toBe(400);
    expect(podsRepo.savePicks).not.toHaveBeenCalled();
  });
});

describe('GET /api/pods/:podId/reveal', () => {
  const reveal: Reveal = {
    podId,
    status: 'closed',
    dissolveReason: null,
    connections: [],
    groups: [],
    canCheckIn: true,
    checkinAnswer: null,
  };

  it('returns the caller’s reveal', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.getReveal).mockResolvedValue(reveal);

    const res = await call('get', `${podId}/reveal`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(reveal);
    expect(podsRepo.getReveal).toHaveBeenCalledWith(callerAuth, podId);
  });

  it('answers 404 until it is revealed', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.getReveal).mockRejectedValue(notInPod());

    expect((await call('get', `${podId}/reveal`)).status).toBe(404);
  });
});

describe('PUT /api/pods/:podId/checkin', () => {
  it('returns the saved answer', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.saveCheckin).mockResolvedValue({ answer: 'planning' });

    const res = await call('put', `${podId}/checkin`, { answer: 'planning' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ answer: 'planning' });
    expect(podsRepo.saveCheckin).toHaveBeenCalledWith(callerAuth, podId, { answer: 'planning' });
  });

  it('answers 409 for a pod that dissolved early', async () => {
    signedInAs('caller');
    vi.mocked(podsRepo.saveCheckin).mockRejectedValue(
      new AmityError(409, 'Nothing to check in on.'),
    );

    expect((await call('put', `${podId}/checkin`, { answer: 'yes' })).status).toBe(409);
  });

  it('rejects an answer that is not yes, no or planning', async () => {
    signedInAs('caller');

    const res = await call('put', `${podId}/checkin`, { answer: 'maybe' });

    expect(res.status).toBe(400);
    expect(podsRepo.saveCheckin).not.toHaveBeenCalled();
  });
});

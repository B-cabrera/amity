import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { ProfileResponse } from '@amity/validation';
import { createApp } from '../app.ts';
import * as locationRepo from '../repos/location.repo.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');
vi.mock('../repos/location.repo.ts');

const app = createApp();
const put = (body: object) =>
  request(app).put('/api/me/location').set('Authorization', 'Bearer token-abc').send(body);
const callerAuth = { user: { id: 'caller' }, accessToken: 'token-abc' };
const profile = { id: 'caller', profileComplete: true } as ProfileResponse;

describe('PUT /api/me/location', () => {
  it('saves a neighborhood for the caller', async () => {
    signedInAs('caller');
    vi.mocked(locationRepo.saveLocation).mockResolvedValue(profile);

    const res = await put({ kind: 'neighborhood', neighborhood: 'ballard', id: 'victim' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(profile);
    expect(locationRepo.saveLocation).toHaveBeenCalledWith(callerAuth, {
      kind: 'neighborhood',
      neighborhood: 'ballard',
    });
  });

  it('saves a trimmed waitlist city', async () => {
    signedInAs('caller');
    vi.mocked(locationRepo.saveLocation).mockResolvedValue(profile);

    const res = await put({ kind: 'waitlist', city: '  Portland ' });

    expect(res.status).toBe(200);
    expect(locationRepo.saveLocation).toHaveBeenCalledWith(callerAuth, {
      kind: 'waitlist',
      city: 'Portland',
    });
  });

  it.each([
    ['an unknown neighborhood', { kind: 'neighborhood', neighborhood: 'atlantis' }],
    ['a blank city', { kind: 'waitlist', city: '   ' }],
    ['an unknown kind', { kind: 'teleport' }],
    ['no body', {}],
  ])('rejects %s before reaching the repo', async (_name, body) => {
    signedInAs('caller');

    const res = await put(body);

    expect(res.status).toBe(400);
    expect(locationRepo.saveLocation).not.toHaveBeenCalled();
  });

  it('needs a signed-in caller', async () => {
    const res = await request(app)
      .put('/api/me/location')
      .send({ kind: 'neighborhood', neighborhood: 'ballard' });

    expect(res.status).toBe(401);
    expect(locationRepo.saveLocation).not.toHaveBeenCalled();
  });
});

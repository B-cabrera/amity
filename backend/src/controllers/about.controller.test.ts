import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { ProfileResponse } from '@amity/validation';
import { createApp } from '../app.ts';
import * as aboutRepo from '../repos/about.repo.ts';
import { AmityError } from '../util/AmityError.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');
vi.mock('../repos/about.repo.ts');

const app = createApp();
const asCaller = (req: request.Test) => req.set('Authorization', 'Bearer token-abc');
const callerAuth = { user: { id: 'caller' }, accessToken: 'token-abc' };
const profile: ProfileResponse = {
  id: 'caller',
  firstName: 'Sam',
  bio: null,
  avatar: null,
  birthdate: '1995-06-01',
  gender: 'woman',
  genderSelfDescribed: null,
  interests: [],
  energy: null,
  traits: [],
  location: null,
  onboardingStep: 'interests',
  profileComplete: false,
};
const body = { firstName: ' Sam ', birthdate: '1995-06-01', gender: 'woman' };

describe('PUT /api/me/about', () => {
  it('saves only the validated fields for the caller', async () => {
    signedInAs('caller');
    vi.mocked(aboutRepo.saveAbout).mockResolvedValue(profile);

    const res = await asCaller(request(app).put('/api/me/about')).send({
      ...body,
      id: 'victim',
      profileCompletedAt: '2020-01-01',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(profile);
    expect(aboutRepo.saveAbout).toHaveBeenCalledWith(callerAuth, {
      firstName: 'Sam',
      birthdate: '1995-06-01',
      gender: 'woman',
    });
  });

  it.each([
    ['an under-18 birthday', { ...body, birthdate: '2020-01-01' }],
    ['an impossible date', { ...body, birthdate: '1995-02-30' }],
    ['a missing gender', { firstName: 'Sam', birthdate: '1995-06-01' }],
    ['an unknown gender', { ...body, gender: 'other' }],
    [
      'a self-described gender over 40 characters',
      { ...body, genderSelfDescribed: 'x'.repeat(41) },
    ],
  ])('rejects %s before reaching the repo', async (_name, invalid) => {
    signedInAs('caller');
    vi.mocked(aboutRepo.saveAbout).mockClear();

    const res = await asCaller(request(app).put('/api/me/about')).send(invalid);

    expect(res.status).toBe(400);
    expect(aboutRepo.saveAbout).not.toHaveBeenCalled();
  });

  it('passes the repo’s errors through as JSON', async () => {
    signedInAs('caller');
    vi.mocked(aboutRepo.saveAbout).mockRejectedValue(
      new AmityError(409, "Your birthday can't be changed."),
    );

    const res = await asCaller(request(app).put('/api/me/about')).send(body);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ message: "Your birthday can't be changed." });
  });
});

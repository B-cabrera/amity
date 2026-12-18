import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { ProfileResponse } from '@amity/validation';
import { createApp } from '../app.ts';
import * as userRepo from '../repos/user.repo.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');
vi.mock('../repos/user.repo.ts');

const app = createApp();
const asCaller = (req: request.Test) => req.set('Authorization', 'Bearer token-abc');
const callerAuth = { user: { id: 'caller' }, accessToken: 'token-abc' };
const profile: ProfileResponse = {
  id: 'caller',
  firstName: 'Sam',
  bio: null,
  avatar: null,
  birthdate: null,
  gender: null,
  genderSelfDescribed: null,
  interests: [],
  energy: null,
  traits: [],
  location: null,
  onboardingStep: null,
  profileComplete: true,
};

describe('/api/me', () => {
  it('GET /profile returns the caller’s profile, ignoring ids in the query', async () => {
    signedInAs('caller');
    vi.mocked(userRepo.getProfile).mockResolvedValue(profile);

    const res = await asCaller(request(app).get('/api/me/profile?id=victim&userId=victim'));

    expect(res.status).toBe(200);
    expect(res.body).toEqual(profile);
    expect(userRepo.getProfile).toHaveBeenCalledWith(callerAuth);
  });

  it('PATCH /profile edits the caller’s profile, and needs at least one field', async () => {
    signedInAs('caller');
    vi.mocked(userRepo.editProfile).mockResolvedValue(profile);

    const ok = await asCaller(request(app).patch('/api/me/profile')).send({
      bio: 'hi',
      id: 'victim',
    });
    expect(ok.status).toBe(200);
    expect(userRepo.editProfile).toHaveBeenCalledWith(callerAuth, { bio: 'hi' });

    const empty = await asCaller(request(app).patch('/api/me/profile')).send({});
    expect(empty.status).toBe(400);
    expect(userRepo.editProfile).toHaveBeenCalledTimes(1);
  });

  it('GET /avatar/upload-url signs an upload for the caller only', async () => {
    signedInAs('caller');
    vi.mocked(userRepo.getAvatarUploadUrl).mockResolvedValue({
      path: 'p',
      token: 't',
      signedUrl: 'u',
    });

    const res = await asCaller(request(app).get('/api/me/avatar/upload-url?userId=victim'));

    expect(res.status).toBe(200);
    expect(userRepo.getAvatarUploadUrl).toHaveBeenCalledWith(callerAuth);
  });

  it('PUT /avatar saves only the validated path for the caller', async () => {
    signedInAs('caller');
    vi.mocked(userRepo.setAvatar).mockResolvedValue(profile);

    const res = await asCaller(request(app).put('/api/me/avatar')).send({
      path: 'caller/avatar/x.jpg',
      userId: 'victim',
    });

    expect(res.status).toBe(200);
    expect(userRepo.setAvatar).toHaveBeenCalledWith(callerAuth, { path: 'caller/avatar/x.jpg' });
  });

  it('PUT /avatar rejects a missing path before reaching the repo', async () => {
    signedInAs('caller');

    const res = await asCaller(request(app).put('/api/me/avatar')).send({});

    expect(res.status).toBe(400);
    expect(userRepo.setAvatar).not.toHaveBeenCalled();
  });
});

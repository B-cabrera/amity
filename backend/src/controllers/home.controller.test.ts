import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { HomeResponse } from '@amity/validation';
import { createApp } from '../app.ts';
import * as homeRepo from '../repos/home.repo.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');
vi.mock('../repos/home.repo.ts');

const app = createApp();
const home: HomeResponse = {
  pod: null,
  nextDropAt: '2026-12-25T03:00:00.000Z',
  unmatchedLastDrop: true,
  lastPod: null,
};

describe('GET /api/me/home', () => {
  it('returns the home screen for the caller', async () => {
    signedInAs('caller');
    vi.mocked(homeRepo.getHome).mockResolvedValue(home);

    const res = await request(app).get('/api/me/home').set('Authorization', 'Bearer token-abc');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(home);
    expect(homeRepo.getHome).toHaveBeenCalledWith({
      user: { id: 'caller' },
      accessToken: 'token-abc',
    });
  });

  it('needs a signed-in caller', async () => {
    const res = await request(app).get('/api/me/home');

    expect(res.status).toBe(401);
    expect(homeRepo.getHome).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { CatalogResponse, ProfileResponse } from '@amity/validation';
import { createApp } from '../app.ts';
import * as catalogRepo from '../repos/catalog.repo.ts';
import * as picksRepo from '../repos/picks.repo.ts';
import { AmityError } from '../util/AmityError.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');
vi.mock('../repos/catalog.repo.ts');
vi.mock('../repos/picks.repo.ts');

const app = createApp();
const asCaller = (req: request.Test) => req.set('Authorization', 'Bearer token-abc');
const callerAuth = { user: { id: 'caller' }, accessToken: 'token-abc' };
const profile = { id: 'caller' } as ProfileResponse;

describe('GET /api/catalog', () => {
  it('returns the catalog for a signed-in caller', async () => {
    signedInAs('caller');
    const catalog: CatalogResponse = { categories: [], traits: [{ slug: 'chill', name: 'Chill' }] };
    vi.mocked(catalogRepo.getCatalog).mockResolvedValue(catalog);

    const res = await asCaller(request(app).get('/api/catalog'));

    expect(res.status).toBe(200);
    expect(res.body).toEqual(catalog);
    expect(catalogRepo.getCatalog).toHaveBeenCalledWith(callerAuth);
  });

  it('needs a signed-in caller', async () => {
    const res = await request(app).get('/api/catalog');

    expect(res.status).toBe(401);
    expect(catalogRepo.getCatalog).not.toHaveBeenCalled();
  });
});

describe('PUT /api/me/interests', () => {
  it('saves only the validated slugs for the caller', async () => {
    signedInAs('caller');
    vi.mocked(picksRepo.saveInterests).mockResolvedValue(profile);

    const res = await asCaller(request(app).put('/api/me/interests')).send({
      interests: ['coffee', 'hiking', 'trivia'],
      userId: 'victim',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual(profile);
    expect(picksRepo.saveInterests).toHaveBeenCalledWith(callerAuth, {
      interests: ['coffee', 'hiking', 'trivia'],
    });
  });

  it.each([
    ['too few', { interests: ['coffee', 'hiking'] }],
    ['too many', { interests: Array.from({ length: 11 }, (_, i) => `interest-${i}`) }],
    ['duplicates', { interests: ['coffee', 'coffee', 'hiking'] }],
    ['no list', {}],
  ])('rejects %s before reaching the repo', async (_, body) => {
    signedInAs('caller');

    const res = await asCaller(request(app).put('/api/me/interests')).send(body);

    expect(res.status).toBe(400);
    expect(picksRepo.saveInterests).not.toHaveBeenCalled();
  });

  it('passes an unavailable-slug error through', async () => {
    signedInAs('caller');
    vi.mocked(picksRepo.saveInterests).mockRejectedValue(
      new AmityError(400, "Some of those interests aren't available. Please pick again."),
    );

    const res = await asCaller(request(app).put('/api/me/interests')).send({
      interests: ['coffee', 'hiking', 'gone'],
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      message: "Some of those interests aren't available. Please pick again.",
    });
  });
});

describe('PUT /api/me/traits', () => {
  it('saves only the validated energy and traits for the caller', async () => {
    signedInAs('caller');
    vi.mocked(picksRepo.saveTraits).mockResolvedValue(profile);

    const res = await asCaller(request(app).put('/api/me/traits')).send({
      energy: 'outgoing',
      traits: ['chill'],
      userId: 'victim',
    });

    expect(res.status).toBe(200);
    expect(picksRepo.saveTraits).toHaveBeenCalledWith(callerAuth, {
      energy: 'outgoing',
      traits: ['chill'],
    });
  });

  it.each([
    ['an unknown energy', { energy: 'loud', traits: ['chill'] }],
    ['no energy', { traits: ['chill'] }],
    ['no traits', { energy: 'outgoing', traits: [] }],
    ['too many traits', { energy: 'outgoing', traits: ['a', 'b', 'c', 'd'] }],
  ])('rejects %s before reaching the repo', async (_, body) => {
    signedInAs('caller');

    const res = await asCaller(request(app).put('/api/me/traits')).send(body);

    expect(res.status).toBe(400);
    expect(picksRepo.saveTraits).not.toHaveBeenCalled();
  });
});

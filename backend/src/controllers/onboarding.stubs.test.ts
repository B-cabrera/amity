import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');

const app = createApp();

describe('onboarding endpoints not built yet', () => {
  it.each([
    ['put', '/api/me/about', { firstName: 'Sam', birthdate: '1995-06-01', gender: 'woman' }],
    ['put', '/api/me/interests', { interests: ['coffee', 'hiking', 'trivia'] }],
    ['put', '/api/me/traits', { energy: 'warm_up', traits: ['chill'] }],
    ['put', '/api/me/location', { kind: 'neighborhood', neighborhood: 'ballard' }],
    ['get', '/api/catalog', undefined],
  ] as const)('%s %s answers 501 to a valid request', async (method, path, body) => {
    signedInAs('caller');

    const res = await request(app)[method](path).set('Authorization', 'Bearer token').send(body);

    expect(res.status).toBe(501);
    expect(res.body).toEqual({ message: "This isn't ready yet." });
  });
});

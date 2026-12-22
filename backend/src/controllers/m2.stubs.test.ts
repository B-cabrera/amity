import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');

const app = createApp();
const conversation = '/api/conversations/6f1c2d3e-0000-4000-8000-000000000001/messages';

// Each M2 worker deletes its rows here as it builds the endpoint.
describe('M2 endpoints not built yet', () => {
  it.each([
    ['get', '/api/me/home', undefined],
    ['get', conversation, undefined],
    ['post', conversation, { body: 'hi', clientId: '0b9d5a3e-8f3c-4b5e-9a39-0f1f2f3f4f5f' }],
  ] as const)('%s %s answers 501 to a valid request', async (method, path, body) => {
    signedInAs('caller');

    const res = await request(app)[method](path).set('Authorization', 'Bearer token').send(body);

    expect(res.status).toBe(501);
    expect(res.body).toEqual({ message: "This isn't ready yet." });
  });

  it('checks the body before the stub', async () => {
    signedInAs('caller');

    const res = await request(app)
      .post(conversation)
      .set('Authorization', 'Bearer token')
      .send({ body: '   ', clientId: 'nope' });

    expect(res.status).toBe(400);
  });
});

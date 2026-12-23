import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');

const app = createApp();
const pod = '/api/pods/6f1c2d3e-0000-4000-8000-000000000001';
const clientId = '0b9d5a3e-8f3c-4b5e-9a39-0f1f2f3f4f5f';

// The worker building these endpoints deletes this file as it replaces the stubs.
describe('M3 pod endpoints not built yet', () => {
  it.each([
    ['post', `${pod}/intro`, { body: 'Hi, I got into hiking in college', clientId }],
    ['post', `${pod}/leave`, undefined],
    ['put', `${pod}/picks`, { userIds: [clientId] }],
    ['get', `${pod}/reveal`, undefined],
    ['put', `${pod}/checkin`, { answer: 'yes' }],
  ] as const)('%s %s answers 501 to a valid request', async (method, path, body) => {
    signedInAs('caller');

    const res = await request(app)[method](path).set('Authorization', 'Bearer token').send(body);

    expect(res.status).toBe(501);
    expect(res.body).toEqual({ message: "This isn't ready yet." });
  });

  it.each([
    ['post', `${pod}/intro`, { body: '   ', clientId }],
    ['put', `${pod}/picks`, { userIds: ['sam'] }],
    ['put', `${pod}/checkin`, { answer: 'maybe' }],
  ] as const)('checks the %s %s body before the stub', async (method, path, body) => {
    signedInAs('caller');

    const res = await request(app)[method](path).set('Authorization', 'Bearer token').send(body);

    expect(res.status).toBe(400);
  });
});

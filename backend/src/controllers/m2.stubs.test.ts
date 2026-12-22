import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');

const app = createApp();

// Each M2 worker deletes its rows here as it builds the endpoint.
describe('M2 endpoints not built yet', () => {
  it.each([['get', '/api/me/home', undefined]] as const)(
    '%s %s answers 501 to a valid request',
    async (method, path, body) => {
      signedInAs('caller');

      const res = await request(app)[method](path).set('Authorization', 'Bearer token').send(body);

      expect(res.status).toBe(501);
      expect(res.body).toEqual({ message: "This isn't ready yet." });
    },
  );
});

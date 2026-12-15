import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { API_PREFIX, api, type Endpoint } from '@amity/validation';
import { createApp } from '../app.ts';

const endpoints: Endpoint[] = Object.values(api).flatMap((group) => Object.values(group));

describe('api router', () => {
  it.each(endpoints.map((endpoint) => [`${endpoint.method} ${endpoint.path}`, endpoint] as const))(
    'mounts %s',
    async (_name, endpoint) => {
      const method = endpoint.method.toLowerCase() as 'get';
      const res = await request(createApp())[method](`${API_PREFIX}${endpoint.path}`).send({});

      expect(res.status).not.toBe(404);
      if (endpoint.protected) expect(res.status).toBe(401);
      else expect(res.status).toBe(400);
    },
  );
});

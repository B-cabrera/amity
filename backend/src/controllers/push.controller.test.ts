import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.ts';
import * as pushTokensRepo from '../repos/pushTokens.repo.ts';
import { signedInAs } from '../../test/fakes.ts';

vi.mock('../db/supabase.ts');
vi.mock('../repos/pushTokens.repo.ts');

const app = createApp();
const asCaller = (req: request.Test) => req.set('Authorization', 'Bearer token-abc');
const callerAuth = { user: { id: 'caller' }, accessToken: 'token-abc' };
const TOKEN = 'ExponentPushToken[AbCdEf0123456789]';

describe('/api/me/push-token', () => {
  it('PUT saves the caller’s token and answers 204', async () => {
    signedInAs('caller');

    const res = await asCaller(
      request(app).put('/api/me/push-token').send({ token: TOKEN, platform: 'ios' }),
    );

    expect(res.status).toBe(204);
    expect(pushTokensRepo.registerPushToken).toHaveBeenCalledWith(callerAuth, {
      token: TOKEN,
      platform: 'ios',
    });
  });

  it('PUT rejects something that is not an Expo push token', async () => {
    signedInAs('caller');

    const res = await asCaller(
      request(app).put('/api/me/push-token').send({ token: 'not-a-token', platform: 'ios' }),
    );

    expect(res.status).toBe(400);
    expect(pushTokensRepo.registerPushToken).not.toHaveBeenCalled();
  });

  it('DELETE removes the caller’s token and answers 204', async () => {
    signedInAs('caller');

    const res = await asCaller(request(app).delete('/api/me/push-token').send({ token: TOKEN }));

    expect(res.status).toBe(204);
    expect(pushTokensRepo.removePushToken).toHaveBeenCalledWith(callerAuth, { token: TOKEN });
  });

  it('needs a signed-in caller', async () => {
    const res = await request(app)
      .put('/api/me/push-token')
      .send({ token: TOKEN, platform: 'ios' });

    expect(res.status).toBe(401);
  });
});

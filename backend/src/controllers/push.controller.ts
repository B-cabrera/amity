import type { api } from '@amity/validation';
import { StatusCodes } from 'http-status-codes';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as pushTokensRepo from '../repos/pushTokens.repo.ts';
import type { Handler } from '../routes/endpoint.ts';

export const registerMyPushToken: Handler<typeof api.me.registerPushToken> = async (req, res) => {
  await pushTokensRepo.registerPushToken(getAuth(res), req.body);
  res.status(StatusCodes.NO_CONTENT).end();
};

export const removeMyPushToken: Handler<typeof api.me.removePushToken> = async (req, res) => {
  await pushTokensRepo.removePushToken(getAuth(res), req.body);
  res.status(StatusCodes.NO_CONTENT).end();
};

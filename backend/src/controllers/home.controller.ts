import type { api } from '@amity/validation';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as homeRepo from '../repos/home.repo.ts';
import type { Handler } from '../routes/endpoint.ts';

export const getMyHome: Handler<typeof api.me.getHome> = async (_req, res) => {
  res.json(await homeRepo.getHome(getAuth(res)));
};

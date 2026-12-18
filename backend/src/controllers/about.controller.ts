import type { api } from '@amity/validation';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as aboutRepo from '../repos/about.repo.ts';
import type { Handler } from '../routes/endpoint.ts';

export const saveMyAbout: Handler<typeof api.me.saveAbout> = async (req, res) => {
  res.json(await aboutRepo.saveAbout(getAuth(res), req.body));
};

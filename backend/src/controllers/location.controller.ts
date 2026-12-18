import type { api } from '@amity/validation';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as locationRepo from '../repos/location.repo.ts';
import type { Handler } from '../routes/endpoint.ts';

export const saveMyLocation: Handler<typeof api.me.saveLocation> = async (req, res) => {
  res.json(await locationRepo.saveLocation(getAuth(res), req.body));
};

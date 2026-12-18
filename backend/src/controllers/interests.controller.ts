import type { api } from '@amity/validation';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as catalogRepo from '../repos/catalog.repo.ts';
import * as picksRepo from '../repos/picks.repo.ts';
import type { Handler } from '../routes/endpoint.ts';

export const getCatalog: Handler<typeof api.catalog.get> = async (req, res) => {
  res.json(await catalogRepo.getCatalog(getAuth(res)));
};

export const saveMyInterests: Handler<typeof api.me.saveInterests> = async (req, res) => {
  res.json(await picksRepo.saveInterests(getAuth(res), req.body));
};

export const saveMyTraits: Handler<typeof api.me.saveTraits> = async (req, res) => {
  res.json(await picksRepo.saveTraits(getAuth(res), req.body));
};

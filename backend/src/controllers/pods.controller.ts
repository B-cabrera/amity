import { StatusCodes } from 'http-status-codes';
import { z } from 'zod';
import type { api } from '@amity/validation';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as podsRepo from '../repos/pods.repo.ts';
import type { Handler } from '../routes/endpoint.ts';
import { AmityError } from '../util/AmityError.ts';

/** An id that isn't a UUID can't name a pod, and the database would reject it as a 500. */
function podIdOf(params: Record<string, string>) {
  const parsed = z.guid().safeParse(params.podId);
  if (!parsed.success) throw new AmityError(StatusCodes.NOT_FOUND, 'Pod not found.');
  return parsed.data;
}

export const postIntro: Handler<typeof api.pods.postIntro> = async (req, res) => {
  const { message, created } = await podsRepo.postIntro(
    getAuth(res),
    podIdOf(req.params),
    req.body,
  );

  res.status(created ? StatusCodes.CREATED : StatusCodes.OK).json(message);
};

export const leavePod: Handler<typeof api.pods.leave> = async (req, res) => {
  await podsRepo.leavePod(getAuth(res), podIdOf(req.params));

  res.status(StatusCodes.NO_CONTENT).end();
};

export const savePicks: Handler<typeof api.pods.savePicks> = async (req, res) => {
  res.json(await podsRepo.savePicks(getAuth(res), podIdOf(req.params), req.body));
};

export const getReveal: Handler<typeof api.pods.getReveal> = async (req, res) => {
  res.json(await podsRepo.getReveal(getAuth(res), podIdOf(req.params)));
};

export const saveCheckin: Handler<typeof api.pods.saveCheckin> = async (req, res) => {
  res.json(await podsRepo.saveCheckin(getAuth(res), podIdOf(req.params), req.body));
};

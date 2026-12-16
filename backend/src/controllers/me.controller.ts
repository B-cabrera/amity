import type { api } from '@amity/validation';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as userRepo from '../repos/user.repo.ts';
import type { Handler } from '../routes/endpoint.ts';

export const getMyProfile: Handler<typeof api.me.getProfile> = async (req, res) => {
  res.json(await userRepo.getProfile(getAuth(res)));
};

export const completeMyProfile: Handler<typeof api.me.completeProfile> = async (req, res) => {
  res.json(await userRepo.completeProfile(getAuth(res), req.body));
};

export const editMyProfile: Handler<typeof api.me.editProfile> = async (req, res) => {
  res.json(await userRepo.editProfile(getAuth(res), req.body));
};

export const getMyAvatarUploadUrl: Handler<typeof api.me.getAvatarUploadUrl> = async (req, res) => {
  res.json(await userRepo.getAvatarUploadUrl(getAuth(res)));
};

export const setMyAvatar: Handler<typeof api.me.setAvatar> = async (req, res) => {
  res.json(await userRepo.setAvatar(getAuth(res), req.body));
};

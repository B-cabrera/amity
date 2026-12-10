import { RequestHandler } from 'express';
import type { CompleteProfileRequest, EditProfileRequest } from '@amity/validation';
import { getAuth } from '../middlewares/auth.guard.ts';
import * as userRepo from '../repos/user.repo.ts';

export const getMyProfile: RequestHandler = async (req, res) => {
  res.json(await userRepo.getProfile(getAuth(res)));
};

export const completeMyProfile: RequestHandler = async (req, res) => {
  res.json(await userRepo.completeProfile(getAuth(res), req.body as CompleteProfileRequest));
};

export const editMyProfile: RequestHandler = async (req, res) => {
  res.json(await userRepo.editProfile(getAuth(res), req.body as EditProfileRequest));
};

export const getMyAvatarUploadUrl: RequestHandler = async (req, res) => {
  res.json(await userRepo.getAvatarUploadUrl(getAuth(res)));
};

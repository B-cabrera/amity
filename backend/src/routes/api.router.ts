import { Router } from 'express';
import { api } from '@amity/validation';
import { logOut, refreshSession, requestOtp, verifyOtp } from '../controllers/auth.controller.ts';
import {
  completeMyProfile,
  editMyProfile,
  getMyAvatarUploadUrl,
  getMyProfile,
  setMyAvatar,
} from '../controllers/me.controller.ts';
import { mount } from './endpoint.ts';

export function createApiRouter() {
  const router = Router();

  mount(router, api.auth.requestOtp, requestOtp);
  mount(router, api.auth.verifyOtp, verifyOtp);
  mount(router, api.auth.refreshSession, refreshSession);
  mount(router, api.auth.logOut, logOut);

  mount(router, api.me.getProfile, getMyProfile);
  mount(router, api.me.completeProfile, completeMyProfile);
  mount(router, api.me.editProfile, editMyProfile);
  mount(router, api.me.getAvatarUploadUrl, getMyAvatarUploadUrl);
  mount(router, api.me.setAvatar, setMyAvatar);

  return router;
}

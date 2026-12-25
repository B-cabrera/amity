import { Router } from 'express';
import { api } from '@amity/validation';
import { saveMyAbout } from '../controllers/about.controller.ts';
import { logOut, refreshSession, requestOtp, verifyOtp } from '../controllers/auth.controller.ts';
import {
  editMyProfile,
  getMyAvatarUploadUrl,
  getMyProfile,
  setMyAvatar,
} from '../controllers/me.controller.ts';
import { getCatalog, saveMyInterests, saveMyTraits } from '../controllers/interests.controller.ts';
import { saveMyLocation } from '../controllers/location.controller.ts';
import { getMyHome } from '../controllers/home.controller.ts';
import { registerMyPushToken, removeMyPushToken } from '../controllers/push.controller.ts';
import {
  listConversations,
  listMessages,
  sendMessage,
} from '../controllers/conversations.controller.ts';
import {
  getReveal,
  leavePod,
  postIntro,
  saveCheckin,
  savePicks,
} from '../controllers/pods.controller.ts';
import { mount } from './endpoint.ts';

export function createApiRouter() {
  const router = Router();

  mount(router, api.auth.requestOtp, requestOtp);
  mount(router, api.auth.verifyOtp, verifyOtp);
  mount(router, api.auth.refreshSession, refreshSession);
  mount(router, api.auth.logOut, logOut);

  mount(router, api.me.getProfile, getMyProfile);
  mount(router, api.me.editProfile, editMyProfile);
  mount(router, api.me.getAvatarUploadUrl, getMyAvatarUploadUrl);
  mount(router, api.me.setAvatar, setMyAvatar);
  mount(router, api.me.saveAbout, saveMyAbout);
  mount(router, api.me.saveInterests, saveMyInterests);
  mount(router, api.me.saveTraits, saveMyTraits);
  mount(router, api.me.saveLocation, saveMyLocation);
  mount(router, api.me.getHome, getMyHome);
  mount(router, api.me.registerPushToken, registerMyPushToken);
  mount(router, api.me.removePushToken, removeMyPushToken);

  mount(router, api.catalog.get, getCatalog);

  mount(router, api.pods.postIntro, postIntro);
  mount(router, api.pods.leave, leavePod);
  mount(router, api.pods.savePicks, savePicks);
  mount(router, api.pods.getReveal, getReveal);
  mount(router, api.pods.saveCheckin, saveCheckin);

  mount(router, api.conversations.list, listConversations);
  mount(router, api.conversations.listMessages, listMessages);
  mount(router, api.conversations.sendMessage, sendMessage);

  return router;
}

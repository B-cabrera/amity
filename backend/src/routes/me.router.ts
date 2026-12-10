import { Router } from 'express';
import { completeProfileSchema, editProfileSchema } from '@amity/validation';
import {
  completeMyProfile,
  editMyProfile,
  getMyAvatarUploadUrl,
  getMyProfile,
} from '../controllers/me.controller.ts';
import { guardProtectedRoutes } from '../middlewares/auth.guard.ts';
import { validateBody } from '../middlewares/validate.ts';

export const meRouter = Router();

meRouter.use(guardProtectedRoutes);

meRouter.get('/profile', getMyProfile);
meRouter.put('/profile', validateBody(completeProfileSchema), completeMyProfile);
meRouter.patch('/profile', validateBody(editProfileSchema), editMyProfile);
meRouter.get('/avatar/upload-url', getMyAvatarUploadUrl);

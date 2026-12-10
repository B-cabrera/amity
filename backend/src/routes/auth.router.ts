import { Router } from 'express';
import { refreshSessionSchema, requestOtpSchema, verifyOtpSchema } from '@amity/validation';
import { logOut, refreshSession, requestOtp, verifyOtp } from '../controllers/auth.controller.ts';
import { guardProtectedRoutes } from '../middlewares/auth.guard.ts';
import { validateBody } from '../middlewares/validate.ts';

export const authRouter = Router();

authRouter.post('/otp', validateBody(requestOtpSchema), requestOtp);
authRouter.post('/verify', validateBody(verifyOtpSchema), verifyOtp);
authRouter.post('/refresh', validateBody(refreshSessionSchema), refreshSession);
authRouter.post('/logout', guardProtectedRoutes, logOut);

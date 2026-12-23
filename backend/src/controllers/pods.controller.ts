import { api } from '@amity/validation';
import type { Handler } from '../routes/endpoint.ts';
import { notImplemented } from '../util/notImplemented.ts';

export const postIntro: Handler<typeof api.pods.postIntro> = notImplemented;
export const leavePod: Handler<typeof api.pods.leave> = notImplemented;
export const savePicks: Handler<typeof api.pods.savePicks> = notImplemented;
export const getReveal: Handler<typeof api.pods.getReveal> = notImplemented;
export const saveCheckin: Handler<typeof api.pods.saveCheckin> = notImplemented;

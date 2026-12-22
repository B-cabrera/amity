import { api } from '@amity/validation';
import type { Handler } from '../routes/endpoint.ts';
import { notImplemented } from '../util/notImplemented.ts';

export const getMyHome: Handler<typeof api.me.getHome> = notImplemented;

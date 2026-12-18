import type { api } from '@amity/validation';
import type { Handler } from '../routes/endpoint.ts';
import { notImplemented } from '../util/notImplemented.ts';

export const saveMyAbout: Handler<typeof api.me.saveAbout> = notImplemented;

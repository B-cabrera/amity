import type { api } from '@amity/validation';
import type { Handler } from '../routes/endpoint.ts';
import { notImplemented } from '../util/notImplemented.ts';

export const getCatalog: Handler<typeof api.catalog.get> = notImplemented;

export const saveMyInterests: Handler<typeof api.me.saveInterests> = notImplemented;

export const saveMyTraits: Handler<typeof api.me.saveTraits> = notImplemented;

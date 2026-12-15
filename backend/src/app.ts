import express from 'express';
import { API_PREFIX } from '@amity/validation';
import { createApiRouter } from './routes/api.router.ts';
import { handleErrors, notFound } from './middlewares/errors.ts';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (req, res) => {
    res.json({ ok: true });
  });

  app.use(API_PREFIX, createApiRouter());

  app.use(notFound);
  app.use(handleErrors);

  return app;
}

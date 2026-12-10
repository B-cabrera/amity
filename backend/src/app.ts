import express from 'express';
import { authRouter } from './routes/auth.router.ts';
import { meRouter } from './routes/me.router.ts';
import { handleErrors, notFound } from './middlewares/errors.ts';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (req, res) => {
    res.json({ ok: true });
  });

  const api = express.Router();
  api.use('/auth', authRouter);
  api.use('/me', meRouter);
  app.use('/api', api);

  app.use(notFound);
  app.use(handleErrors);

  return app;
}

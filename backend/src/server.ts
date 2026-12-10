import { createApp } from './app.ts';
import { env } from './env.ts';
import { getLogger } from './logger.ts';

const LOGGER = getLogger('server.ts');

createApp().listen(env.PORT, () => {
  LOGGER.info(`Amity API listening on port ${env.PORT}`);
});

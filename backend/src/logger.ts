import { createLogger, format, Logger, transports } from 'winston';
import { env } from './env.ts';

let instance: Logger | undefined;

export function getLogger(caller: string) {
  instance ??= createLogger({
    format: format.combine(
      format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
      ...(env.NODE_ENV === 'development' ? [format.colorize()] : []),
      format.printf((info) => `${info.timestamp} ${info.level} [${info.caller}] ${info.message}`),
    ),
    transports: [new transports.Console()],
    silent: env.NODE_ENV === 'test',
  });

  return instance.child({ caller });
}

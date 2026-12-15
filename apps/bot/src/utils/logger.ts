import { createLogger, format, transports } from 'winston';

export const logger = createLogger({
  silent: process.env.NODE_ENV === 'test',
  transports: [new transports.Console()],
  format: format.combine(
    format.timestamp({ format: 'DD/MM/YY HH:mm:ss' }),
    format.simple(),
    format.printf(
      (msg) => `${msg.timestamp} [${msg.level.toUpperCase()}] ${msg.message}`,
    ),
  ),
});

import { pino } from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', '*.password', '*.newPassword', '*.currentPassword', '*.passwordHash', '*.accessToken', '*.refreshToken'],
    censor: '[redacted]',
  },
  ...(env.NODE_ENV === 'development' && { transport: { target: 'pino-pretty', options: { ignore: 'pid,hostname' } } }),
});

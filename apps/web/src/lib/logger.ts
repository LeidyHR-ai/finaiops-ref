import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  timestamp: pino.stdTimeFunctions.isoTime,
  base: { service: 'finaiops-web', env: process.env.NODE_ENV },
  redact: {
    paths: ['password', 'token', 'authorization', 'clientSecret', '*.password', '*.secret'],
    remove: true,
  },
});

export function withRequestId(requestId: string) {
  return logger.child({ requestId });
}

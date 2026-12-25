import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env';

const limiter = (limit: number, minutes: number, key?: (req: Request) => string) => rateLimit({
  limit, windowMs: minutes * 60_000, standardHeaders: 'draft-7', legacyHeaders: false,
  // Tests share one IP; the rate-limit test opts in with a header.
  skip: (req) => env.NODE_ENV === 'test' && !req.get('x-test-rate-limit'),
  ...(key && { keyGenerator: key }),
  handler: (_req, res) => { res.status(429).json({ success: false, code: 'RATE_LIMITED', message: 'Too many attempts. Please wait a few minutes and try again.', errors: [] }); },
});

const account = (req: Request) => String(req.body?.phone ?? req.body?.email ?? '').toLowerCase().replace(/\s/g, '').slice(0, 100);
export const globalLimiter = limiter(600, 1);
/** Per account and address first, so guessing one password is slow, then per address against password spraying. */
export const loginLimiters = [limiter(8, 15, (req) => `${ipKeyGenerator(req.ip ?? '')}:${account(req)}`), limiter(60, 15)];
export const registerLimiter = limiter(10, 60);

import type { Request } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@apna-mart/shared-types';
import { env, isProduction } from '../config/env';
import { UserModel } from '../modules/users/user.model';
import { forbidden, unauthorized } from '../utils/errors';

export interface AuthUser { id: string; role: Role; name: string }
export const ACCESS_COOKIE = 'am_access';
export const REFRESH_COOKIE = 'am_refresh';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
// Outside production the API's own origin is allowed too, so admin endpoints work from the /docs page.
export const allowedOrigins = new Set([new URL(env.ADMIN_WEB_URL).origin, ...env.CORS_ALLOWED_ORIGINS, ...(isProduction ? [] : [new URL(env.PUBLIC_API_URL).origin])]);

/** CSRF defence for cookie sessions: a custom header (forces a CORS preflight) plus an Origin check. */
export function assertCsrfSafe(req: Request): void {
  if (SAFE_METHODS.has(req.method)) return;
  const origin = req.get('origin');
  if (req.get('x-apna-client') !== 'admin-web' || (origin && !allowedOrigins.has(origin))) throw forbidden('Request blocked', 'CSRF_BLOCKED');
}

export async function authenticate(req: Request, access: 'public' | 'any' | Role, allowPasswordChange = false): Promise<AuthUser | undefined> {
  if (access === 'public') return undefined;
  const header = req.get('authorization');
  const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  const cookie = req.cookies?.[ACCESS_COOKIE] as string | undefined;
  const token = bearer ?? cookie;
  if (!token) throw unauthorized();
  if (!bearer) assertCsrfSafe(req);

  let claims: { sub?: string; iat?: number };
  try {
    claims = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], issuer: 'apna-mart' }) as { sub?: string; iat?: number };
  } catch {
    throw unauthorized('Your session has expired', 'TOKEN_EXPIRED');
  }
  // Read on every request so deactivation and role changes apply immediately, not when the token expires.
  const user = await UserModel.findById(claims.sub).select('role name isActive mustChangePassword sessionsValidFrom').lean();
  if (!user || !user.isActive) throw unauthorized('This account is not active', 'ACCOUNT_INACTIVE');
  if (user.sessionsValidFrom && (claims.iat ?? 0) < Math.floor(user.sessionsValidFrom.getTime() / 1000)) throw unauthorized('Please log in again', 'TOKEN_EXPIRED');
  if (access !== 'any' && user.role !== access) throw forbidden();
  if (user.mustChangePassword && !allowPasswordChange) throw forbidden('Change your temporary password to continue', 'PASSWORD_CHANGE_REQUIRED');
  return { id: String(user._id), role: user.role, name: user.name };
}

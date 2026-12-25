import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import type { SessionDto } from '@apna-mart/shared-types';
import { adminLoginBody, changePasswordBody, phoneLoginBody, refreshBody, registerBody } from '@apna-mart/validation';
import { durationMs, env, isProduction } from '../../config/env';
import { ACCESS_COOKIE, REFRESH_COOKIE, assertCsrfSafe } from '../../middleware/auth';
import { loginLimiters, registerLimiter } from '../../middleware/rate-limit';
import { ApiModule } from '../../utils/api-module';
import { notFound, unauthorized } from '../../utils/errors';
import { UserModel, toUserDto } from '../users/user.model';
import * as auth from './auth.service';

const cookie = (path: string, maxAge: number): CookieOptions => ({ httpOnly: true, secure: isProduction, sameSite: 'strict', path, maxAge });
const REFRESH_PATH = '/api/v1/auth';

/** Admin sessions live only in HTTP-only cookies: page scripts never see the tokens. */
function setAdminCookies(res: Response, s: SessionDto) {
  res.cookie(ACCESS_COOKIE, s.accessToken, cookie('/', durationMs(env.JWT_ACCESS_EXPIRY)));
  res.cookie(REFRESH_COOKIE, s.refreshToken, cookie(REFRESH_PATH, durationMs(env.JWT_REFRESH_EXPIRY)));
  return { user: s.user };
}
const clearAdminCookies = (res: Response) => {
  res.clearCookie(ACCESS_COOKIE, { ...cookie('/', 0), maxAge: undefined });
  res.clearCookie(REFRESH_COOKIE, { ...cookie(REFRESH_PATH, 0), maxAge: undefined });
};
const refreshCookie = (req: Request) => req.cookies?.[REFRESH_COOKIE] as string | undefined;

export const authModule = new ApiModule('/auth', 'Authentication')
  .route('post', '/register', { summary: 'Register a customer', access: 'public', body: registerBody, status: 201, before: [registerLimiter] }, ({ body }) => auth.register(body))
  .route('post', '/login', { summary: 'Customer login with mobile number and password', access: 'public', body: phoneLoginBody, before: loginLimiters }, ({ body }) => auth.login({ phone: body.phone }, body.password, 'CUSTOMER'))
  .route('post', '/delivery/login', { summary: 'Delivery person login', access: 'public', body: phoneLoginBody, before: loginLimiters }, ({ body }) => auth.login({ phone: body.phone }, body.password, 'DELIVERY_PERSON'))
  .route('post', '/admin/login', { summary: 'Admin login (sets HTTP-only cookies)', access: 'public', body: adminLoginBody, before: loginLimiters }, async ({ body, res }) => setAdminCookies(res, await auth.login({ email: body.email }, body.password, 'ADMIN')))
  .route('post', '/refresh', { summary: 'Rotate the refresh token', access: 'public', body: refreshBody }, async ({ body, req, res }) => {
    if (body.refreshToken) return auth.refresh(body.refreshToken);
    const token = refreshCookie(req);
    if (!token) throw unauthorized();
    assertCsrfSafe(req);
    try {
      return setAdminCookies(res, await auth.refresh(token));
    } catch (e) {
      clearAdminCookies(res);
      throw e;
    }
  })
  .route('post', '/logout', { summary: 'End this session', access: 'public', body: refreshBody.extend({ pushToken: z.string().max(200).optional() }) }, async ({ body, req, res }) => {
    const fromCookie = refreshCookie(req);
    if (fromCookie && !body.refreshToken) assertCsrfSafe(req);
    await auth.logout(body.refreshToken ?? fromCookie, body.pushToken);
    if (fromCookie) clearAdminCookies(res);
  })
  .route('post', '/change-password', { summary: 'Change password and sign out other devices', access: 'any', body: changePasswordBody, allowPasswordChange: true, before: loginLimiters }, async ({ body, user, res }) => {
    const session = await auth.changePassword(user.id, body.currentPassword, body.newPassword);
    return user.role === 'ADMIN' ? setAdminCookies(res, session) : session;
  })
  .route('get', '/me', { summary: 'Current account', access: 'any', allowPasswordChange: true }, async ({ user }) => {
    const u = await UserModel.findById(user.id).lean();
    if (!u) throw notFound('Account');
    return toUserDto(u);
  });

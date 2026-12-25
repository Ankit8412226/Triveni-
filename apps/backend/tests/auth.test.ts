import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { PASSWORD, app, as, guest, nextPhone, user } from './helpers';

const { RefreshTokenModel } = await import('../src/modules/auth/refresh-token.model');

describe('customer accounts', () => {
  it('registers, normalises the number and logs in without any OTP', async () => {
    const phone = nextPhone();
    const r = await guest('post', '/auth/register', { name: 'Ravi', phone: `+91 ${phone}`, password: PASSWORD, role: 'ADMIN' }).expect(201);
    expect(r.body.data.user).toMatchObject({ phone, role: 'CUSTOMER', promoOptIn: false });
    expect(JSON.stringify(r.body)).not.toContain('passwordHash');
    await guest('post', '/auth/login', { phone, password: PASSWORD }).expect(200);
    await guest('post', '/auth/send-otp', { phone }).expect(404);
    await guest('post', '/auth/register', { name: 'X', phone, password: PASSWORD }).expect(409);
  });
  it('gives the same answer for a wrong password and an unknown number', async () => {
    const c = await user('CUSTOMER');
    const a = await guest('post', '/auth/login', { phone: c.phone, password: 'wrong' }).expect(401);
    const b = await guest('post', '/auth/login', { phone: nextPhone(), password: 'wrong' }).expect(401);
    expect({ ...a.body, requestId: 0 }).toEqual({ ...b.body, requestId: 0 });
  });
  it('rejects weak passwords and query injection', async () => {
    await guest('post', '/auth/register', { name: 'X', phone: nextPhone(), password: 'short' }).expect(400);
    await guest('post', '/auth/login', { phone: { $gt: '' }, password: { $gt: '' } }).expect(400);
  });
  it('limits repeated guesses', async () => {
    const c = await user('CUSTOMER');
    const codes: number[] = [];
    for (let i = 0; i < 10; i++) codes.push((await guest('post', '/auth/login', { phone: c.phone, password: 'wrong' }, { 'x-test-rate-limit': '1' })).status);
    expect(codes.slice(0, 8).every((s) => s === 401)).toBe(true);
    expect(codes.at(-1)).toBe(429);
  });
  it('resets a forgotten password through the admin', async () => {
    const [admin, c] = [await user('ADMIN'), await user('CUSTOMER')];
    const { temporaryPassword } = (await admin.api('post', `/admin/customers/${c.id}/reset-password`).expect(200)).body.data;
    await guest('post', '/auth/refresh', { refreshToken: c.session.refreshToken }).expect(401);
    const s = (await guest('post', '/auth/login', { phone: c.phone, password: temporaryPassword }).expect(200)).body.data;
    expect(s.user.mustChangePassword).toBe(true);
    expect((await as(s.accessToken)('get', '/cart').expect(403)).body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    const next = (await as(s.accessToken)('post', '/auth/change-password', { currentPassword: temporaryPassword, newPassword: 'fresh12345' }).expect(200)).body.data;
    await as(next.accessToken)('get', '/cart').expect(200);
  });
});

describe('sessions', () => {
  it('rotates refresh tokens, tolerates a lost response, and revokes everything on reuse', async () => {
    const c = await user('CUSTOMER');
    const old = c.session.refreshToken;
    const second = (await guest('post', '/auth/refresh', { refreshToken: old }).expect(200)).body.data.refreshToken;
    expect(second).not.toBe(old);
    await guest('post', '/auth/refresh', { refreshToken: old }).expect(200);
    await RefreshTokenModel.updateMany({ userId: c.id, revokedReason: 'ROTATED' }, { revokedAt: new Date(Date.now() - 60_000) });
    await guest('post', '/auth/refresh', { refreshToken: old }).expect(401);
    await guest('post', '/auth/refresh', { refreshToken: second }).expect(401);
  });
  it('logs out, and does not allow the grace window afterwards', async () => {
    const c = await user('CUSTOMER');
    const next = (await guest('post', '/auth/refresh', { refreshToken: c.session.refreshToken }).expect(200)).body.data.refreshToken;
    await guest('post', '/auth/logout', { refreshToken: next }).expect(200);
    await guest('post', '/auth/refresh', { refreshToken: next }).expect(401);
    await guest('post', '/auth/refresh', { refreshToken: c.session.refreshToken }).expect(401);
  });
  it('cuts off a deactivated customer immediately', async () => {
    const [admin, c] = [await user('ADMIN'), await user('CUSTOMER')];
    await c.api('get', '/cart').expect(200);
    await admin.api('patch', `/admin/customers/${c.id}/status`, { isActive: false }).expect(200);
    await c.api('get', '/cart').expect(401);
  });
});

describe('admin cookies and CSRF', () => {
  it('keeps tokens out of the response body and blocks cross-site writes', async () => {
    const admin = await user('ADMIN');
    const agent = request.agent(app);
    const r = await agent.post('/api/v1/auth/admin/login').send({ email: admin.email, password: PASSWORD }).expect(200);
    expect(r.body.data.accessToken).toBeUndefined();
    expect(String(r.headers['set-cookie'])).toMatch(/am_access=.*HttpOnly.*SameSite=Strict/);
    await agent.get('/api/v1/admin/settings').expect(200);
    const patch = () => agent.patch('/api/v1/admin/settings').send({ storeName: 'Apna Mart' });
    expect((await patch().expect(403)).body.code).toBe('CSRF_BLOCKED');
    await patch().set('X-Apna-Client', 'admin-web').set('Origin', 'https://evil.example').expect(403);
    await patch().set('X-Apna-Client', 'admin-web').set('Origin', 'http://localhost:4000').expect(403);
    const website = await request(app).get('/api/v1/products').set('Origin', 'http://localhost:4000').expect(200);
    expect(website.headers['access-control-allow-origin']).toBe('http://localhost:4000');
    expect(website.headers['access-control-allow-credentials']).toBeUndefined();
    await patch().set('X-Apna-Client', 'admin-web').set('Origin', 'http://localhost:3000').expect(200);
    await agent.post('/api/v1/auth/refresh').set('X-Apna-Client', 'admin-web').send({}).expect(200);
    await agent.post('/api/v1/auth/logout').set('X-Apna-Client', 'admin-web').send({}).expect(200);
    await agent.get('/api/v1/admin/settings').expect(401);
  });
  it('separates the three login doors', async () => {
    const [admin, rider] = [await user('ADMIN'), await user('DELIVERY_PERSON')];
    await guest('post', '/auth/login', { phone: rider.phone, password: PASSWORD }).expect(401);
    await guest('post', '/auth/delivery/login', { phone: admin.phone, password: PASSWORD }).expect(401);
    await guest('post', '/auth/delivery/login', { phone: rider.phone, password: PASSWORD }).expect(200);
  });
});

describe('access rules', () => {
  it('closes every admin and delivery endpoint to customers and guests', async () => {
    const doc = (await request(app).get('/openapi.json').expect(200)).body as { paths: Record<string, Record<string, unknown>> };
    const c = await user('CUSTOMER');
    const id = 'a'.repeat(24);
    let checked = 0;
    for (const [path, methods] of Object.entries(doc.paths)) {
      if (!/^\/api\/v1\/(admin|delivery)\//.test(path)) continue;
      for (const m of Object.keys(methods) as 'get'[]) {
        const url = path.replace('/api/v1', '').replace(/\{\w+\}/g, id);
        expect((await guest(m, url)).status, `${m} ${url} guest`).toBe(401);
        expect((await c.api(m, url)).status, `${m} ${url} customer`).toBe(403);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(45);
  });
});

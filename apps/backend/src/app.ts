import { randomUUID } from 'node:crypto';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env, isProduction } from './config/env';
import { logger } from './config/logger';
import { allowedOrigins } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error';
import { globalLimiter } from './middleware/rate-limit';
import { addressModule } from './modules/addresses/address.routes';
import { authModule } from './modules/auth/auth.routes';
import { adminBannerModule, bannerModule } from './modules/banners/banner.routes';
import { cartModule } from './modules/cart/cart.routes';
import { adminCategoryModule, categoryModule } from './modules/categories/category.routes';
import { checkoutModule } from './modules/checkout/checkout.routes';
import { adminCouponModule, couponModule } from './modules/coupons/coupon.routes';
import { dashboardModule } from './modules/dashboard/dashboard.routes';
import { adminDeliveryModule, deliveryModule } from './modules/delivery/delivery.routes';
import { adminNotificationModule, notificationModule } from './modules/notifications/notification.routes';
import { adminOrderModule, orderModule } from './modules/orders/order.routes';
import { adminProductModule, productModule } from './modules/products/product.routes';
import { settingsModule } from './modules/settings/settings.routes';
import { uploadModule } from './modules/uploads/upload.routes';
import { adminCustomerModule, userModule } from './modules/users/user.routes';
import { storage } from './services/storage';
import { localStorageRouter } from './services/storage/local';
import { openApiDocument } from './utils/api-module';

const modules = [
  authModule, userModule, addressModule, categoryModule, productModule, bannerModule, couponModule, cartModule, checkoutModule, orderModule, deliveryModule, notificationModule, settingsModule,
  adminProductModule, adminCategoryModule, adminBannerModule, adminCouponModule, adminOrderModule, adminCustomerModule, adminDeliveryModule, adminNotificationModule, uploadModule, dashboardModule,
];

export function createApp() {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');
  app.use(pinoHttp({
    logger,
    genReqId: (req, res) => {
      const given = req.headers['x-request-id'];
      const id = typeof given === 'string' && /^[\w-]{8,64}$/.test(given) ? given : randomUUID();
      res.setHeader('X-Request-Id', id);
      return id;
    },
    autoLogging: { ignore: (req) => req.url === '/health' },
    // Search text and phone numbers can appear in query strings, so only the path is logged.
    serializers: { req: (r) => ({ id: r.id, method: r.method, path: String(r.url).split('?')[0] }), res: (r) => ({ statusCode: r.statusCode }) },
  }));
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  // The public website may only read, and never with a login. It is not a trusted origin for the admin session.
  const website = new URL(env.WEBSITE_URL).origin;
  app.use(cors((req, done) => { done(null, req.headers.origin === website && !allowedOrigins.has(website) ? { origin: website, methods: ['GET'], maxAge: 600 } : { origin: [...allowedOrigins], credentials: true, maxAge: 600 }); }));
  app.use(compression());

  app.get('/health', (_req, res) => {
    const ok = mongoose.connection.readyState === 1;
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degraded', database: ok ? 'connected' : 'disconnected', uptimeSeconds: Math.round(process.uptime()) });
  });
  if (env.STORAGE_DRIVER === 'local') app.use('/dev-media', localStorageRouter(storage));
  if (!isProduction) {
    app.get('/openapi.json', (_req, res) => { res.json(openApiDocument()); });
    app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument(), {
      customSiteTitle: 'Apna Mart API',
      swaggerOptions: { persistAuthorization: true, tagsSorter: 'alpha', requestInterceptor: (r: { headers: Record<string, string> }) => { r.headers['X-Apna-Client'] = 'admin-web'; return r; } },
    }));
  }
  app.use('/api/v1', globalLimiter, express.json({ limit: '200kb' }), cookieParser(), (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); }, ...modules.map((m) => m.router));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

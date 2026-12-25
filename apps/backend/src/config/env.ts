import { z } from 'zod';

const blank = (v: unknown) => (v === '' ? undefined : v);
const optional = z.preprocess(blank, z.string().optional());
const flag = (d: 'true' | 'false') => z.preprocess(blank, z.enum(['true', 'false']).default(d)).transform((v) => v === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(8000),
  MONGODB_URI: z.string().min(1),
  MONGODB_DB_NAME: z.string().min(1).default('apna_mart'),
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_ACCESS_EXPIRY: z.string().regex(/^\d+[smhd]$/).default('15m'),
  JWT_REFRESH_EXPIRY: z.string().regex(/^\d+[smhd]$/).default('30d'),
  STORAGE_DRIVER: z.enum(['s3', 'local']).default('s3'),
  AWS_REGION: z.string().default('ap-south-1'),
  AWS_S3_BUCKET: optional,
  AWS_CLOUDFRONT_URL: optional,
  PUBLIC_API_URL: z.preprocess(blank, z.url().default('http://localhost:8000')),
  EXPO_ACCESS_TOKEN: optional,
  RUN_WORKER_IN_PROCESS: flag('false'),
  ADMIN_WEB_URL: z.preprocess(blank, z.url().default('http://localhost:3000')),
  WEBSITE_URL: z.preprocess(blank, z.url().default('http://localhost:4000')),
  CORS_ALLOWED_ORIGINS: z.string().default('').transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
}).superRefine((v, ctx) => {
  const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (v.STORAGE_DRIVER === 's3' && !v.AWS_S3_BUCKET) fail('AWS_S3_BUCKET', 'is required when STORAGE_DRIVER=s3');
  if (v.JWT_ACCESS_SECRET === v.JWT_REFRESH_SECRET) fail('JWT_REFRESH_SECRET', 'must differ from JWT_ACCESS_SECRET');
  if (v.NODE_ENV === 'production') {
    if (v.STORAGE_DRIVER === 'local') fail('STORAGE_DRIVER', 'must be s3 in production');
    if (!v.ADMIN_WEB_URL.startsWith('https://')) fail('ADMIN_WEB_URL', 'must use https in production');
  }
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names and reasons only: values may be secrets.
  console.error(`Invalid environment configuration:\n${parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  process.exit(1);
}
export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';

const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;
export const durationMs = (v: string): number => Number(v.slice(0, -1)) * UNIT_MS[v.slice(-1) as keyof typeof UNIT_MS];

import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw: string | undefined): string[] => {
  if (!raw) return [];
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
};

const isVercel = Boolean(process.env.VERCEL);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST),
  isVercel,
  port: Number(process.env.PORT || 3000),
  appUrl:
    process.env.APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000'),
  databasePath:
    process.env.DATABASE_PATH ||
    (isVercel ? '/tmp/koonage.db' : path.resolve(process.cwd(), 'data', 'koonage.db')),
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  sessionTtlHours: Math.max(1, Number(process.env.SESSION_TTL_HOURS || 24)),
  seedDemoData: process.env.SEED_DEMO_DATA !== 'false',
  demoAdminEmail: (process.env.DEMO_ADMIN_EMAIL || 'admin@koonage.com').toLowerCase(),
  demoAdminPassword: process.env.DEMO_ADMIN_PASSWORD || 'KoonageAdmin2026!',
  demoCustomerEmail: (
    process.env.DEMO_CUSTOMER_EMAIL || 'marcus.cole@acmelogistics.com'
  ).toLowerCase(),
  demoCustomerPassword: process.env.DEMO_CUSTOMER_PASSWORD || 'Customer2026!',
};

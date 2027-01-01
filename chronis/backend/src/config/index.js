const env = process.env;
const secret = env.JWT_SECRET;
if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be set (32+ characters)');
export const config = {
  port: Number(env.PORT || 3000),
  databaseUrl: env.DATABASE_URL,
  jwtSecret: secret,
  origin: env.CORS_ORIGIN || 'http://localhost:5173',
  tz: env.APP_TZ || 'Asia/Kolkata',
  exportDir: env.EXPORT_DIR || './exports',
  exportAuto: env.EXPORT_AUTO !== 'false',
  secureCookie: env.COOKIE_SECURE === 'true',
};

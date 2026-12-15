import { z } from 'zod';

const ServerEnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  NEXT_PUBLIC_USE_MOCK_DATA: z.string().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  DATABASE_URL: z.string().optional(),
  DATABASE_URL_UNPOOLED: z.string().optional(),
  SQL_HOST: z.string().optional(),
  SQL_PORT: z.coerce.number().int().positive().optional(),
  SQL_USER: z.string().optional(),
  SQL_PASSWORD: z.string().optional(),
  SQL_DB_NAME: z.string().optional(),
  PGSSLMODE: z.string().optional(),
  SESSION_SIGNING_SECRET: z.string().optional(),
  ADMIN_EMAILS: z.string().optional(),
  ALLOW_PILOT_LOGIN: z.string().optional(),
  ALLOW_DEV_OTP_PREVIEW: z.string().optional(),
  CORS_ALLOWED_ORIGINS: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  NEON_AI_GATEWAY_BASE_URL: z.string().optional(),
  NEON_AI_GATEWAY_TOKEN: z.string().optional(),
  NEON_AI_GATEWAY_MODEL: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_ENDPOINT_URL_S3: z.string().optional(),
  AWS_REGION: z.string().optional(),
  NEON_STORAGE_BUCKET: z.string().optional(),
  NEON_REALTIME_URL: z.string().optional(),
  NEON_REALTIME_SECRET: z.string().optional(),
  NEXT_PUBLIC_NEON_REALTIME_URL: z.string().optional(),
  NEON_BRANCH_ID: z.string().optional(),
  NEON_FUNCTION_HOST_SUFFIX: z.string().optional(),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_SECURE: z.string().optional(),
  SMTP_STARTTLS: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  STORAGE_LOCAL_DIR: z.string().optional(),
  DISABLE_LOCAL_STORAGE: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  FIREBASE_ADMIN_PROJECT_ID: z.string().optional(),
  FIREBASE_ADMIN_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_ADMIN_PRIVATE_KEY: z.string().optional(),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = ServerEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    // Non-fatal fallback for malformed optional URL/port in dev; log details
    cachedEnv = {
      NODE_ENV:
        process.env.NODE_ENV === 'production'
          ? 'production'
          : process.env.NODE_ENV === 'test'
            ? 'test'
            : 'development',
      NEXT_PUBLIC_USE_MOCK_DATA: process.env.NEXT_PUBLIC_USE_MOCK_DATA,
      DATABASE_URL: process.env.DATABASE_URL,
      DATABASE_URL_UNPOOLED: process.env.DATABASE_URL_UNPOOLED,
      SQL_HOST: process.env.SQL_HOST,
      SQL_USER: process.env.SQL_USER,
      SQL_PASSWORD: process.env.SQL_PASSWORD,
      SQL_DB_NAME: process.env.SQL_DB_NAME,
      PGSSLMODE: process.env.PGSSLMODE,
      SESSION_SIGNING_SECRET: process.env.SESSION_SIGNING_SECRET,
      ADMIN_EMAILS: process.env.ADMIN_EMAILS,
      ALLOW_PILOT_LOGIN: process.env.ALLOW_PILOT_LOGIN,
      ALLOW_DEV_OTP_PREVIEW: process.env.ALLOW_DEV_OTP_PREVIEW,
      CORS_ALLOWED_ORIGINS: process.env.CORS_ALLOWED_ORIGINS,
      LOG_LEVEL:
        process.env.LOG_LEVEL === 'debug' ||
        process.env.LOG_LEVEL === 'info' ||
        process.env.LOG_LEVEL === 'warn' ||
        process.env.LOG_LEVEL === 'error'
          ? process.env.LOG_LEVEL
          : undefined,
      GEMINI_API_KEY: process.env.GEMINI_API_KEY,
      GEMINI_MODEL: process.env.GEMINI_MODEL,
      NEON_AI_GATEWAY_BASE_URL: process.env.NEON_AI_GATEWAY_BASE_URL,
      NEON_AI_GATEWAY_TOKEN: process.env.NEON_AI_GATEWAY_TOKEN,
      NEON_AI_GATEWAY_MODEL: process.env.NEON_AI_GATEWAY_MODEL,
      AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID,
      AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY,
      AWS_ENDPOINT_URL_S3: process.env.AWS_ENDPOINT_URL_S3,
      AWS_REGION: process.env.AWS_REGION,
      NEON_STORAGE_BUCKET: process.env.NEON_STORAGE_BUCKET,
      NEON_REALTIME_URL: process.env.NEON_REALTIME_URL,
      NEON_REALTIME_SECRET: process.env.NEON_REALTIME_SECRET,
      NEXT_PUBLIC_NEON_REALTIME_URL: process.env.NEXT_PUBLIC_NEON_REALTIME_URL,
      NEON_BRANCH_ID: process.env.NEON_BRANCH_ID,
      NEON_FUNCTION_HOST_SUFFIX: process.env.NEON_FUNCTION_HOST_SUFFIX,
      GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      MAIL_FROM: process.env.MAIL_FROM,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
      STORAGE_LOCAL_DIR: process.env.STORAGE_LOCAL_DIR,
      DISABLE_LOCAL_STORAGE: process.env.DISABLE_LOCAL_STORAGE,
      CRON_SECRET: process.env.CRON_SECRET,
      FIREBASE_ADMIN_PROJECT_ID: process.env.FIREBASE_ADMIN_PROJECT_ID,
      FIREBASE_ADMIN_CLIENT_EMAIL: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
      FIREBASE_ADMIN_PRIVATE_KEY: process.env.FIREBASE_ADMIN_PRIVATE_KEY,
    };
    return cachedEnv;
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function isMockModeServer(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK_DATA !== 'false';
}

export function isPilotLoginAllowed(): boolean {
  if (process.env.ALLOW_PILOT_LOGIN === 'true') return true;
  if (process.env.ALLOW_PILOT_LOGIN === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

export function getAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS || 'admin@cssda.gouv.qc.ca';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function getPublicAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function isDatabaseConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL ||
      (process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_DB_NAME)
  );
}

export interface ProductionEnvValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Audits critical server configuration in production without throwing or leaking secrets.
 */
export function validateProductionEnv(
  env: NodeJS.ProcessEnv = process.env
): ProductionEnvValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const isProd = env.NODE_ENV === 'production';

  const mockDisabled = env.NEXT_PUBLIC_USE_MOCK_DATA === 'false';
  const dbConfigured = Boolean(
    env.DATABASE_URL?.trim() ||
      (env.SQL_HOST?.trim() && env.SQL_USER?.trim() && env.SQL_DB_NAME?.trim())
  );

  if (isProd && mockDisabled && !dbConfigured) {
    errors.push('database_unconfigured_in_production');
  }

  const signingSecret = env.SESSION_SIGNING_SECRET?.trim() ?? '';
  if (isProd && signingSecret.length < 32) {
    errors.push('session_signing_secret_too_short_or_missing');
  }

  if (isProd && env.ALLOW_PILOT_LOGIN === 'true') {
    errors.push('pilot_login_enabled_in_production');
  }

  if (isProd && env.ALLOW_DEV_OTP_PREVIEW === 'true') {
    warnings.push('dev_otp_preview_enabled_in_production');
  }

  if (isProd && !env.RESEND_API_KEY?.trim() && !env.SMTP_HOST?.trim()) {
    warnings.push('no_email_provider_configured');
  }

  const cors = env.CORS_ALLOWED_ORIGINS?.trim();
  if (isProd && cors === '*') {
    warnings.push('cors_wildcard_in_production');
  }

  if (isProd && !env.CRON_SECRET?.trim()) {
    warnings.push('cron_secret_unset');
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Sliding-window rate limiter — in-memory for local/dev, Redis-ready for prod.
 *
 * Usage:
 *   const result = await rateLimiter.check(req, 'otp', { max: 5, windowMs: 60_000 });
 *   if (!result.ok) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
 */

export interface RateLimitConfig {
  /** Maximum requests allowed in the window */
  max: number;
  /** Window size in milliseconds */
  windowMs: number;
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  resetAt: number; // Unix timestamp ms
}

interface Window {
  count: number;
  resetAt: number;
}

// In-memory store: `${bucket}:${key}` → sliding window state
const store = new Map<string, Window>();

// Cleanup stale entries every 5 minutes to avoid memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, win] of store.entries()) {
    if (win.resetAt < now) store.delete(key);
  }
}, 5 * 60_000).unref?.();

/**
 * Extracts the client IP from Next.js request headers.
 * Falls back to 'unknown' in edge environments where it may not be available.
 */
export function getClientIp(req: Request): string {
  const headers = req.headers;
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    headers.get('x-real-ip') ??
    'unknown'
  );
}

/**
 * Check the rate limit for a given bucket + key combination.
 * @param key     Unique identifier (IP, userId, email, etc.)
 * @param bucket  Logical bucket name (e.g. 'otp', 'login', 'report')
 * @param config  { max, windowMs }
 */
export function checkRateLimit(
  key: string,
  bucket: string,
  config: RateLimitConfig
): RateLimitResult {
  if (process.env.DISABLE_RATE_LIMIT === 'true') {
    return {
      ok: true,
      remaining: config.max,
      resetAt: Date.now() + config.windowMs,
    };
  }

  const storeKey = `${bucket}:${key}`;
  const now = Date.now();

  let win = store.get(storeKey);

  if (!win || win.resetAt <= now) {
    // Start new window
    win = { count: 1, resetAt: now + config.windowMs };
    store.set(storeKey, win);
    return { ok: true, remaining: config.max - 1, resetAt: win.resetAt };
  }

  win.count += 1;
  const remaining = Math.max(0, config.max - win.count);
  return { ok: win.count <= config.max, remaining, resetAt: win.resetAt };
}

export function getRateLimitHeaders(
  result: RateLimitResult
): Record<string, string> {
  const retryAfterSec = Math.max(
    1,
    Math.ceil((result.resetAt - Date.now()) / 1000)
  );
  return {
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
    ...(result.ok ? {} : { 'Retry-After': String(retryAfterSec) }),
  };
}

export function rateLimitExceededResponse(result: RateLimitResult): Response {
  return Response.json(
    { error: 'Too many requests. Please try again later.' },
    { status: 429, headers: getRateLimitHeaders(result) }
  );
}

export function resetRateLimitStoreForTests(): void {
  store.clear();
}

// Pre-configured rate limiters for common use-cases
export const rateLimits = {
  /** OTP send: max 5 per 10 minutes per email in prod (30 in dev for testing) */
  otp: (key: string) =>
    checkRateLimit(key, 'otp', {
      max: process.env.NODE_ENV === 'production' ? 5 : 30,
      windowMs: 10 * 60_000,
    }),

  /** Login attempts: max 10 per minute per IP */
  login: (key: string) => checkRateLimit(key, 'login', { max: 10, windowMs: 60_000 }),

  /** Report creation: max 3 per hour per user */
  report: (key: string) => checkRateLimit(key, 'report', { max: 3, windowMs: 60 * 60_000 }),

  /** Generic API: max 120 per minute per IP */
  api: (key: string) => checkRateLimit(key, 'api', { max: 120, windowMs: 60_000 }),

  /** Offer creation: max 10 per hour per user */
  offerCreate: (key: string) => checkRateLimit(key, 'offer_create', { max: 10, windowMs: 60 * 60_000 }),
} as const;

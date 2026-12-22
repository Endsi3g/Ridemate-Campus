/**
 * Bounded in-memory sliding-window rate limiter.
 * Edge & Node.js runtime compatible (zero Node-only imports so middleware.ts can use it).
 * Caps map size to prevent memory-exhaustion DoS under high-cardinality IP floods.
 */

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
  lastSeen: number;
}

const MAX_TRACKED_KEYS = 5_000;

export class SlidingWindowRateLimiter {
  private readonly store = new Map<string, BucketEntry>();
  private readonly maxKeys: number;

  constructor(maxKeys = MAX_TRACKED_KEYS) {
    this.maxKeys = maxKeys;
  }

  check(
    key: string,
    config: RateLimitConfig,
    now = Date.now()
  ): RateLimitResult {
    const windowStart = now - config.windowMs;
    const existing = this.store.get(key);
    const active = existing
      ? existing.timestamps.filter((ts) => ts > windowStart)
      : [];

    if (active.length >= config.maxRequests) {
      const oldest = active[0] ?? now;
      const resetAt = oldest + config.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
      this.store.set(key, { timestamps: active, lastSeen: now });
      return {
        allowed: false,
        limit: config.maxRequests,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
      };
    }

    active.push(now);
    this.store.set(key, { timestamps: active, lastSeen: now });

    if (this.store.size > this.maxKeys) {
      this.evictStale(now, config.windowMs);
    }

    const oldest = active[0] ?? now;
    const resetAt = oldest + config.windowMs;
    return {
      allowed: true,
      limit: config.maxRequests,
      remaining: Math.max(0, config.maxRequests - active.length),
      resetAt,
      retryAfterSeconds: 0,
    };
  }

  private evictStale(now: number, windowMs: number): void {
    const cutoff = now - windowMs;
    for (const [k, entry] of this.store.entries()) {
      if (entry.lastSeen < cutoff) {
        this.store.delete(k);
      }
    }
    // If still above cap under an active flood, drop oldest inserted entries
    while (this.store.size > this.maxKeys) {
      const firstKey = this.store.keys().next().value;
      if (firstKey === undefined) break;
      this.store.delete(firstKey);
    }
  }

  size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}

export const RATE_LIMIT_TIERS: Record<string, RateLimitConfig> = {
  auth: { windowMs: 60_000, maxRequests: 15 },
  grounding: { windowMs: 60_000, maxRequests: 20 },
  routing: { windowMs: 60_000, maxRequests: 30 },
  mutation: { windowMs: 60_000, maxRequests: 60 },
  // Higher read ceiling so multiple CSSDA students sharing a single school NAT IP never hit false 429s
  default: { windowMs: 60_000, maxRequests: 600 },
};

export function resolveRateLimitTier(
  pathname: string,
  method: string
): { tier: string; config: RateLimitConfig } {
  if (
    pathname.startsWith('/api/auth/login') ||
    pathname.startsWith('/api/auth/school-verify') ||
    pathname.startsWith('/api/auth/reset-password') ||
    (pathname.startsWith('/api/nurturing') && method === 'POST')
  ) {
    return { tier: 'auth', config: RATE_LIMIT_TIERS.auth };
  }
  if (pathname.startsWith('/api/grounding/')) {
    return { tier: 'grounding', config: RATE_LIMIT_TIERS.grounding };
  }
  if (
    pathname.startsWith('/api/routes/plan') ||
    pathname.startsWith('/api/schools/verify')
  ) {
    return { tier: 'routing', config: RATE_LIMIT_TIERS.routing };
  }
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    return { tier: 'mutation', config: RATE_LIMIT_TIERS.mutation };
  }
  return { tier: 'default', config: RATE_LIMIT_TIERS.default };
}

const globalForRateLimit = globalThis as unknown as {
  __ridemateRateLimiter?: SlidingWindowRateLimiter;
};

export function getGlobalRateLimiter(): SlidingWindowRateLimiter {
  if (!globalForRateLimit.__ridemateRateLimiter) {
    globalForRateLimit.__ridemateRateLimiter = new SlidingWindowRateLimiter();
  }
  return globalForRateLimit.__ridemateRateLimiter;
}

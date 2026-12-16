import { NextRequest, NextResponse } from 'next/server';
import {
  getGlobalRateLimiter,
  resolveRateLimitTier,
} from './src/lib/rate-limit';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function buildContentSecurityPolicy(isDev: boolean): string {
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(' ');

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.supabase.co https://*.amazonaws.com https://*.r2.cloudflarestorage.com https://*.basemaps.cartocdn.com https://tile.openstreetmap.org",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "connect-src 'self' wss://*.neon.tech https://*.neon.tech wss://*.supabase.co https://*.supabase.co https://*.basemaps.cartocdn.com https://basemaps.cartocdn.com https://tiles.basemaps.cartocdn.com https://router.project-osrm.org https://nominatim.openstreetmap.org",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

const ALLOWED_METHODS = 'GET,POST,PATCH,PUT,DELETE,OPTIONS';
const ALLOWED_HEADERS =
  'Content-Type, Authorization, X-Request-ID, X-Requested-With';
const EXPOSED_HEADERS =
  'X-Request-ID, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After, Content-Disposition';

export function resolveCorsOrigin(requestOrigin: string | null): string | null {
  const rawConfigured = process.env.CORS_ALLOWED_ORIGINS?.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  let defaultFallback = '*';
  if (!rawConfigured && process.env.NODE_ENV === 'production' && appUrl) {
    try {
      defaultFallback = new URL(appUrl).origin;
    } catch {
      defaultFallback = '*';
    }
  }
  const configured = rawConfigured || defaultFallback;
  if (!configured || configured === '*') {
    return '*';
  }
  const allowList = configured
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (requestOrigin && allowList.includes(requestOrigin)) {
    return requestOrigin;
  }
  return allowList[0] ?? null;
}

export function applyCorsHeaders(
  headers: Headers,
  origin: string | null
): Headers {
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    if (origin !== '*') {
      headers.set('Vary', 'Origin');
      headers.set('Access-Control-Allow-Credentials', 'true');
    }
  }
  headers.set('Access-Control-Allow-Methods', ALLOWED_METHODS);
  headers.set('Access-Control-Allow-Headers', ALLOWED_HEADERS);
  headers.set('Access-Control-Expose-Headers', EXPOSED_HEADERS);
  headers.set('Access-Control-Max-Age', '86400');
  return headers;
}

export function middleware(req: NextRequest) {
  const requestId =
    req.headers.get('x-request-id')?.trim() || crypto.randomUUID();
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith('/api/');
  const allowedOrigin = isApi
    ? resolveCorsOrigin(req.headers.get('origin'))
    : null;

  if (isApi && req.method === 'OPTIONS') {
    const res = new NextResponse(null, { status: 204 });
    applyCorsHeaders(res.headers, allowedOrigin);
    res.headers.set('x-request-id', requestId);
    res.headers.set('X-Request-ID', requestId);
    return res;
  }

  // CSRF defense-in-depth for cookie-authenticated state-changing API calls
  if (
    isApi &&
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    !req.headers.get('authorization') &&
    req.cookies.has('rm_session')
  ) {
    const originHeader = req.headers.get('origin')?.trim();
    const secFetchSite = req.headers.get('sec-fetch-site')?.trim();
    const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s !== '*');
    const isExplicitOriginAllowed =
      originHeader === req.nextUrl.origin ||
      (originHeader ? allowedOrigins.includes(originHeader) : false);
    if (
      (originHeader && !isExplicitOriginAllowed) ||
      (secFetchSite === 'cross-site' && !isExplicitOriginAllowed)
    ) {
      return NextResponse.json(
        {
          error: 'csrf_origin_mismatch',
          message: 'Cross-site state-changing request rejected.',
        },
        {
          status: 403,
          headers: {
            'x-request-id': requestId,
            'X-Request-ID': requestId,
            'Cache-Control': 'no-store',
          },
        }
      );
    }
  }

  // Rate limit API endpoints (skip lightweight healthcheck probe)
  if (isApi && pathname !== '/api/health') {
    const ip = getClientIp(req);
    const { tier, config } = resolveRateLimitTier(pathname, req.method);
    const limiter = getGlobalRateLimiter();
    const verdict = limiter.check(`${tier}:${ip}`, config);

    if (!verdict.allowed) {
      const res = NextResponse.json(
        {
          error: 'rate_limit_exceeded',
          message: 'Too many requests. Please retry shortly.',
          retryAfterSeconds: verdict.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            'x-request-id': requestId,
            'X-Request-ID': requestId,
            'Retry-After': String(verdict.retryAfterSeconds),
            'X-RateLimit-Limit': String(verdict.limit),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(Math.ceil(verdict.resetAt / 1000)),
            'Cache-Control': 'no-store',
          },
        }
      );
      applyCorsHeaders(res.headers, allowedOrigin);
      return res;
    }

    const requestHeaders = new Headers(req.headers);
    requestHeaders.set('x-request-id', requestId);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    applyCorsHeaders(res.headers, allowedOrigin);
    res.headers.set('x-request-id', requestId);
    res.headers.set('X-Request-ID', requestId);
    res.headers.set('X-RateLimit-Limit', String(verdict.limit));
    res.headers.set('X-RateLimit-Remaining', String(verdict.remaining));
    res.headers.set('X-RateLimit-Reset', String(Math.ceil(verdict.resetAt / 1000)));
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Content-Type-Options', 'nosniff');
    return res;
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-request-id', requestId);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('x-request-id', requestId);

  if (isApi) {
    applyCorsHeaders(res.headers, allowedOrigin);
    res.headers.set('X-Request-ID', requestId);
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Content-Type-Options', 'nosniff');
  } else {
    res.headers.set(
      'Content-Security-Policy',
      buildContentSecurityPolicy(process.env.NODE_ENV !== 'production')
    );
    res.headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
  }

  return res;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2|mjs)$).*)',
  ],
};

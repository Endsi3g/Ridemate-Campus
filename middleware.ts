import { NextRequest, NextResponse } from 'next/server';
import {
  getClientIp,
  getRateLimitHeaders,
  rateLimits,
} from './src/lib/rate-limiter.ts';

const ALLOWED_METHODS = 'GET, POST, PATCH, DELETE, OPTIONS';
const ALLOWED_HEADERS =
  'Content-Type, Authorization, X-Requested-With, X-Request-ID';
const EXPOSED_HEADERS =
  'X-Request-ID, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After';

export function resolveCorsOrigin(requestOrigin: string | null): string | null {
  const configured = (process.env.CORS_ALLOWED_ORIGINS ?? '*').trim();
  if (!configured) return null;
  if (configured === '*') return '*';

  const allowedList = configured
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (requestOrigin && allowedList.includes(requestOrigin)) {
    return requestOrigin;
  }
  return null;
}

export function applyCorsHeaders(
  headers: Headers,
  origin: string | null
): Headers {
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    if (origin !== '*') {
      headers.set('Vary', 'Origin');
    }
  }
  headers.set('Access-Control-Allow-Methods', ALLOWED_METHODS);
  headers.set('Access-Control-Allow-Headers', ALLOWED_HEADERS);
  headers.set('Access-Control-Expose-Headers', EXPOSED_HEADERS);
  headers.set('Access-Control-Max-Age', '86400');
  return headers;
}

export function middleware(req: NextRequest) {
  const requestOrigin = req.headers.get('origin');
  const allowedOrigin = resolveCorsOrigin(requestOrigin);
  const requestId = req.headers.get('x-request-id') || crypto.randomUUID();

  if (req.method === 'OPTIONS') {
    const res = new NextResponse(null, { status: 204 });
    applyCorsHeaders(res.headers, allowedOrigin);
    res.headers.set('X-Request-ID', requestId);
    return res;
  }

  const clientIp = getClientIp(req);
  const rl = rateLimits.api(clientIp);
  const rlHeaders = getRateLimitHeaders(rl);

  if (!rl.ok) {
    const res = NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      { status: 429 }
    );
    applyCorsHeaders(res.headers, allowedOrigin);
    res.headers.set('X-Request-ID', requestId);
    for (const [k, v] of Object.entries(rlHeaders)) {
      res.headers.set(k, v);
    }
    return res;
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-request-id', requestId);

  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });
  applyCorsHeaders(res.headers, allowedOrigin);
  res.headers.set('X-Request-ID', requestId);
  for (const [k, v] of Object.entries(rlHeaders)) {
    res.headers.set(k, v);
  }
  return res;
}

export const config = {
  matcher: ['/api/:path*'],
};

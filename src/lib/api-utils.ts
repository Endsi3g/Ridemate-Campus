import { NextRequest, NextResponse } from 'next/server';
import type { z } from 'zod';

export function getRequestId(req: NextRequest): string {
  return req.headers.get('x-request-id')?.trim() || crypto.randomUUID();
}

export function apiError(
  code: string,
  status: number,
  options?: {
    message?: string;
    errors?: Record<string, string>;
    requestId?: string;
  }
): NextResponse {
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
  };
  if (options?.requestId) {
    headers['x-request-id'] = options.requestId;
  }
  return NextResponse.json(
    {
      error: code,
      ...(options?.message ? { message: options.message } : {}),
      ...(options?.errors ? { errors: options.errors } : {}),
    },
    { status, headers }
  );
}

export async function parseJsonBody<T extends z.ZodType>(
  req: NextRequest,
  schema: T
): Promise<
  | { ok: true; data: z.infer<T> }
  | { ok: false; response: NextResponse }
> {
  const requestId = getRequestId(req);
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      ok: false,
      response: apiError('invalid_json', 400, {
        message: 'Request body must be valid JSON.',
        requestId,
      }),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.') || 'body';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      response: apiError('validation_failed', 400, {
        message: 'Input validation failed.',
        errors: fieldErrors,
        requestId,
      }),
    };
  }

  return { ok: true, data: parsed.data };
}

/**
 * Escapes PostgreSQL LIKE / ILIKE wildcards (`%`, `_`, `\`) so user-supplied
 * text cannot match arbitrary rows via wildcard injection.
 */
export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export function parsePositiveIntId(raw: string): number | null {
  const num = Number(raw);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

export function sanitizePromptInput(input: string, maxLen = 140): string {
  return input
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>`{}[\]]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Detects PostgreSQL unique constraint violations (SQLSTATE 23505), including wrapped Drizzle causes.
 */
export function isUniqueViolationError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth++) {
    const code = (current as { code?: unknown }).code;
    if (code === '23505') return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Synchronizes the boolean `nonSmoking` flag with the sanitized `ridePreferences` CSV tokens.
 */
export function syncNonSmokingPreferences(
  sanitizedPrefs: string,
  explicitNonSmoking?: boolean
): { ridePreferences: string; nonSmoking: boolean } {
  const tokens = sanitizedPrefs ? sanitizedPrefs.split(',').filter(Boolean) : [];
  const hasNonFumeur = tokens.includes('non_fumeur');
  if (explicitNonSmoking === true && !hasNonFumeur) {
    tokens.unshift('non_fumeur');
  } else if (explicitNonSmoking === false && hasNonFumeur) {
    return {
      ridePreferences: tokens.filter((t) => t !== 'non_fumeur').join(','),
      nonSmoking: false,
    };
  }
  return {
    ridePreferences: tokens.join(','),
    nonSmoking: explicitNonSmoking ?? hasNonFumeur,
  };
}

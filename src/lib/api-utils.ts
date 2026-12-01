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

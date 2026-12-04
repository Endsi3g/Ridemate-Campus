/**
 * Structured JSON logger with automatic PII / credential redaction.
 * Safe for server-side API routes, DB pool hooks, and background workers.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function resolveMinLevel(): LogLevel {
  const configured = process.env.LOG_LEVEL?.toLowerCase();
  if (
    configured === 'debug' ||
    configured === 'info' ||
    configured === 'warn' ||
    configured === 'error'
  ) {
    return configured;
  }
  return process.env.NODE_ENV === 'test' ? 'warn' : 'info';
}

function shouldEmit(level: LogLevel): boolean {
  return LEVEL_WEIGHT[level] >= LEVEL_WEIGHT[resolveMinLevel()];
}

const REDACTED_KEYS = new Set([
  'email',
  'schoolemail',
  'password',
  'token',
  'authorization',
  'cookie',
  'secret',
  'verificationcode',
  'previewcode',
  'code',
  'apikey',
  'privatekey',
]);

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[depth_limit]';
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(process.env.NODE_ENV !== 'production' && value.stack
        ? { stack: value.stack.split('\n').slice(0, 5).join('\n') }
        : {}),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function emit(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>
): void {
  if (!shouldEmit(level)) return;
  const payload = {
    ts: new Date().toISOString(),
    level,
    service: 'ridemate-campus',
    msg: message,
    ...(meta ? (sanitizeValue(meta) as Record<string, unknown>) : {}),
  };

  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (message: string, meta?: Record<string, unknown>) => {
    if (process.env.NODE_ENV !== 'production') emit('debug', message, meta);
  },
  info: (message: string, meta?: Record<string, unknown>) =>
    emit('info', message, meta),
  warn: (message: string, meta?: Record<string, unknown>) =>
    emit('warn', message, meta),
  error: (message: string, meta?: Record<string, unknown>) =>
    emit('error', message, meta),
};

export function redactForTest(input: Record<string, unknown>): Record<string, unknown> {
  return sanitizeValue(input) as Record<string, unknown>;
}

/**
 * Lightweight structured JSON logger for backend API routes and services.
 * Outputs single-line JSON in production/dev and suppresses noisy info logs during tests
 * unless LOG_LEVEL=debug or LOG_LEVEL=info is explicitly set.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function getConfiguredLevel(): LogLevel {
  const envLevel = (process.env.LOG_LEVEL ?? '').toLowerCase();
  if (
    envLevel === 'debug' ||
    envLevel === 'info' ||
    envLevel === 'warn' ||
    envLevel === 'error'
  ) {
    return envLevel;
  }
  return process.env.NODE_ENV === 'test' ? 'warn' : 'info';
}

export interface LogContext {
  requestId?: string;
  route?: string;
  userId?: number;
  [key: string]: unknown;
}

function writeLog(
  level: LogLevel,
  message: string,
  context?: LogContext
): void {
  const minLevel = getConfiguredLevel();
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[minLevel]) {
    return;
  }

  const entry: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...context,
  };

  if (entry.error instanceof Error) {
    entry.error = {
      name: entry.error.name,
      message: entry.error.message,
    };
  }

  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (message: string, context?: LogContext) =>
    writeLog('debug', message, context),
  info: (message: string, context?: LogContext) =>
    writeLog('info', message, context),
  warn: (message: string, context?: LogContext) =>
    writeLog('warn', message, context),
  error: (message: string, context?: LogContext) =>
    writeLog('error', message, context),
};

export function getRequestId(req?: Request | null): string | undefined {
  return req?.headers.get('x-request-id') ?? undefined;
}

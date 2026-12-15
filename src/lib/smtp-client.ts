import net from 'node:net';
import tls from 'node:tls';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  starttls: boolean;
  user?: string;
  pass?: string;
  timeoutMs?: number;
}

export interface SmtpMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Strips CR/LF characters from email header values to prevent SMTP header injection.
 */
export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Extracts a bare addr-spec from either "Display Name <user@domain>" or "user@domain".
 */
export function extractEnvelopeAddress(address: string): string {
  const cleaned = sanitizeHeaderValue(address);
  const match = /<([^<>\s]+@[^<>\s]+)>/.exec(cleaned);
  if (match) return match[1];
  return cleaned;
}

/**
 * Encodes an RFC 5322 email payload with CRLF line endings and dot-stuffing.
 */
export function buildRfc5322Message(message: SmtpMessage): string {
  const from = sanitizeHeaderValue(message.from);
  const to = sanitizeHeaderValue(message.to);
  const subject = sanitizeHeaderValue(message.subject);
  const dateHeader = new Date().toUTCString();
  const messageId = `<${Date.now()}.${Math.random().toString(36).slice(2, 10)}@ridemate.campus>`;

  const headers: string[] = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
    `Date: ${dateHeader}`,
    `Message-ID: ${messageId}`,
    'MIME-Version: 1.0',
  ];

  let body: string;
  if (message.html) {
    const boundary = `rm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    body = [
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(message.text, 'utf8').toString('base64'),
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(message.html, 'utf8').toString('base64'),
      `--${boundary}--`,
    ].join('\r\n');
  } else {
    headers.push('Content-Type: text/plain; charset=UTF-8');
    headers.push('Content-Transfer-Encoding: base64');
    body = Buffer.from(message.text, 'utf8').toString('base64');
  }

  const raw = `${headers.join('\r\n')}\r\n\r\n${body}`;
  // RFC 5321 Section 4.5.2 dot-stuffing
  return raw
    .split('\r\n')
    .map((line) => (line.startsWith('.') ? `.${line}` : line))
    .join('\r\n');
}

interface SmtpResponse {
  code: number;
  lines: string[];
}

class SmtpLineReader {
  private buffer = '';
  private socket: net.Socket | tls.TLSSocket;
  private socketError: Error | null = null;
  private socketClosed = false;
  private onDataAvailable: (() => void) | null = null;
  private onClosedOrError: ((err: Error) => void) | null = null;

  private readonly persistDataHandler = (chunk: Buffer | string) => {
    this.buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    this.onDataAvailable?.();
  };

  private readonly persistErrorHandler = (err: Error) => {
    this.socketError = err;
    this.onClosedOrError?.(err);
  };

  private readonly persistCloseHandler = () => {
    this.socketClosed = true;
    this.onClosedOrError?.(new Error('SMTP connection closed unexpectedly'));
  };

  constructor(socket: net.Socket | tls.TLSSocket) {
    this.socket = socket;
    this.bindSocket(socket);
  }

  private bindSocket(socket: net.Socket | tls.TLSSocket): void {
    socket.on('data', this.persistDataHandler);
    socket.on('error', this.persistErrorHandler);
    socket.on('close', this.persistCloseHandler);
  }

  private unbindSocket(socket: net.Socket | tls.TLSSocket): void {
    socket.off('data', this.persistDataHandler);
    socket.off('error', this.persistErrorHandler);
    socket.off('close', this.persistCloseHandler);
  }

  setSocket(socket: net.Socket | tls.TLSSocket): void {
    this.unbindSocket(this.socket);
    this.socket = socket;
    this.buffer = '';
    this.socketError = null;
    this.socketClosed = false;
    this.bindSocket(socket);
  }

  readResponse(timeoutMs: number): Promise<SmtpResponse> {
    if (this.socketError) {
      return Promise.reject(this.socketError);
    }
    return new Promise((resolve, reject) => {
      const lines: string[] = [];
      let settled = false;

      const cleanup = () => {
        clearTimeout(timer);
        this.onDataAvailable = null;
        this.onClosedOrError = null;
      };

      const finish = (err: Error | null, res?: SmtpResponse) => {
        if (settled) return;
        settled = true;
        cleanup();
        if (err) reject(err);
        else resolve(res!);
      };

      const processBuffer = (): boolean => {
        let newlineIdx = this.buffer.indexOf('\n');
        while (newlineIdx !== -1) {
          const rawLine = this.buffer.slice(0, newlineIdx).replace(/\r$/, '');
          this.buffer = this.buffer.slice(newlineIdx + 1);
          if (rawLine.length > 0) {
            lines.push(rawLine);
            const match = /^(\d{3})([ -])/.exec(rawLine);
            if (match && match[2] === ' ') {
              finish(null, { code: Number(match[1]), lines });
              return true;
            }
          }
          newlineIdx = this.buffer.indexOf('\n');
        }
        return false;
      };

      const timer = setTimeout(() => {
        finish(new Error(`SMTP response timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      if (processBuffer()) return;

      if (this.socketClosed) {
        finish(new Error('SMTP connection closed unexpectedly'));
        return;
      }

      this.onDataAvailable = () => {
        processBuffer();
      };
      this.onClosedOrError = (err) => {
        finish(err);
      };
    });
  }
}

export interface SmtpTransportHooks {
  connectPlain?: (host: string, port: number) => net.Socket;
  connectTls?: (host: string, port: number) => tls.TLSSocket;
  upgradeStartTls?: (socket: net.Socket, host: string) => Promise<tls.TLSSocket>;
}

const defaultHooks: Required<SmtpTransportHooks> = {
  connectPlain: (host, port) => net.createConnection({ host, port }),
  connectTls: (host, port) => tls.connect({ host, port, servername: host }),
  upgradeStartTls: (socket, host) =>
    new Promise((resolve, reject) => {
      const upgraded = tls.connect({ socket, servername: host }, () => {
        resolve(upgraded);
      });
      upgraded.once('error', reject);
    }),
};

function writeCommand(
  socket: net.Socket | tls.TLSSocket,
  line: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.write(`${line}\r\n`, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

function assertCode(res: SmtpResponse, expected: number[], step: string): void {
  if (!expected.includes(res.code)) {
    throw new Error(
      `SMTP ${step} failed with status ${res.code}: ${res.lines.join(' | ')}`
    );
  }
}

/**
 * Sends a single email over raw SMTP/SMTPS/STARTTLS without external packages.
 */
export async function sendViaSmtp(
  config: SmtpConfig,
  message: SmtpMessage,
  hooks: SmtpTransportHooks = {}
): Promise<void> {
  const timeoutMs = config.timeoutMs ?? 8_000;
  const connectPlain = hooks.connectPlain ?? defaultHooks.connectPlain;
  const connectTls = hooks.connectTls ?? defaultHooks.connectTls;
  const upgradeStartTls = hooks.upgradeStartTls ?? defaultHooks.upgradeStartTls;

  let socket: net.Socket | tls.TLSSocket = config.secure
    ? connectTls(config.host, config.port)
    : connectPlain(config.host, config.port);

  const reader = new SmtpLineReader(socket);

  try {
    const greeting = await reader.readResponse(timeoutMs);
    assertCode(greeting, [220], 'greeting');

    const ehloHost = sanitizeHeaderValue(config.host) || 'localhost';
    await writeCommand(socket, `EHLO ${ehloHost}`);
    let ehlo = await reader.readResponse(timeoutMs);
    assertCode(ehlo, [250], 'EHLO');

    const supportsStartTls = ehlo.lines.some((line) =>
      /\bSTARTTLS\b/i.test(line)
    );
    if (!config.secure && (config.starttls || supportsStartTls)) {
      await writeCommand(socket, 'STARTTLS');
      const startTlsRes = await reader.readResponse(timeoutMs);
      assertCode(startTlsRes, [220], 'STARTTLS');
      socket = await upgradeStartTls(socket as net.Socket, config.host);
      reader.setSocket(socket);
      await writeCommand(socket, `EHLO ${ehloHost}`);
      ehlo = await reader.readResponse(timeoutMs);
      assertCode(ehlo, [250], 'EHLO post-STARTTLS');
    }

    if (config.user && config.pass !== undefined) {
      const authLine = ehlo.lines.find((line) => /\bAUTH\b/i.test(line)) ?? '';
      if (/\bPLAIN\b/i.test(authLine) || !/\bLOGIN\b/i.test(authLine)) {
        const token = Buffer.from(
          `\u0000${config.user}\u0000${config.pass}`,
          'utf8'
        ).toString('base64');
        await writeCommand(socket, `AUTH PLAIN ${token}`);
        const authRes = await reader.readResponse(timeoutMs);
        assertCode(authRes, [235], 'AUTH PLAIN');
      } else {
        await writeCommand(socket, 'AUTH LOGIN');
        assertCode(await reader.readResponse(timeoutMs), [334], 'AUTH LOGIN');
        await writeCommand(
          socket,
          Buffer.from(config.user, 'utf8').toString('base64')
        );
        assertCode(
          await reader.readResponse(timeoutMs),
          [334],
          'AUTH LOGIN user'
        );
        await writeCommand(
          socket,
          Buffer.from(config.pass, 'utf8').toString('base64')
        );
        assertCode(
          await reader.readResponse(timeoutMs),
          [235],
          'AUTH LOGIN pass'
        );
      }
    }

    const fromAddr = extractEnvelopeAddress(message.from);
    const toAddr = extractEnvelopeAddress(message.to);
    await writeCommand(socket, `MAIL FROM:<${fromAddr}>`);
    assertCode(await reader.readResponse(timeoutMs), [250], 'MAIL FROM');

    await writeCommand(socket, `RCPT TO:<${toAddr}>`);
    assertCode(await reader.readResponse(timeoutMs), [250, 251], 'RCPT TO');

    await writeCommand(socket, 'DATA');
    assertCode(await reader.readResponse(timeoutMs), [354], 'DATA');

    const payload = buildRfc5322Message(message);
    await writeCommand(socket, `${payload}\r\n.`);
    assertCode(await reader.readResponse(timeoutMs), [250], 'DATA end');

    await writeCommand(socket, 'QUIT').catch(() => undefined);
    await reader.readResponse(2_000).catch(() => undefined);
  } finally {
    if (!socket.destroyed) {
      socket.destroy();
    }
  }
}

export function resolveSmtpConfigFromEnv(): SmtpConfig | null {
  const host = process.env.SMTP_HOST?.trim();
  if (!host) return null;

  const rawPort = Number(process.env.SMTP_PORT ?? '587');
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 587;
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    secureEnv === 'true' ? true : secureEnv === 'false' ? false : port === 465;
  const starttls = process.env.SMTP_STARTTLS?.trim().toLowerCase() === 'true';
  const user = process.env.SMTP_USER?.trim() || undefined;
  const pass = process.env.SMTP_PASS;

  return {
    host,
    port,
    secure,
    starttls,
    user,
    pass,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import type net from 'node:net';
import type tls from 'node:tls';
import {
  buildRfc5322Message,
  extractEnvelopeAddress,
  sanitizeHeaderValue,
  sendViaSmtp,
} from '@/src/lib/smtp-client';
import {
  isEmailProviderConfigured,
  sendTransactionalEmail,
} from '@/src/lib/mailer';
import {
  buildScopedStorageKey,
  deleteStorageObject,
  getPresignedReadUrl,
  isLocalStorageEnabled,
  isNeonStorageConfigured,
  isStorageKeyOwnedBy,
  isValidStorageKey,
  readLocalStorageObject,
  resolveStorageDriver,
  uploadStorageObject,
} from '@/src/lib/neon-storage';
import { validateProductionEnv } from '@/src/lib/env';
import { validatePhotoDataUrl } from '@/lib/ridemate-rules';
import {
  buildContentSecurityPolicy,
  resolveCorsOrigin,
} from '../../middleware.ts';
import { matchesCronSecret } from '@/src/lib/auth-server';

class MockSmtpSocket extends EventEmitter {
  destroyed = false;
  readonly sentCommands: string[] = [];
  private readonly responder: (line: string) => string[];

  constructor(
    initialGreeting: string[],
    responder: (line: string) => string[]
  ) {
    super();
    this.responder = responder;
    queueMicrotask(() => {
      for (const l of initialGreeting) {
        this.emit('data', Buffer.from(`${l}\r\n`, 'utf8'));
      }
    });
  }

  write(data: string | Uint8Array, cb?: (err?: Error | null) => void): boolean {
    const str = typeof data === 'string' ? data : Buffer.from(data).toString('utf8');
    this.sentCommands.push(str.trimEnd());
    if (cb) cb(null);
    const lines = this.responder(str.trimEnd());
    if (lines.length > 0) {
      queueMicrotask(() => {
        for (const l of lines) {
          this.emit('data', Buffer.from(`${l}\r\n`, 'utf8'));
        }
      });
    }
    return true;
  }

  destroy(): this {
    this.destroyed = true;
    return this;
  }
}

function withEnv<T>(
  overrides: Record<string, string | undefined>,
  fn: () => T | Promise<T>
): Promise<T> | T {
  const backup: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(overrides)) {
    backup[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  const restore = () => {
    for (const [k, v] of Object.entries(backup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  try {
    const out = fn();
    if (out instanceof Promise) {
      return out.finally(restore);
    }
    restore();
    return out;
  } catch (err) {
    restore();
    throw err;
  }
}

test('smtp-client sanitizes headers, builds dot-stuffed RFC5322, and completes STARTTLS + AUTH LOGIN', async () => {
  assert.equal(
    sanitizeHeaderValue('Code OTP\r\nBcc: evil@attacker.com'),
    'Code OTP Bcc: evil@attacker.com'
  );
  assert.equal(
    extractEnvelopeAddress('RideMate CSSDA <no-reply@ridemate.campus>'),
    'no-reply@ridemate.campus'
  );

  const rfc = buildRfc5322Message({
    from: 'RideMate <no-reply@ridemate.campus>',
    to: 'etudiant@ele.cssda.gouv.qc.ca',
    subject: 'Votre code OTP',
    text: 'Bonjour\r\n.Ligne point',
    html: '<p>Code: <b>123456</b></p>',
  });
  assert.match(rfc, /From: RideMate <no-reply@ridemate\.campus>/);
  assert.match(rfc, /Subject: =\?UTF-8\?B\?/);
  assert.match(rfc, /Content-Transfer-Encoding: base64/);
  assert.ok(
    rfc.includes(Buffer.from('Bonjour\r\n.Ligne point', 'utf8').toString('base64'))
  );

  let upgraded = false;
  const sent: string[] = [];

  const plainSocket = new MockSmtpSocket(
    ['220 mail.cssda.test ESMTP ready'],
    (cmd) => {
      sent.push(cmd);
      if (cmd.startsWith('EHLO')) {
        return ['250-mail.cssda.test', '250 STARTTLS'];
      }
      if (cmd === 'STARTTLS') {
        return ['220 Ready to start TLS'];
      }
      return [];
    }
  );

  const tlsSocket = new MockSmtpSocket([], (cmd) => {
    sent.push(`TLS:${cmd}`);
    if (cmd.startsWith('EHLO')) {
      return ['250-mail.cssda.test', '250 AUTH LOGIN'];
    }
    if (cmd === 'AUTH LOGIN') return ['334 VXNlcm5hbWU6'];
    if (cmd === Buffer.from('user@cssda.ca').toString('base64')) {
      return ['334 UGFzc3dvcmQ6'];
    }
    if (cmd === Buffer.from('secret-pass').toString('base64')) {
      return ['235 Authentication successful'];
    }
    if (cmd.startsWith('MAIL FROM:')) return ['250 OK'];
    if (cmd.startsWith('RCPT TO:')) return ['250 OK'];
    if (cmd === 'DATA') return ['354 End data with <CR><LF>.<CR><LF>'];
    if (cmd.endsWith('\r\n.')) return ['250 Queued'];
    if (cmd === 'QUIT') return ['221 Bye'];
    return ['500 Unexpected command'];
  });

  await sendViaSmtp(
    {
      host: 'mail.cssda.test',
      port: 587,
      secure: false,
      starttls: true,
      user: 'user@cssda.ca',
      pass: 'secret-pass',
      timeoutMs: 2_000,
    },
    {
      from: 'RideMate <user@cssda.ca>',
      to: 'student@ele.cssda.ca',
      subject: 'OTP Test',
      text: 'Code 654321',
    },
    {
      connectPlain: () => plainSocket as unknown as net.Socket,
      upgradeStartTls: async () => {
        upgraded = true;
        return tlsSocket as unknown as tls.TLSSocket;
      },
    }
  );

  assert.equal(upgraded, true);
  assert.ok(sent.includes('STARTTLS'));
  assert.ok(sent.includes('TLS:AUTH LOGIN'));
  assert.ok(sent.includes('TLS:MAIL FROM:<user@cssda.ca>'));
  assert.ok(sent.includes('TLS:RCPT TO:<student@ele.cssda.ca>'));
  assert.ok(sent.includes('TLS:QUIT'));
});

test('mailer falls back to native SMTP when RESEND_API_KEY is absent and logs when unconfigured', async () => {
  await withEnv(
    {
      RESEND_API_KEY: undefined,
      SMTP_HOST: 'smtp.planethoster.test',
      SMTP_PORT: '465',
      SMTP_USER: 'mailer@ridemate.ca',
      SMTP_PASS: 'pw',
    },
    async () => {
      assert.equal(isEmailProviderConfigured(), true);
      let capturedHost = '';
      const res = await sendTransactionalEmail(
        {
          to: 'alex@ele.cssda.gouv.qc.ca',
          subject: 'Code OTP',
          text: '123456',
        },
        {
          smtpSender: async (cfg) => {
            capturedHost = cfg.host;
          },
        }
      );
      assert.equal(res.delivered, true);
      assert.equal(res.provider, 'smtp');
      assert.equal(capturedHost, 'smtp.planethoster.test');

      const failed = await sendTransactionalEmail(
        {
          to: 'alex@ele.cssda.gouv.qc.ca',
          subject: 'Code OTP',
          text: '123456',
        },
        {
          smtpSender: async () => {
            throw new Error('ECONNREFUSED');
          },
        }
      );
      assert.equal(failed.delivered, false);
      assert.equal(failed.provider, 'smtp');
    }
  );

  await withEnv(
    {
      RESEND_API_KEY: undefined,
      SMTP_HOST: undefined,
    },
    async () => {
      assert.equal(isEmailProviderConfigured(), false);
      const res = await sendTransactionalEmail({
        to: 'alex@ele.cssda.gouv.qc.ca',
        subject: 'Dev log',
        text: '123456',
      });
      assert.equal(res.delivered, false);
      assert.equal(res.provider, 'dev_log');
    }
  );
});

test('local storage fallback supports upload, ownership, banner keys, read, and delete without S3', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ridemate-uploads-'));
  try {
    await withEnv(
      {
        AWS_ACCESS_KEY_ID: undefined,
        AWS_SECRET_ACCESS_KEY: undefined,
        AWS_ENDPOINT_URL_S3: undefined,
        STORAGE_LOCAL_DIR: tempDir,
        DISABLE_LOCAL_STORAGE: undefined,
      },
      async () => {
        assert.equal(isNeonStorageConfigured(), false);
        assert.equal(isLocalStorageEnabled(), true);
        assert.equal(resolveStorageDriver(), 'local');

        const bannerKey = buildScopedStorageKey('banner', 'student-42', 'image/png');
        assert.match(bannerKey, /^banner\/student-42\/\d+-[a-z0-9]+\.png$/);
        assert.equal(isValidStorageKey(bannerKey), true);
        assert.equal(isStorageKeyOwnedBy(bannerKey, 'student-42'), true);
        assert.equal(isStorageKeyOwnedBy(bannerKey, 'other-user'), false);

        const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
        const uploaded = await uploadStorageObject({
          key: bannerKey,
          body: pngBytes,
          contentType: 'image/png',
        });
        assert.equal(uploaded.driver, 'local');
        assert.equal(uploaded.bucket, 'local');

        const readUrl = await getPresignedReadUrl(bannerKey);
        assert.equal(
          readUrl,
          `/api/storage/uploads?key=${encodeURIComponent(bannerKey)}&raw=1`
        );
        assert.equal(validatePhotoDataUrl(readUrl).valid, true);
        assert.equal(validatePhotoDataUrl('https://evil.example/a.png').valid, false);
        assert.equal(
          validatePhotoDataUrl('/api/storage/uploads?key=../secret.png').valid,
          false
        );

        const loaded = await readLocalStorageObject(bannerKey);
        assert.ok(loaded);
        assert.equal(loaded.contentType, 'image/png');
        assert.deepEqual(loaded.bytes, pngBytes);

        await deleteStorageObject(bannerKey);
        const afterDelete = await readLocalStorageObject(bannerKey);
        assert.equal(afterDelete, null);
      }
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('validateProductionEnv detects critical errors/warnings and middleware defaults production CORS/CSP safely', () => {
  const broken = validateProductionEnv({
    NODE_ENV: 'production',
    NEXT_PUBLIC_USE_MOCK_DATA: 'false',
    ALLOW_PILOT_LOGIN: 'true',
    SESSION_SIGNING_SECRET: 'short',
  } as unknown as NodeJS.ProcessEnv);

  assert.equal(broken.ok, false);
  assert.ok(broken.errors.includes('database_unconfigured_in_production'));
  assert.ok(broken.errors.includes('session_signing_secret_too_short_or_missing'));
  assert.ok(broken.errors.includes('pilot_login_enabled_in_production'));
  assert.ok(broken.warnings.includes('no_email_provider_configured'));

  const healthy = validateProductionEnv({
    NODE_ENV: 'production',
    NEXT_PUBLIC_USE_MOCK_DATA: 'false',
    SQL_HOST: '127.0.0.1',
    SQL_USER: 'n0c_user',
    SQL_DB_NAME: 'n0c_db',
    SESSION_SIGNING_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef',
    ALLOW_PILOT_LOGIN: 'false',
    SMTP_HOST: 'mail.cssda.ca',
    CORS_ALLOWED_ORIGINS: 'https://covoiturage.cssda.ca',
    CRON_SECRET: 'cron_secret_1234567890',
  } as unknown as NodeJS.ProcessEnv);

  assert.equal(healthy.ok, true);
  assert.equal(healthy.errors.length, 0);
  assert.equal(healthy.warnings.length, 0);

  const csp = buildContentSecurityPolicy(false);
  assert.match(csp, /https:\/\/\*\.amazonaws\.com/);
  assert.match(csp, /https:\/\/\*\.r2\.cloudflarestorage\.com/);

  withEnv(
    {
      NODE_ENV: 'production',
      CORS_ALLOWED_ORIGINS: undefined,
      NEXT_PUBLIC_APP_URL: 'https://covoiturage.cssda.ca/trajets',
    },
    () => {
      assert.equal(
        resolveCorsOrigin('https://covoiturage.cssda.ca'),
        'https://covoiturage.cssda.ca'
      );
      assert.equal(
        resolveCorsOrigin('https://evil.example'),
        'https://covoiturage.cssda.ca'
      );
    }
  );

  assert.equal(matchesCronSecret('my-cron-secret', 'my-cron-secret'), true);
  assert.equal(matchesCronSecret('wrong-secret', 'my-cron-secret'), false);
  assert.equal(matchesCronSecret('', ''), false);
});

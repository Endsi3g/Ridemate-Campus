import { logger } from './logger.ts';
import {
  resolveSmtpConfigFromEnv,
  sendViaSmtp,
  type SmtpConfig,
  type SmtpMessage,
} from './smtp-client.ts';

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SendEmailResult {
  delivered: boolean;
  provider: 'resend' | 'smtp' | 'dev_log';
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() || process.env.SMTP_HOST?.trim()
  );
}

/**
 * Transactional email dispatcher for campus verification OTPs and notifications.
 * Priority: Resend HTTP API -> native SMTP fallback (PlanetHoster N0C mail) -> dev log.
 */
export async function sendTransactionalEmail(
  input: SendEmailInput,
  deps?: {
    smtpSender?: (config: SmtpConfig, message: SmtpMessage) => Promise<void>;
  }
): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.MAIL_FROM?.trim() ||
    'RideMate Campus <no-reply@ridemate.campus>';

  if (apiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          text: input.text,
          ...(input.html ? { html: input.html } : {}),
        }),
        signal: AbortSignal.timeout(8_000),
      });

      if (!res.ok) {
        logger.error('Transactional email provider error', {
          status: res.status,
          subject: input.subject,
        });
        return { delivered: false, provider: 'resend' };
      }

      logger.info('Transactional email dispatched', {
        provider: 'resend',
        subject: input.subject,
      });
      return { delivered: true, provider: 'resend' };
    } catch (error) {
      logger.error('Transactional email network failure', {
        error,
        subject: input.subject,
      });
      return { delivered: false, provider: 'resend' };
    }
  }

  const smtpConfig = resolveSmtpConfigFromEnv();
  if (smtpConfig) {
    const smtpSender = deps?.smtpSender ?? sendViaSmtp;
    try {
      await smtpSender(smtpConfig, {
        from,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });
      logger.info('Transactional email dispatched', {
        provider: 'smtp',
        subject: input.subject,
      });
      return { delivered: true, provider: 'smtp' };
    } catch (error) {
      logger.error('Transactional email SMTP failure', {
        error,
        subject: input.subject,
      });
      return { delivered: false, provider: 'smtp' };
    }
  }

  logger.info(
    'Transactional email skipped (neither RESEND_API_KEY nor SMTP_HOST configured)',
    {
      provider: 'dev_log',
      subject: input.subject,
    }
  );
  return { delivered: false, provider: 'dev_log' };
}

import { logger } from './logger.ts';

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SendEmailResult {
  delivered: boolean;
  provider: 'resend' | 'dev_log';
}

/**
 * Transactional email dispatcher for campus verification OTPs and notifications.
 * Uses Resend HTTP API when RESEND_API_KEY is configured; falls back to
 * redacted structured logs in non-production environments.
 */
export async function sendTransactionalEmail(
  input: SendEmailInput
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

  logger.info('Transactional email skipped (no RESEND_API_KEY configured)', {
    provider: 'dev_log',
    subject: input.subject,
  });
  return { delivered: false, provider: 'dev_log' };
}

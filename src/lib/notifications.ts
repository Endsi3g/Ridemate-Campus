import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { getAdminEmails, getPublicAppUrl } from './env.ts';
import { isEmailProviderConfigured, sendTransactionalEmail } from './mailer.ts';
import { logger } from './logger.ts';

/**
 * Dispatches an optional transactional email notification to a CSSDA participant.
 * No-ops with zero DB roundtrips when no email provider is configured, and never throws.
 */
export async function notifyRideParticipantEmail(params: {
  recipientUserId: number;
  subject: string;
  text: string;
}): Promise<boolean> {
  if (!isEmailProviderConfigured()) {
    return false;
  }

  try {
    const [recipient] = await db
      .select({
        email: users.schoolEmail,
        emailVerified: users.emailVerified,
      })
      .from(users)
      .where(
        and(eq(users.id, params.recipientUserId), isNull(users.deletedAt))
      )
      .limit(1);

    if (!recipient?.email || !recipient.emailVerified) {
      return false;
    }

    const result = await sendTransactionalEmail({
      to: recipient.email,
      subject: params.subject,
      text: params.text,
    });
    return result.delivered;
  } catch (error) {
    logger.warn('Optional ride email notification failed', { error });
    return false;
  }
}

/**
 * Notifies all active CSSDA administrators by email when a safety report is submitted.
 * No-ops cleanly if email delivery is not configured, and never throws.
 */
export async function notifyAdminsSafetyReportEmail(params: {
  caseRef: string;
  targetType: string;
  targetId: number;
  reason: string;
  details?: string;
  reporterFirstName: string;
}): Promise<number> {
  if (!isEmailProviderConfigured()) {
    return 0;
  }

  try {
    const adminRows = await db
      .select({ email: users.schoolEmail })
      .from(users)
      .where(and(eq(users.role, 'admin'), isNull(users.deletedAt)));

    const recipients = Array.from(
      new Set([
        ...adminRows.map((r) => r.email.trim().toLowerCase()),
        ...getAdminEmails(),
      ])
    ).filter(Boolean);

    if (recipients.length === 0) return 0;

    const adminUrl = `${getPublicAppUrl()}/admin#moderation-reports`;
    const subject = `[RideMate CSSDA] Nouveau signalement (${params.caseRef})`;
    const text = [
      `Bonjour,`,
      ``,
      `Un nouveau signalement de sécurité vient d'être soumis sur RideMate CSSDA.`,
      `- Dossier : ${params.caseRef}`,
      `- Cible : ${params.targetType} (#${params.targetId})`,
      `- Motif : ${params.reason}`,
      `- Signalé par : ${params.reporterFirstName}`,
      params.details ? `- Détails : ${params.details}` : null,
      ``,
      `Consulter et traiter le signalement : ${adminUrl}`,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');

    const results = await Promise.allSettled(
      recipients.map((to) =>
        sendTransactionalEmail({
          to,
          subject,
          text,
        })
      )
    );
    return results.filter((r) => r.status === 'fulfilled' && r.value.delivered).length;
  } catch (error) {
    logger.warn('Optional admin report email notification failed', { error });
    return 0;
  }
}

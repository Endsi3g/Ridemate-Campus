import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { sendTransactionalEmail } from './mailer.ts';
import { logger } from './logger.ts';

/**
 * Dispatches an optional transactional email notification to a CSSDA participant.
 * No-ops with zero DB roundtrips when RESEND_API_KEY is not configured, and never throws.
 */
export async function notifyRideParticipantEmail(params: {
  recipientUserId: number;
  subject: string;
  text: string;
}): Promise<boolean> {
  if (!process.env.RESEND_API_KEY?.trim()) {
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

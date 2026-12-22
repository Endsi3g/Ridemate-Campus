import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ensureSeedData } from '../../../../src/db/repository.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../../src/lib/api-utils.ts';
import {
  confirmPasswordReset,
  inspectPasswordReset,
  requestPasswordReset,
  validateCssdaEmailInput,
} from '../../../../src/lib/auth-flows.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const ResetPasswordSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('inspect'),
    email: z.string().max(160).optional(),
    token: z.string().max(600).optional(),
  }),
  z.object({
    action: z.literal('request'),
    email: z.string().min(3).max(160),
    locale: z.enum(['fr', 'en']).optional(),
  }),
  z.object({
    action: z.literal('confirm'),
    email: z.string().min(3).max(160),
    password: z.string().min(1).max(128),
    code: z.string().max(16).optional(),
    token: z.string().max(600).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    await ensureSeedData();
    const parsed = await parseJsonBody(req, ResetPasswordSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.action === 'inspect') {
      return inspectPasswordReset({
        email: body.email,
        token: body.token,
      });
    }

    const emailCheck = validateCssdaEmailInput(body.email, requestId);
    if (!emailCheck.ok) return emailCheck.response;

    if (body.action === 'request') {
      return requestPasswordReset({
        email: emailCheck.email,
        locale: body.locale,
        requestId,
      });
    }

    return confirmPasswordReset({
      email: emailCheck.email,
      password: body.password,
      code: body.code,
      token: body.token,
      requestId,
      includeBlockedUsers: true,
    });
  } catch (error) {
    logger.error('POST /api/auth/reset-password error', { requestId, error });
    return apiError('password_reset_error', 500, {
      message: 'Unable to process password reset request.',
      requestId,
    });
  }
}

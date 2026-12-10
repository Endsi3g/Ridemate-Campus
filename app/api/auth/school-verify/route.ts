import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ensureSeedData } from '../../../../src/db/repository.ts';
import { apiError, getRequestId, parseJsonBody } from '../../../../src/lib/api-utils.ts';
import {
  executePilotLogin,
  issueEmailOtpChallenge,
  validateCssdaEmailInput,
  verifyEmailOtpChallenge,
} from '../../../../src/lib/auth-flows.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const SchoolVerifySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('pilot'),
    role: z.enum(['student', 'admin']).optional(),
  }),
  z.object({
    action: z.literal('request'),
    email: z.string().min(3).max(160),
    firstName: z.string().max(60).optional(),
    lastName: z.string().max(60).optional(),
    schoolId: z.number().int().positive().nullable().optional(),
    commuteRole: z.enum(['driver', 'passenger', 'both']).optional(),
    nurturingOptIn: z.boolean().optional(),
    registrationMode: z.enum(['signin', 'signup']).optional(),
    locale: z.enum(['fr', 'en']).optional(),
  }),
  z.object({
    action: z.literal('confirm'),
    email: z.string().min(3).max(160),
    code: z.string().min(4).max(12),
  }),
  z.object({
    action: z.literal('verify'),
    email: z.string().min(3).max(160),
    code: z.string().min(4).max(12),
  }),
]);

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    await ensureSeedData();
    const parsed = await parseJsonBody(req, SchoolVerifySchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.action === 'pilot') {
      return executePilotLogin({
        requestId,
        role: body.role,
        includeBlockedUsers: false,
      });
    }

    const emailCheck = validateCssdaEmailInput(body.email, requestId);
    if (!emailCheck.ok) return emailCheck.response;

    if (body.action === 'request') {
      return issueEmailOtpChallenge({
        email: emailCheck.email,
        isCampusDomain: emailCheck.isCampusDomain,
        firstName: body.firstName,
        lastName: body.lastName,
        schoolId: body.schoolId,
        commuteRole: body.commuteRole,
        nurturingOptIn: body.nurturingOptIn,
        registrationMode: body.registrationMode,
        locale: body.locale,
      });
    }

    return verifyEmailOtpChallenge({
      email: emailCheck.email,
      rawCode: body.code,
      requestId,
      includeBlockedUsers: false,
    });
  } catch (error) {
    logger.error('POST /api/auth/school-verify error', { requestId, error });
    return apiError('verification_service_error', 500, {
      message: 'Verification service error.',
      requestId,
    });
  }
}

import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ensureSeedData } from '../../../../src/db/repository.ts';
import { apiError, getRequestId, parseJsonBody } from '../../../../src/lib/api-utils.ts';
import {
  authenticateWithPassword,
  executePilotLogin,
  issueEmailOtpChallenge,
  validateCssdaEmailInput,
  verifyEmailOtpChallenge,
} from '../../../../src/lib/auth-flows.ts';
import { logger } from '../../../../src/lib/logger.ts';

export const dynamic = 'force-dynamic';

const LoginSchema = z.discriminatedUnion('provider', [
  z.object({
    provider: z.literal('pilot'),
    role: z.enum(['student', 'admin']).optional(),
  }),
  z.object({
    provider: z.literal('google'),
    idToken: z.string().optional(),
  }),
  z.object({
    provider: z.literal('apple'),
    idToken: z.string().optional(),
  }),
  z.object({
    provider: z.literal('email'),
    email: z.string().min(3).max(160),
    password: z.string().min(1).max(128).optional(),
    code: z.string().min(4).max(12).optional(),
    firstName: z.string().max(60).optional(),
    lastName: z.string().max(60).optional(),
    schoolId: z.number().int().positive().nullable().optional(),
    commuteRole: z.enum(['driver', 'passenger', 'both']).optional(),
    nurturingOptIn: z.boolean().optional(),
    registrationMode: z.enum(['signin', 'signup', 'setup_password']).optional(),
    locale: z.enum(['fr', 'en']).optional(),
  }),
]);

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    await ensureSeedData();
    const parsed = await parseJsonBody(req, LoginSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;

    if (body.provider === 'google' || body.provider === 'apple') {
      return apiError('oauth_provider_disabled', 403, {
        message:
          'Accès réservé aux membres du CSSDA via courriel scolaire (@ele.cssda.ca, @cssda.ca, @ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca).',
        requestId,
      });
    }

    if (body.provider === 'pilot') {
      return executePilotLogin({
        requestId,
        role: body.role,
        includeBlockedUsers: true,
      });
    }

    const emailCheck = validateCssdaEmailInput(body.email, requestId);
    if (!emailCheck.ok) return emailCheck.response;

    if (body.password !== undefined) {
      return authenticateWithPassword({
        email: emailCheck.email,
        password: body.password,
        registrationMode: body.registrationMode ?? 'signin',
        firstName: body.firstName,
        lastName: body.lastName,
        schoolId: body.schoolId,
        commuteRole: body.commuteRole,
        nurturingOptIn: body.nurturingOptIn,
        locale: body.locale,
        requestId,
        includeBlockedUsers: true,
      });
    }

    if (!body.code) {
      return issueEmailOtpChallenge({
        email: emailCheck.email,
        isCampusDomain: emailCheck.isCampusDomain,
        firstName: body.firstName,
        lastName: body.lastName,
        schoolId: body.schoolId,
        commuteRole: body.commuteRole,
        nurturingOptIn: body.nurturingOptIn,
        registrationMode:
          body.registrationMode === 'signup' ? 'signup' : 'signin',
        locale: body.locale,
      });
    }

    return verifyEmailOtpChallenge({
      email: emailCheck.email,
      rawCode: body.code,
      requestId,
      includeBlockedUsers: true,
    });
  } catch (error) {
    logger.error('POST /api/auth/login error', { requestId, error });
    return apiError('login_failed', 500, {
      message: 'Authentication service error.',
      requestId,
    });
  }
}

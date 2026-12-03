import { NextResponse } from 'next/server';
import { z, ZodSchema } from 'zod';

export type ParseBodyResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

/**
 * Safely parses a JSON request body and validates it against a Zod schema.
 * Returns a uniform 400 NextResponse on malformed JSON or validation failure.
 */
export async function parseJsonBody<T>(
  req: Request,
  schema: ZodSchema<T>
): Promise<ParseBodyResult<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 }
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[path]) fieldErrors[path] = [];
      fieldErrors[path].push(issue.message);
    }

    return {
      ok: false,
      response: NextResponse.json(
        {
          error: 'Validation failed',
          errors: fieldErrors,
        },
        { status: 400 }
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

export const createConversationSchema = z.object({
  offerId: z.coerce.number().int().positive(),
  initialMessage: z.string().trim().max(1000).optional().default(''),
});

export const createMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(1000),
});

export const createBlockSchema = z.object({
  blockedId: z.coerce.number().int().positive(),
});

export const createReportSchema = z.object({
  targetType: z.enum(['offer', 'message']).optional().default('offer'),
  targetId: z.coerce.number().int().positive(),
  reason: z
    .enum([
      'unsafe_behavior',
      'commercial_profit',
      'spam_or_fake',
      'harassment',
      'inaccurate_info',
      'other',
    ])
    .optional()
    .default('other'),
  details: z.string().trim().max(500).optional().default(''),
});

export const createSchoolSchema = z.object({
  name: z.string().trim().min(3).max(140),
  emailDomains: z
    .string()
    .trim()
    .transform((s) => s.toLowerCase().slice(0, 200))
    .optional()
    .default(''),
  campusLocation: z
    .string()
    .trim()
    .transform((s) => s.slice(0, 200))
    .optional()
    .default('Québec, Canada'),
  lat: z.number().finite().min(-90).max(90).optional().default(45.5088),
  lng: z.number().finite().min(-180).max(180).optional().default(-73.5878),
  institutionType: z
    .enum([
      'secondary',
      'cfp',
      'cea',
      'university',
      'cegep',
      'training_center',
      'school',
    ])
    .optional()
    .default('secondary'),
  verificationToken: z.string().trim().optional(),
});

export const updateProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  schoolId: z.number().int().positive().nullable().optional(),
  commuteRole: z.enum(['driver', 'passenger', 'both']).optional(),
  nurturingOptIn: z.boolean().optional(),
  showSchoolOnProfile: z.boolean().optional(),
  allowDirectMessages: z.boolean().optional(),
  sameSchoolOnly: z.boolean().optional(),
  hideAvatarPublicly: z.boolean().optional(),
});

export const reserveOfferSchema = z.object({
  seats: z.coerce.number().int().min(1).max(4).optional().default(1),
});

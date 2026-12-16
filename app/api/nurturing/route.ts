import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../src/db/index.ts';
import { nurturingLeads } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  isAcceptedMemberEmail,
  isValidEmailAddress,
  normalizeEmail,
  type Locale,
} from '../../../lib/ridemate-rules.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
} from '../../../src/lib/api-utils.ts';
import { logger } from '../../../src/lib/logger.ts';
import type { NurturingStep } from '../../../components/types';

export const dynamic = 'force-dynamic';

const SubscribeNurturingSchema = z.object({
  email: z.string().min(3).max(160),
  firstName: z.string().trim().max(60).optional().default(''),
  schoolName: z.string().trim().max(120).optional().default(''),
  commuteRole: z.enum(['driver', 'passenger', 'both']).optional().default('both'),
  locale: z.enum(['fr', 'en']).optional().default('fr'),
});

function buildNurturingSequence(
  locale: Locale,
  schoolName: string,
  commuteRole: string
): NurturingStep[] {
  const campus =
    schoolName ||
    (locale === 'fr' ? 'votre établissement CSSDA' : 'your CSSDA school');

  if (locale === 'en') {
    const roleTip =
      commuteRole === 'driver'
        ? 'Share your empty seats across CSSDA schools.'
        : commuteRole === 'passenger'
          ? 'Find morning rides and save your regular CSSDA corridors.'
          : 'Switch seamlessly between offering empty seats and finding a ride back.';

    return [
      {
        step: 1,
        dayOffset: 0,
        title: `Welcome to RideMate CSSDA — ${campus}`,
        summary: `Quick onboarding checklist & safety guide. ${roleTip}`,
        status: 'sent',
      },
      {
        step: 2,
        dayOffset: 2,
        title: `Active CSSDA routes near ${campus} this week`,
        summary:
          'Digest of top Lanaudière-Sud corridors (Gare Repentigny, Terminus Terrebonne, Mascouche → CFP des Riverains & Félix-Leclerc).',
        status: 'scheduled',
      },
      {
        step: 3,
        dayOffset: 5,
        title: 'Safe public pickup spots & Law 25 privacy guide',
        summary:
          'Well-lit Exo stations and school drop-offs, plus how your contact info stays protected.',
        status: 'scheduled',
      },
      {
        step: 4,
        dayOffset: 10,
        title: 'Install on mobile & invite classmates via Microsoft Teams',
        summary:
          'Add RideMate CSSDA to your phone home screen for one-tap access to daily commutes.',
        status: 'scheduled',
      },
    ];
  }

  const roleTipFr =
    commuteRole === 'driver'
      ? 'Partagez vos places libres entre membres du CSSDA.'
      : commuteRole === 'passenger'
        ? 'Trouvez facilement un trajet vers votre école ou CFP et sauvegardez vos favoris.'
        : 'Alternez facilement entre proposer vos places libres et réserver un retour.';

  return [
    {
      step: 1,
      dayOffset: 0,
      title: `Bienvenue sur RideMate CSSDA — ${campus}`,
      summary: `Guide express de démarrage et réflexes sécurité. ${roleTipFr}`,
      status: 'sent',
    },
    {
      step: 2,
      dayOffset: 2,
      title: `Trajets populaires vers ${campus} cette semaine`,
      summary:
        'Sélection des corridors les plus actifs (Gare Exo Repentigny, Terminus Terrebonne, Mascouche → CFP des Riverains & Félix-Leclerc).',
      status: 'scheduled',
    },
    {
      step: 3,
      dayOffset: 5,
      title: 'Points de rencontre publics & protection Loi 25',
      summary:
        'Nos lieux publics recommandés près des gares Exo et comment votre courriel CSSDA reste protégé.',
      status: 'scheduled',
    },
    {
      step: 4,
      dayOffset: 10,
      title: 'Installez l’app mobile et partagez sur Microsoft Teams',
      summary:
        'Ajoutez RideMate CSSDA sur votre écran d’accueil iOS/Android pour accéder à vos trajets en un geste.',
      status: 'scheduled',
    },
  ];
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const locale: Locale =
      req.nextUrl.searchParams.get('locale') === 'en' ? 'en' : 'fr';
    const user = await resolveAuthFromRequest(req);
    if (!user) {
      return NextResponse.json({
        enrolled: false,
        sequence: buildNurturingSequence(locale, '', 'both'),
      });
    }

    const existing = await db
      .select({
        schoolName: nurturingLeads.schoolName,
        commuteRole: nurturingLeads.commuteRole,
        unsubscribedAt: nurturingLeads.unsubscribedAt,
      })
      .from(nurturingLeads)
      .where(eq(nurturingLeads.email, normalizeEmail(user.schoolEmail)))
      .limit(1);

    const lead = existing[0] ?? null;
    const school = lead?.schoolName || user.schoolName || '';
    const role = lead?.commuteRole || user.commuteRole || 'both';
    const enrolled = Boolean(
      (lead && !lead.unsubscribedAt) || user.nurturingOptIn
    );

    return NextResponse.json({
      enrolled,
      sequence: buildNurturingSequence(locale, school, role),
    });
  } catch (error) {
    logger.error('GET /api/nurturing error', { requestId, error });
    return apiError('nurturing_load_failed', 500, {
      message: 'Unable to load nurturing sequence.',
      requestId,
    });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const parsed = await parseJsonBody(req, SubscribeNurturingSchema);
    if (!parsed.ok) return parsed.response;

    const email = normalizeEmail(parsed.data.email);
    if (!isValidEmailAddress(email)) {
      return apiError('invalid_email', 400, { requestId });
    }
    if (!isAcceptedMemberEmail(email)) {
      return apiError('cssda_domain_required', 403, {
        message:
          'Accès réservé aux membres du CSSDA (@ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca).',
        requestId,
      });
    }

    const authUser = await resolveAuthFromRequest(req);
    const { firstName, schoolName, commuteRole, locale } = parsed.data;

    // Security: only an authenticated owner of this email may update an existing lead;
    // unauthenticated signups use ON CONFLICT DO NOTHING so third parties cannot overwrite records.
    if (authUser && normalizeEmail(authUser.schoolEmail) === email) {
      await db
        .insert(nurturingLeads)
        .values({
          email,
          firstName: firstName || authUser.firstName,
          schoolName: schoolName || authUser.schoolName || '',
          commuteRole,
          locale,
          sequenceStep: 1,
          unsubscribedAt: null,
        })
        .onConflictDoUpdate({
          target: nurturingLeads.email,
          set: {
            firstName: firstName || authUser.firstName,
            schoolName: schoolName || authUser.schoolName || '',
            commuteRole,
            locale,
            unsubscribedAt: null,
          },
        });
    } else {
      await db
        .insert(nurturingLeads)
        .values({
          email,
          firstName,
          schoolName,
          commuteRole,
          locale,
          sequenceStep: 1,
        })
        .onConflictDoNothing();
    }

    return NextResponse.json(
      {
        enrolled: true,
        sequence: buildNurturingSequence(locale, schoolName, commuteRole),
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error('POST /api/nurturing error', { requestId, error });
    return apiError('nurturing_enroll_failed', 500, {
      message: 'Unable to enroll in student email sequence.',
      requestId,
    });
  }
}

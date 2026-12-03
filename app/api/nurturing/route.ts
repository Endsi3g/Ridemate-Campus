import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../../../src/db/index.ts';
import { nurturingLeads } from '../../../src/db/schema.ts';
import { resolveAuthFromRequest } from '../../../src/lib/auth-server.ts';
import {
  isAuthorizedSchoolEmail,
  isValidEmailAddress,
  normalizeEmail,
  type Locale,
} from '../../../lib/ridemate-rules.ts';

export const dynamic = 'force-dynamic';

export interface NurturingStep {
  step: number;
  dayLabel: string;
  subject: string;
  summary: string;
  status: 'sent' | 'scheduled';
}

function buildNurturingSequence(
  locale: Locale,
  schoolName: string,
  commuteRole: string
): NurturingStep[] {
  const campus = schoolName || (locale === 'fr' ? 'votre campus' : 'your campus');
  if (locale === 'en') {
    const roleTip =
      commuteRole === 'driver'
        ? 'How to offset gas costs legally in Quebec without for-profit fees.'
        : commuteRole === 'passenger'
          ? 'Save up to 65% on campus commutes and bookmark your morning drivers.'
          : 'Switch seamlessly between offering empty seats and finding a ride back.';

    return [
      {
        step: 1,
        dayLabel: 'Day 0',
        subject: `Welcome to RideMate Campus — ${campus}`,
        summary: `Quick campus onboarding checklist & verified safety guide. ${roleTip}`,
        status: 'sent',
      },
      {
        step: 2,
        dayLabel: 'Day +2',
        subject: `Live routes near ${campus} this week`,
        summary:
          'Curated digest of top student corridors (Metro Longueuil, Montmorency, REM Brossard → Campus).',
        status: 'scheduled',
      },
      {
        step: 3,
        dayLabel: 'Day +5',
        subject: 'Safe public pickup spots & Law 25 privacy guide',
        summary:
          'Best well-lit meeting areas around transit hubs and how your contact info stays hidden.',
        status: 'scheduled',
      },
      {
        step: 4,
        dayLabel: 'Day +10',
        subject: 'Invite 2 classmates & unlock instant mobile access',
        summary:
          'Install RideMate Campus on your phone home screen and share your schedule with peers.',
        status: 'scheduled',
      },
    ];
  }

  const roleTipFr =
    commuteRole === 'driver'
      ? 'Comment partager vos frais d’essence au Québec en toute conformité SAAQ.'
      : commuteRole === 'passenger'
        ? 'Économisez jusqu’à 65 % sur vos trajets et sauvegardez vos conducteurs favoris.'
        : 'Alternez facilement entre proposer vos places libres et réserver un retour.';

  return [
    {
      step: 1,
      dayLabel: 'Jour 0',
      subject: `Bienvenue sur RideMate Campus — ${campus}`,
      summary: `Guide express de démarrage et réflexes sécurité sur le campus. ${roleTipFr}`,
      status: 'sent',
    },
    {
      step: 2,
      dayLabel: 'Jour +2',
      subject: `Trajets populaires vers ${campus} cette semaine`,
      summary:
        'Sélection des corridors les plus actifs (Métro Longueuil, Montmorency, REM Brossard → Campus).',
      status: 'scheduled',
    },
    {
      step: 3,
      dayLabel: 'Jour +5',
      subject: 'Points de rencontre publics & protection Loi 25',
      summary:
        'Nos lieux publics recommandés près des stations de métro et comment votre courriel reste protégé.',
      status: 'scheduled',
    },
    {
      step: 4,
      dayLabel: 'Jour +10',
      subject: 'Installez l’app mobile et partagez avec votre cohorte',
      summary:
        'Ajoutez RideMate Campus sur votre écran d’accueil iOS/Android pour recevoir vos trajets en un geste.',
      status: 'scheduled',
    },
  ];
}

export async function GET(req: NextRequest) {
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

    const existing = await withDbRetry(() =>
      db
        .select()
        .from(nurturingLeads)
        .where(eq(nurturingLeads.email, normalizeEmail(user.schoolEmail)))
        .limit(1)
    );

    const lead = existing[0] ?? null;
    const school = lead?.schoolName || user.schoolName || '';
    const role = lead?.commuteRole || user.commuteRole || 'both';

    return NextResponse.json({
      enrolled: Boolean(lead) || user.nurturingOptIn,
      lead,
      sequence: buildNurturingSequence(locale, school, role),
    });
  } catch (error) {
    console.error('GET /api/nurturing error:', error);
    return NextResponse.json(
      { error: 'Unable to load nurturing sequence.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawEmail = typeof body?.email === 'string' ? body.email : '';
    const email = normalizeEmail(rawEmail);

    if (!isValidEmailAddress(email)) {
      return NextResponse.json({ error: 'invalid_email' }, { status: 400 });
    }

    if (!isAuthorizedSchoolEmail(email).valid) {
      return NextResponse.json(
        {
          error: 'cssda_email_required',
          message:
            'Seules les adresses courriel de la CSSDA (@ele.cssda.ca, @ele.gouv.qc.ca) sont acceptées.',
        },
        { status: 403 }
      );
    }

    const firstName =
      typeof body?.firstName === 'string'
        ? body.firstName.trim().slice(0, 60)
        : '';
    const schoolName =
      typeof body?.schoolName === 'string'
        ? body.schoolName.trim().slice(0, 120)
        : '';
    const commuteRole =
      body?.commuteRole === 'driver' ||
      body?.commuteRole === 'passenger' ||
      body?.commuteRole === 'both'
        ? body.commuteRole
        : 'both';
    const locale: Locale = body?.locale === 'en' ? 'en' : 'fr';

    const [lead] = await withDbRetry(() =>
      db
        .insert(nurturingLeads)
        .values({
          email,
          firstName,
          schoolName,
          commuteRole,
          locale,
          sequenceStep: 1,
        })
        .onConflictDoUpdate({
          target: nurturingLeads.email,
          set: {
            firstName: firstName || undefined,
            schoolName: schoolName || undefined,
            commuteRole,
            locale,
          },
        })
        .returning()
    );

    return NextResponse.json(
      {
        lead,
        sequence: buildNurturingSequence(locale, schoolName, commuteRole),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('POST /api/nurturing error:', error);
    return NextResponse.json(
      { error: 'Unable to enroll in student email sequence.' },
      { status: 500 }
    );
  }
}

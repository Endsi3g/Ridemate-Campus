import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_GEMINI_MODEL,
  getGeminiClient,
  isGeminiConfigured,
} from '../../../../src/lib/gemini.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  sanitizePromptInput,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';

interface WebSourceLink {
  title: string;
  uri: string;
}

export const dynamic = 'force-dynamic';

const CampusInfoSchema = z.object({
  mode: z.enum(['transit', 'rules']).default('transit'),
  departure: z.string().max(160).optional().default('Montréal'),
  destination: z.string().max(160).optional().default('Université de Montréal'),
  locale: z.enum(['fr', 'en']).optional().default('fr'),
});

function buildFallbackResponse(
  mode: 'transit' | 'rules',
  departure: string,
  destination: string,
  locale: 'fr' | 'en'
): { text: string; sources: WebSourceLink[] } {
  if (mode === 'rules') {
    return locale === 'en'
      ? {
          text: [
            '- **Non-profit cost sharing (SAAQ)**: Drivers may only share actual trip expenses (fuel, parking, tolls) — never generate a profit.',
            '- **Personal auto insurance**: Occasional student carpooling with cost sharing is covered by standard Quebec auto policies; verify with your insurer for daily recurring rides.',
            '- **Safe meeting points**: Always confirm pickup at a well-lit public hub (STM metro, REM station, or university pavilion drop-off).',
            '- **Zero in-app fees**: RideMate Campus never takes a commission or handles payments.',
          ].join('\n'),
          sources: [
            {
              title: 'SAAQ — Carpooling in Quebec',
              uri: 'https://saaq.gouv.qc.ca/en',
            },
          ],
        }
      : {
          text: [
            '- **Partage des frais sans but lucratif (SAAQ)** : Le conducteur peut uniquement partager les coûts réels du déplacement (essence, stationnement) sans jamais réaliser de profit.',
            '- **Assurance automobile personnelle** : Le covoiturage étudiant sans but lucratif est généralement couvert ; confirmez auprès de votre assureur en cas de déplacements quotidiens réguliers.',
            '- **Points de rencontre publics** : Privilégiez un dépose-minute STM/REM ou l’entrée principale d’un pavillon universitaire éclairé.',
            '- **Zéro commission** : RideMate Campus est 100 % gratuit et ne traite aucun paiement.',
          ].join('\n'),
          sources: [
            {
              title: 'SAAQ — Covoiturage au Québec',
              uri: 'https://saaq.gouv.qc.ca',
            },
          ],
        };
  }

  return locale === 'en'
    ? {
        text: [
          `- **Corridor ${departure} → ${destination}**: Allow an extra 10–15 min buffer between 7:30 AM and 9:00 AM on bridges and major arteries.`,
          '- **Pickup precision**: Confirm the exact transit exit or pavilion drop-off inside RideMate messages before leaving.',
          '- **Winter readiness**: During snow-clearing operations, prefer sheltered metro/REM entrances.',
        ].join('\n'),
        sources: [],
      }
    : {
        text: [
          `- **Corridor ${departure} → ${destination}** : Prévoyez une marge de 10 à 15 min entre 7 h 30 et 9 h sur les ponts et axes majeurs.`,
          '- **Précision du rendez-vous** : Confirmez la sortie exacte de métro ou le dépose-minute dans la messagerie RideMate avant le départ.',
          '- **Conditions hivernales** : Lors des opérations de déneigement, privilégiez les accès abrités STM/REM.',
        ].join('\n'),
        sources: [],
      };
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const parsed = await parseJsonBody(req, CampusInfoSchema);
    if (!parsed.ok) return parsed.response;

    const mode = parsed.data.mode;
    const departure = sanitizePromptInput(parsed.data.departure, 140) || 'Montréal';
    const destination =
      sanitizePromptInput(parsed.data.destination, 140) ||
      'Université de Montréal';
    const locale = parsed.data.locale;

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        buildFallbackResponse(mode, departure, destination, locale)
      );
    }

    const ai = getGeminiClient();
    const prompt =
      mode === 'rules'
        ? locale === 'en'
          ? 'Summarize Quebec official carpooling rules (SAAQ / Loi sur les transports) regarding non-profit cost-sharing between students, maximum reimbursement principles, and key insurance/safety reminders. Keep it concise (4 short bullet points in English).'
          : 'Résume les règles officielles du covoiturage au Québec (SAAQ / partage des frais sans but lucratif) pour des étudiants universitaires, ainsi que les rappels clés sur l’assurance et la sécurité. Réponds de façon concise en français (4 courts points).'
        : locale === 'en'
          ? `Provide a brief, practical commuter summary for a student carpool between "${departure}" and "${destination}" in the Greater Montreal / Quebec area: typical transit/traffic bottlenecks, roadwork advisories, and practical pickup tips. Keep it concise (3–4 short bullet points in English).`
          : `Fournis un bref résumé pratique pour un trajet de covoiturage étudiant entre « ${departure} » et « ${destination} » dans la région de Montréal / Québec : axes fréquentés, entraves ou conseils de circulation, et astuce de point de chute. Réponds de façon concise en français (3 à 4 courts points).`;

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const rawChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: WebSourceLink[] = [];
    const seen = new Set<string>();

    for (const chunk of rawChunks) {
      const webChunk = (chunk as { web?: { uri?: string; title?: string } }).web;
      if (webChunk?.uri && !seen.has(webChunk.uri)) {
        seen.add(webChunk.uri);
        sources.push({
          title: webChunk.title || webChunk.uri,
          uri: webChunk.uri,
        });
      }
    }

    return NextResponse.json({
      text:
        response.text ||
        buildFallbackResponse(mode, departure, destination, locale).text,
      sources,
    });
  } catch (error) {
    logger.error('POST /api/grounding/campus-info error', { requestId, error });
    return apiError('grounding_unavailable', 503, {
      message: 'Unable to retrieve up-to-date commute information.',
      requestId,
    });
  }
}

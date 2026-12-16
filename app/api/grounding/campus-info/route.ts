import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEFAULT_GEMINI_MODEL,
  generateNeonGatewayText,
  getGeminiClient,
  isGeminiConfigured,
  isNeonAiGatewayConfigured,
} from '../../../../src/lib/gemini.ts';
import {
  apiError,
  getRequestId,
  parseJsonBody,
  sanitizePromptInput,
} from '../../../../src/lib/api-utils.ts';
import { logger } from '../../../../src/lib/logger.ts';
import { resolveAuthFromRequest } from '../../../../src/lib/auth-server.ts';

interface WebSourceLink {
  title: string;
  uri: string;
}

export const dynamic = 'force-dynamic';

const CampusInfoSchema = z.object({
  mode: z.enum(['transit', 'rules']).default('transit'),
  departure: z.string().max(160).optional().default('Repentigny'),
  destination: z.string().max(160).optional().default('CFP des Riverains'),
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
            '- **Non-profit carpooling**: RideMate CSSDA is a closed, non-profit network between CSSDA members.',
            '- **Verified community**: Only active CSSDA students (`@ele.cssda.gouv.qc.ca`) and staff (`@cssda.gouv.qc.ca`) can access the platform.',
            '- **Safe public meeting points**: Always confirm pickup at a well-lit public hub (Exo station, Terminus Terrebonne, or main school drop-off).',
            '- **Privacy (Law 25)**: Communicate inside RideMate messages so personal contact details stay protected.',
          ].join('\n'),
          sources: [
            {
              title: 'Centre de services scolaire des Affluents (CSSDA)',
              uri: 'https://www.cssda.gouv.qc.ca',
            },
          ],
        }
      : {
          text: [
            '- **Covoiturage sans but lucratif** : RideMate CSSDA est un réseau fermé entre membres du CSSDA.',
            '- **Communauté vérifiée** : Seuls les élèves (`@ele.cssda.gouv.qc.ca`) et le personnel (`@cssda.gouv.qc.ca`) du CSSDA peuvent accéder aux trajets.',
            '- **Points de rencontre publics** : Privilégiez une gare Exo, le Terminus Terrebonne ou le dépose-minute principal de votre école ou CFP.',
            '- **Confidentialité (Loi 25)** : Échangez dans la messagerie intégrée afin de protéger vos coordonnées personnelles.',
          ].join('\n'),
          sources: [
            {
              title: 'Centre de services scolaire des Affluents (CSSDA)',
              uri: 'https://www.cssda.gouv.qc.ca',
            },
          ],
        };
  }

  return locale === 'en'
    ? {
        text: [
          `- **Corridor ${departure} → ${destination}**: Allow an extra 10–15 min buffer between 7:30 AM and 8:45 AM on Highways 40, 25, and 640.`,
          '- **Pickup precision**: Confirm the exact Exo station drop-off or school entrance inside RideMate messages before leaving.',
          '- **Winter readiness**: During snow-clearing operations in Lanaudière-Sud, prefer sheltered bus bays or main school entrances.',
        ].join('\n'),
        sources: [],
      }
    : {
        text: [
          `- **Corridor ${departure} → ${destination}** : Prévoyez une marge de 10 à 15 min entre 7 h 30 et 8 h 45 sur les autoroutes 40, 25 et 640.`,
          '- **Précision du rendez-vous** : Confirmez la gare Exo ou l’entrée exacte de l’établissement dans la messagerie RideMate avant le départ.',
          '- **Conditions hivernales** : Lors des opérations de déneigement dans Lanaudière-Sud, privilégiez les abribus Exo ou l’entrée principale de l’école.',
        ].join('\n'),
        sources: [],
      };
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const parsed = await parseJsonBody(req, CampusInfoSchema);
    if (!parsed.ok) return parsed.response;

    const mode = parsed.data.mode;
    const departure =
      sanitizePromptInput(parsed.data.departure, 140) || 'Repentigny';
    const destination =
      sanitizePromptInput(parsed.data.destination, 140) || 'CFP des Riverains';
    const locale = parsed.data.locale;

    const prompt =
      mode === 'rules'
        ? locale === 'en'
          ? 'Summarize Quebec official guidelines for non-profit student carpooling, personal auto insurance reminders, and practical safety tips for vocational and high-school campuses in Lanaudière. Keep it concise (4 short bullet points in English).'
          : 'Résume les bonnes pratiques officielles pour le covoiturage sans but lucratif entre élèves et personnel d’un centre de services scolaire au Québec, ainsi que les rappels d’assurance et de sécurité. Réponds de façon concise en français (4 courts points).'
        : locale === 'en'
          ? `Provide a brief, practical commuter summary for a CSSDA carpool between "${departure}" and "${destination}" in Lanaudière-Sud (Repentigny, Terrebonne, Mascouche, L'Assomption): typical bottlenecks on A-40/A-25/A-640 and practical pickup tips. Keep it concise (3–4 short bullet points in English).`
          : `Fournis un bref résumé pratique pour un trajet de covoiturage du CSSDA entre « ${departure} » et « ${destination} » dans Lanaudière-Sud (Repentigny, Terrebonne, Mascouche, L’Assomption) : axes fréquentés (A-40, A-25, A-640) et astuce de point de rencontre. Réponds de façon concise en français (3 à 4 courts points).`;

    let fallbackReason: string | undefined;

    if (isNeonAiGatewayConfigured()) {
      const gatewayResult = await generateNeonGatewayText(prompt);
      if (gatewayResult.ok) {
        return NextResponse.json({
          text: gatewayResult.text,
          sources: [] as WebSourceLink[],
          provider: 'neon-ai-gateway',
          model: gatewayResult.model,
        });
      }
      fallbackReason = gatewayResult.reason;
      logger.warn('Neon AI Gateway fallback triggered for campus-info', {
        requestId,
        status: gatewayResult.status,
        reason: gatewayResult.reason,
      });
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json({
        ...buildFallbackResponse(mode, departure, destination, locale),
        provider: 'fallback',
        ...(fallbackReason ? { fallbackReason } : {}),
      });
    }

    const ai = getGeminiClient();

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
      provider: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
    });
  } catch (error) {
    logger.error('POST /api/grounding/campus-info error', { requestId, error });
    return apiError('grounding_unavailable', 503, {
      message: 'Unable to retrieve up-to-date commute information.',
      requestId,
    });
  }
}

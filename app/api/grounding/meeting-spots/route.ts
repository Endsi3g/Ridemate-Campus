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

interface MapPlaceLink {
  title: string;
  uri: string;
}

export const dynamic = 'force-dynamic';

const MeetingSpotsSchema = z.object({
  location: z.string().trim().min(2).max(160),
  destination: z.string().trim().max(160).optional().default(''),
  lat: z.number().min(-90).max(90).optional().default(45.7365),
  lng: z.number().min(-180).max(180).optional().default(-73.4494),
  locale: z.enum(['fr', 'en']).optional().default('fr'),
});

function buildFallbackMeetingSpots(
  location: string,
  destination: string,
  locale: 'fr' | 'en'
): { text: string; places: MapPlaceLink[] } {
  const destLabel =
    destination || (locale === 'en' ? 'your CSSDA school' : 'votre école CSSDA');
  return locale === 'en'
    ? {
        text: [
          `- **Main drop-off zone near ${location}**: Well-lit, public, and easy to spot for quick boarding toward ${destLabel}.`,
          `- **Nearest Exo station or bus terminus**: High visibility with safe curb access and clear landmarks.`,
          '- **Main school or municipal library entrance**: Visible landmark where both driver and passenger can confirm vehicle color/model before boarding.',
        ].join('\n'),
        places: [],
      }
    : {
        text: [
          `- **Dépose-minute principal près de ${location}** : Zone éclairée, publique et facile à repérer en direction de ${destLabel}.`,
          '- **Gare Exo ou terminus d’autobus le plus proche** : Repère clair avec accès sécuritaire en bordure de rue.',
          '- **Entrée principale de l’établissement ou bibliothèque municipale** : Point public idéal pour confirmer modèle et couleur du véhicule.',
        ].join('\n'),
        places: [],
      };
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
    const authUser = await resolveAuthFromRequest(req);
    if (!authUser) {
      return apiError('unauthorized', 401, { requestId });
    }
    const parsed = await parseJsonBody(req, MeetingSpotsSchema);
    if (!parsed.ok) return parsed.response;

    const location = sanitizePromptInput(parsed.data.location, 140);
    const destination = sanitizePromptInput(parsed.data.destination, 140);
    const { lat, lng, locale } = parsed.data;

    if (!location) {
      return apiError('location_required', 400, {
        message: 'Location is required.',
        requestId,
      });
    }

    const prompt =
      locale === 'en'
        ? `Suggest 3 safe, well-lit, busy public meeting spots (such as metro entrances, university pavilions, libraries, or transit drop-off zones) near "${location}" for a student carpool pickup heading to "${destination || 'campus'}". Keep it concise (3 short bullet points in English) with practical student safety tips.`
        : `Suggère 3 points de rencontre publics sécuritaires, bien éclairés et achalandés (entrées de métro, pavillons universitaires, bibliothèques ou dépose-minute) près de « ${location} » pour un covoiturage étudiant vers « ${destination || 'le campus'} ». Réponds de façon concise en français (3 courts points).`;

    let fallbackReason: string | undefined;

    if (isNeonAiGatewayConfigured()) {
      const gatewayResult = await generateNeonGatewayText(prompt);
      if (gatewayResult.ok) {
        return NextResponse.json({
          text: gatewayResult.text,
          places: [] as MapPlaceLink[],
          provider: 'neon-ai-gateway',
          model: gatewayResult.model,
        });
      }
      fallbackReason = gatewayResult.reason;
      logger.warn('Neon AI Gateway fallback triggered for meeting-spots', {
        requestId,
        status: gatewayResult.status,
        reason: gatewayResult.reason,
      });
    }

    if (!isGeminiConfigured()) {
      return NextResponse.json({
        ...buildFallbackMeetingSpots(location, destination, locale),
        provider: 'fallback',
        ...(fallbackReason ? { fallbackReason } : {}),
      });
    }

    const ai = getGeminiClient();

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: prompt,
      config: {
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: lat,
              longitude: lng,
            },
          },
        },
      },
    });

    const rawChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const places: MapPlaceLink[] = [];
    const seen = new Set<string>();

    for (const chunk of rawChunks) {
      const mapsChunk = (chunk as {
        maps?: {
          uri?: string;
          title?: string;
          placeAnswerSources?: {
            reviewSnippets?: Array<{ uri?: string; title?: string }>;
          };
        };
      }).maps;
      if (mapsChunk?.uri && !seen.has(mapsChunk.uri)) {
        seen.add(mapsChunk.uri);
        places.push({
          title: mapsChunk.title || location,
          uri: mapsChunk.uri,
        });
      }
      const snippets = mapsChunk?.placeAnswerSources?.reviewSnippets ?? [];
      for (const s of snippets) {
        if (s.uri && !seen.has(s.uri)) {
          seen.add(s.uri);
          places.push({
            title: s.title || mapsChunk?.title || 'Google Maps',
            uri: s.uri,
          });
        }
      }
    }

    return NextResponse.json({
      text:
        response.text ||
        buildFallbackMeetingSpots(location, destination, locale).text,
      places,
      provider: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
    });
  } catch (error) {
    logger.error('POST /api/grounding/meeting-spots error', {
      requestId,
      error,
    });
    return apiError('meeting_spots_unavailable', 503, {
      message: 'Unable to retrieve public meeting spots at the moment.',
      requestId,
    });
  }
}

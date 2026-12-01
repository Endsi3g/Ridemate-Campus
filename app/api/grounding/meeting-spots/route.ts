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

interface MapPlaceLink {
  title: string;
  uri: string;
}

export const dynamic = 'force-dynamic';

const MeetingSpotsSchema = z.object({
  location: z.string().trim().min(2).max(160),
  destination: z.string().trim().max(160).optional().default(''),
  lat: z.number().min(-90).max(90).optional().default(45.5017),
  lng: z.number().min(-180).max(180).optional().default(-73.6157),
  locale: z.enum(['fr', 'en']).optional().default('fr'),
});

function buildFallbackMeetingSpots(
  location: string,
  destination: string,
  locale: 'fr' | 'en'
): { text: string; places: MapPlaceLink[] } {
  const destLabel = destination || (locale === 'en' ? 'campus' : 'le campus');
  return locale === 'en'
    ? {
        text: [
          `- **Main transit / drop-off zone near ${location}**: Well-lit, covered, and easy to spot for quick boarding toward ${destLabel}.`,
          `- **Nearest STM / REM main entrance**: High foot traffic with safe curb access and clear landmarks.`,
          '- **Campus pavilion or public library entrance**: Visible landmark where both driver and passenger can confirm vehicle color/model before boarding.',
        ].join('\n'),
        places: [],
      }
    : {
        text: [
          `- **Dépose-minute principal près de ${location}** : Zone éclairée, achalandée et facile à repérer en direction de ${destLabel}.`,
          '- **Entrée principale STM / REM la plus proche** : Repère clair avec accès sécuritaire en bordure de rue.',
          '- **Entrée d’un pavillon universitaire ou d’une bibliothèque publique** : Point public idéal pour confirmer modèle et couleur du véhicule.',
        ].join('\n'),
        places: [],
      };
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  try {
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

    if (!isGeminiConfigured()) {
      return NextResponse.json(
        buildFallbackMeetingSpots(location, destination, locale)
      );
    }

    const ai = getGeminiClient();
    const prompt =
      locale === 'en'
        ? `Suggest 3 safe, well-lit, busy public meeting spots (such as metro entrances, university pavilions, libraries, or transit drop-off zones) near "${location}" for a student carpool pickup heading to "${destination || 'campus'}". Keep it concise (3 short bullet points in English) with practical student safety tips.`
        : `Suggère 3 points de rencontre publics sécuritaires, bien éclairés et achalandés (entrées de métro, pavillons universitaires, bibliothèques ou dépose-minute) près de « ${location} » pour un covoiturage étudiant vers « ${destination || 'le campus'} ». Réponds de façon concise en français (3 courts points).`;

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

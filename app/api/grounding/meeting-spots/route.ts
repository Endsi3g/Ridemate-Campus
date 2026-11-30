import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient } from '../../../../src/lib/gemini.ts';

interface MapPlaceLink {
  title: string;
  uri: string;
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const location =
      typeof body.location === 'string' ? body.location.trim().slice(0, 160) : '';
    const destination =
      typeof body.destination === 'string'
        ? body.destination.trim().slice(0, 160)
        : '';
    const locale = body.locale === 'en' ? 'en' : 'fr';
    const lat =
      typeof body.lat === 'number' && Number.isFinite(body.lat)
        ? body.lat
        : 45.5017;
    const lng =
      typeof body.lng === 'number' && Number.isFinite(body.lng)
        ? body.lng
        : -73.6157;

    if (!location) {
      return NextResponse.json(
        { error: 'Location is required.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const prompt =
      locale === 'en'
        ? `Suggest 3 safe, well-lit, busy public meeting spots (such as metro entrances, university pavilions, libraries, or transit drop-off zones) near "${location}" for a student carpool pickup heading to "${destination || 'campus'}". Keep it concise (3 short bullet points in English) with practical student safety tips.`
        : `Suggère 3 points de rencontre publics sécuritaires, bien éclairés et achalandés (entrées de métro, pavillons universitaires, bibliothèques ou dépose-minute) près de « ${location} » pour un covoiturage étudiant vers « ${destination || 'le campus'} ». Réponds de façon concise en français (3 courts points).`;

    // Strictly follow Maps Grounding rules: no responseMimeType, no responseSchema, no combined googleSearch
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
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
      text: response.text ?? '',
      places,
    });
  } catch (error) {
    console.error('POST /api/grounding/meeting-spots error:', error);
    return NextResponse.json(
      { error: 'Unable to retrieve public meeting spots at the moment.' },
      { status: 500 }
    );
  }
}

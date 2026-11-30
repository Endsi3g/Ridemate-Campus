import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient } from '../../../../src/lib/gemini.ts';

interface WebSourceLink {
  title: string;
  uri: string;
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const mode = body.mode === 'rules' ? 'rules' : 'transit';
    const departure =
      typeof body.departure === 'string'
        ? body.departure.trim().slice(0, 140)
        : 'Montréal';
    const destination =
      typeof body.destination === 'string'
        ? body.destination.trim().slice(0, 140)
        : 'Université de Montréal';
    const locale = body.locale === 'en' ? 'en' : 'fr';

    const ai = getGeminiClient();

    let prompt = '';
    if (mode === 'rules') {
      prompt =
        locale === 'en'
          ? 'Summarize Quebec official carpooling rules (SAAQ / Loi sur les transports) regarding non-profit cost-sharing between students, maximum reimbursement principles, and key insurance/safety reminders. Keep it concise (4 short bullet points in English).'
          : 'Résume les règles officielles du covoiturage au Québec (SAAQ / partage des frais sans but lucratif) pour des étudiants universitaires, ainsi que les rappels clés sur l’assurance et la sécurité. Réponds de façon concise en français (4 courts points).';
    } else {
      prompt =
        locale === 'en'
          ? `Provide a brief, practical commuter summary for a student carpool between "${departure}" and "${destination}" in the Greater Montreal / Quebec area: typical transit/traffic bottlenecks, roadwork advisories, and practical pickup tips. Keep it concise (3–4 short bullet points in English).`
          : `Fournis un bref résumé pratique pour un trajet de covoiturage étudiant entre « ${departure} » et « ${destination} » dans la région de Montréal / Québec : axes fréquentés, entraves ou conseils de circulation, et astuce de point de chute. Réponds de façon concise en français (3 à 4 courts points).`;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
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
      text: response.text ?? '',
      sources,
    });
  } catch (error) {
    console.error('POST /api/grounding/campus-info error:', error);
    return NextResponse.json(
      { error: 'Unable to retrieve up-to-date commute information.' },
      { status: 500 }
    );
  }
}

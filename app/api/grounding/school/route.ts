import { NextRequest, NextResponse } from 'next/server';
import { ilike } from 'drizzle-orm';
import { db, withDbRetry } from '../../../../src/db/index.ts';
import { schools } from '../../../../src/db/schema.ts';
import { getGeminiClient } from '../../../../src/lib/gemini.ts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const query = typeof body?.query === 'string' ? body.query.trim() : '';
    const city =
      typeof body?.city === 'string' && body.city.trim()
        ? body.city.trim()
        : 'Québec, Canada';

    if (query.length < 3 || query.length > 140) {
      return NextResponse.json(
        { error: 'query_too_short' },
        { status: 400 }
      );
    }

    const existingMatches = await withDbRetry(() =>
      db
        .select()
        .from(schools)
        .where(ilike(schools.name, `%${query}%`))
        .limit(5)
    );

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({
        verified: existingMatches.length > 0,
        existingMatches,
        summary: null,
        sources: [],
        usedGeminiGrounding: false,
      });
    }

    const ai = getGeminiClient();
    const locale = body?.locale === 'en' ? 'en' : 'fr';
    const prompt =
      locale === 'en'
        ? `Verify whether "${query}" in "${city}" is a recognized university, CEGEP, college, or vocational training center in Quebec. Return the official name, campus address, and institutional domain if known.`
        : `Vérifie si « ${query} » à « ${city} » est une université, un cégep, un collège ou un centre de formation reconnu au Québec. Indique son nom officiel, son adresse de campus et son domaine courriel institutionnel s'il existe.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const rawChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: Array<{ title: string; uri: string }> = [];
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
      verified: existingMatches.length > 0 || sources.length > 0,
      existingMatches,
      summary: response.text ?? '',
      sources,
      usedGeminiGrounding: true,
    });
  } catch (error) {
    console.error('POST /api/grounding/school error:', error);
    return NextResponse.json(
      { error: 'Unable to verify school via grounding.' },
      { status: 500 }
    );
  }
}

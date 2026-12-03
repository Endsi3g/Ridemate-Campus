import { NextRequest, NextResponse } from 'next/server';
import { getOpenApiSpec } from '../../../src/lib/openapi-spec.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const origin = new URL(req.url).origin;
  return NextResponse.json(getOpenApiSpec(origin), {
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}

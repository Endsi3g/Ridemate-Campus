import { NextRequest, NextResponse } from 'next/server';
import { getOpenApiSpec } from '../../../src/lib/openapi-spec.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const spec = getOpenApiSpec(origin);
  return NextResponse.json(spec, {
    status: 200,
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}

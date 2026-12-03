import { NextRequest, NextResponse } from 'next/server';
import { computeCampusRoute } from '../../../../src/lib/routing-service.ts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const route = await computeCampusRoute({
      originLabel:
        typeof body?.originLabel === 'string' ? body.originLabel : undefined,
      destinationLabel:
        typeof body?.destinationLabel === 'string'
          ? body.destinationLabel
          : undefined,
      originLat: typeof body?.originLat === 'number' ? body.originLat : null,
      originLng: typeof body?.originLng === 'number' ? body.originLng : null,
      destinationLat:
        typeof body?.destinationLat === 'number' ? body.destinationLat : null,
      destinationLng:
        typeof body?.destinationLng === 'number' ? body.destinationLng : null,
    });

    return NextResponse.json({ route });
  } catch (error) {
    console.error('POST /api/routes/plan error:', error);
    return NextResponse.json(
      { error: 'Unable to calculate route.' },
      { status: 500 }
    );
  }
}

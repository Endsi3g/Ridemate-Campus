import { NextRequest, NextResponse } from 'next/server';
import { computeCampusRoute } from '../../../src/lib/routing-service.ts';

export const dynamic = 'force-dynamic';

function parseCoordinate(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : Number.NaN;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const originLat = parseCoordinate(searchParams.get('originLat'));
    const originLng = parseCoordinate(searchParams.get('originLng'));
    const destLat = parseCoordinate(searchParams.get('destLat'));
    const destLng = parseCoordinate(searchParams.get('destLng'));

    if (
      originLat === null ||
      originLng === null ||
      destLat === null ||
      destLng === null ||
      Number.isNaN(originLat) ||
      Number.isNaN(originLng) ||
      Number.isNaN(destLat) ||
      Number.isNaN(destLng)
    ) {
      return NextResponse.json(
        {
          error:
            'originLat, originLng, destLat, and destLng query parameters are required.',
        },
        { status: 400 }
      );
    }

    const route = await computeCampusRoute({
      originLabel: searchParams.get('originLabel') ?? undefined,
      destinationLabel: searchParams.get('destinationLabel') ?? undefined,
      originLat,
      originLng,
      destinationLat: destLat,
      destinationLng: destLng,
    });

    return NextResponse.json({ route });
  } catch (error) {
    console.error('GET /api/routes error:', error);
    return NextResponse.json(
      { error: 'Unable to calculate route.' },
      { status: 500 }
    );
  }
}

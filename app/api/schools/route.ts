import { NextResponse } from 'next/server';
import { listAllSchools } from '../../../src/db/repository.ts';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const schoolsList = await listAllSchools();
    return NextResponse.json({ schools: schoolsList });
  } catch (error) {
    console.error('GET /api/schools error:', error);
    return NextResponse.json(
      { error: 'Unable to load schools list.' },
      { status: 500 }
    );
  }
}

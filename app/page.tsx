import { RideMateApp } from '../components/RideMateApp';
import { listAllSchools, listPublicOffers } from '../src/db/repository';
import type { RideOffer, SchoolItem } from '../components/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const mapsApiKey =
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_PLATFORM_KEY ||
    '';

  let initialSchools: SchoolItem[] = [];
  let initialOffers: RideOffer[] = [];

  try {
    const [schoolsRows, offersRows] = await Promise.all([
      listAllSchools(),
      listPublicOffers({}),
    ]);
    initialSchools = schoolsRows;
    initialOffers = offersRows;
  } catch (err) {
    console.error('Initial SSR preload fallback:', err);
  }

  return (
    <RideMateApp
      mapsApiKey={mapsApiKey}
      initialSchools={initialSchools}
      initialOffers={initialOffers}
    />
  );
}

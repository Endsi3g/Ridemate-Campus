import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { TripPlannerView } from '@/components/TripPlannerView';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Planificateur de corridor',
  description:
    'Tracez votre trajet A → B sur OpenStreetMap, comparez les alternatives et trouvez les covoiturages étudiants compatibles.',
};

export default function PlannerPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-12 sm:px-6">
          <Skeleton className="h-10 w-1/3" />
          <Skeleton className="h-[460px] w-full" />
        </div>
      }
    >
      <TripPlannerView />
    </Suspense>
  );
}

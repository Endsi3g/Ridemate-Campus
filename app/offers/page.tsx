import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { OffersBoard } from '@/components/OffersBoard';
import { RideCardSkeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Trajets disponibles',
  description:
    'Recherchez un covoiturage étudiant vérifié par campus, station STM/REM, date ou créneau horaire au Québec.',
};

export default function OffersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl space-y-4 px-4 py-12 sm:px-6">
          <RideCardSkeleton />
          <RideCardSkeleton />
        </div>
      }
    >
      <OffersBoard />
    </Suspense>
  );
}

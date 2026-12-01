import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { OffersBoard } from '@/components/OffersBoard';
import { RideCardSkeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Trajets disponibles',
  description:
    'Recherchez un covoiturage entre les 20 établissements du CSSDA (Repentigny, Terrebonne, Mascouche, L’Assomption).',
};

export default function TrajetsPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full space-y-4 px-4 py-6 sm:px-6">
          <RideCardSkeleton />
          <RideCardSkeleton />
        </div>
      }
    >
      <OffersBoard />
    </Suspense>
  );
}

import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { OffersBoard } from '@/components/OffersBoard';
import { RideCardSkeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Trajets disponibles',
  description:
    'Recherchez un covoiturage 100 % gratuit entre les 20 établissements du CSSDA (Repentigny, Terrebonne, Mascouche, L’Assomption).',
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

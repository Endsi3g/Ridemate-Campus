import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { DriverProfileView } from '@/components/DriverProfileView';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Profil conducteur',
  description:
    'Consultez le profil étudiant vérifié, l’historique et les avis certifiés post-trajet.',
};

export default async function DriverProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsed = Number.parseInt(id, 10);
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6">
          <Skeleton className="h-24 w-full" />
        </div>
      }
    >
      <DriverProfileView driverId={Number.isFinite(parsed) ? parsed : 0} />
    </Suspense>
  );
}

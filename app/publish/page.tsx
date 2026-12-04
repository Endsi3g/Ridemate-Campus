import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { PublishOfferForm } from '@/components/PublishOfferForm';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Publier un trajet',
  description:
    'Publiez un trajet étudiant ponctuel, récurrent ou aller-retour en 4 étapes simples.',
};

export default function PublishPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[720px] space-y-6 px-4 py-12 sm:px-6">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <PublishOfferForm />
    </Suspense>
  );
}

import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { LegalView } from '@/components/LegalView';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Conditions & Confidentialité (Loi 25)',
  description:
    'Conditions d’utilisation RideMate CSSDA (covoiturage 100 % gratuit) et Politique de confidentialité conforme à la Loi 25.',
};

export default function LegalPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[720px] space-y-4 px-4 py-12">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <LegalView />
    </Suspense>
  );
}

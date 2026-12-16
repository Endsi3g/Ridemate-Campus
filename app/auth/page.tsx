import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { AuthFlowView } from '@/components/AuthAndOnboardingFlow';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Connexion & Inscription — RideMate CSSDA',
  description:
    'Connectez-vous ou créez votre compte RideMate CSSDA avec votre adresse courriel et votre mot de passe.',
};

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[520px] space-y-4 px-4 py-12">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <AuthFlowView />
    </Suspense>
  );
}

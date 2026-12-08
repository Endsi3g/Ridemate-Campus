import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { AuthFlowView } from '@/components/AuthAndOnboardingFlow';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Connexion CSSDA & Inscription Teams',
  description:
    'Connectez-vous avec votre courriel CSSDA (@ele.cssda.ca, @cssda.ca, @ele.cssda.gouv.qc.ca ou @cssda.gouv.qc.ca) ou inscrivez-vous sur Microsoft Teams.',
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

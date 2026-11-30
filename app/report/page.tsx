import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { SafetyReportFlow } from '@/components/SafetyReportFlow';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Signalement sécurité',
  description:
    'Signalez un trajet ou un message de manière confidentielle auprès de l’équipe de modération RideMate Campus.',
};

export default function ReportPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[720px] space-y-4 px-4 py-12">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <SafetyReportFlow />
    </Suspense>
  );
}

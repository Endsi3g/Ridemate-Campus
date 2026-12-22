import React, { Suspense } from 'react';
import { ResetPasswordView } from '@/components/ResetPasswordView';
import { LoadingStateCard } from '@/components/ui/loading-state-card';

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<LoadingStateCard fullHeight />}>
      <ResetPasswordView />
    </Suspense>
  );
}

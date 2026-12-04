'use client';

import React, { useEffect } from 'react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { EmptyState } from '@/components/ui/empty-state';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useThemeLocale();

  useEffect(() => {
    console.error('[RideMate ErrorBoundary]', error);
  }, [error]);

  return (
    <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
      <EmptyState
        variant="error"
        title={t.errors.boundaryTitle}
        body={t.errors.boundaryBody}
        actionLabel={t.errors.boundaryReset}
        onAction={reset}
        secondaryActionLabel={t.nav.home}
        onSecondaryAction={() => {
          if (typeof window !== 'undefined') window.location.href = '/';
        }}
      />
    </div>
  );
}

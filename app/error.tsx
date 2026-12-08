'use client';

import React, { useEffect } from 'react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { EmptyState } from '@/components/ui/empty-state';
import {
  attemptStaleAssetReload,
  isStaleAssetError,
} from '@/lib/chunk-recovery';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useThemeLocale();
  const staleChunk = isStaleAssetError(error);

  useEffect(() => {
    if (staleChunk && attemptStaleAssetReload()) {
      return;
    }
    console.error('[RideMate ErrorBoundary]', error);
  }, [error, staleChunk]);

  return (
    <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
      <EmptyState
        variant="error"
        title={t.errors.boundaryTitle}
        body={t.errors.boundaryBody}
        actionLabel={t.errors.boundaryReset}
        onAction={() => {
          if (staleChunk && typeof window !== 'undefined') {
            window.location.reload();
            return;
          }
          reset();
        }}
        secondaryActionLabel={t.nav.home}
        onSecondaryAction={() => {
          if (typeof window !== 'undefined') window.location.href = '/';
        }}
      />
    </div>
  );
}

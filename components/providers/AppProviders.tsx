'use client';

import React, { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeLocaleProvider } from './ThemeLocaleProvider';
import { ToastProvider } from './ToastProvider';
import { AnalyticsProvider } from './AnalyticsProvider';
import { RideMateStoreProvider } from './RideMateStoreProvider';
import { RouteTransitionProvider } from '@/components/layout/RouteTransitionProvider';
import { attemptStaleAssetReload } from '@/lib/chunk-recovery';

const CURRENT_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID;

function BuildAutoReloadWatcher() {
  useEffect(() => {
    if (!CURRENT_BUILD_ID || typeof window === 'undefined') return;
    let lastCheckedAt = 0;

    const checkForUpdate = async () => {
      if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
      const now = Date.now();
      if (now - lastCheckedAt < 30_000) return;
      lastCheckedAt = now;
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string | null };
        if (data.buildId && data.buildId !== CURRENT_BUILD_ID) {
          attemptStaleAssetReload();
        }
      } catch {
        // Ignore transient offline/network errors
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void checkForUpdate();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => void checkForUpdate(), 120_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeLocaleProvider>
        <ToastProvider>
          <AnalyticsProvider>
            <RideMateStoreProvider>
              <BuildAutoReloadWatcher />
              <TooltipProvider delay={260}>
                <RouteTransitionProvider>{children}</RouteTransitionProvider>
              </TooltipProvider>
            </RideMateStoreProvider>
          </AnalyticsProvider>
        </ToastProvider>
      </ThemeLocaleProvider>
    </MotionConfig>
  );
}

'use client';

import React from 'react';
import { MotionConfig } from 'motion/react';
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip';
import { ThemeLocaleProvider } from './ThemeLocaleProvider';
import { ToastProvider } from './ToastProvider';
import { AnalyticsProvider } from './AnalyticsProvider';
import { RideMateStoreProvider } from './RideMateStoreProvider';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeLocaleProvider>
        <ToastProvider>
          <AnalyticsProvider>
            <RideMateStoreProvider>
              <BaseTooltip.Provider delay={260}>{children}</BaseTooltip.Provider>
            </RideMateStoreProvider>
          </AnalyticsProvider>
        </ToastProvider>
      </ThemeLocaleProvider>
    </MotionConfig>
  );
}

'use client';

import React from 'react';
import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '@/components/ui/tooltip';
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
              <TooltipProvider delay={260}>{children}</TooltipProvider>
            </RideMateStoreProvider>
          </AnalyticsProvider>
        </ToastProvider>
      </ThemeLocaleProvider>
    </MotionConfig>
  );
}

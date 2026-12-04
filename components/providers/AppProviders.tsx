'use client';

import React from 'react';
import { MotionConfig } from 'motion/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeLocaleProvider } from './ThemeLocaleProvider';
import { ToastProvider } from './ToastProvider';
import { AnalyticsProvider } from './AnalyticsProvider';
import { RideMateStoreProvider } from './RideMateStoreProvider';
import { RouteTransitionProvider } from '@/components/layout/RouteTransitionProvider';

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeLocaleProvider>
        <ToastProvider>
          <AnalyticsProvider>
            <RideMateStoreProvider>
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

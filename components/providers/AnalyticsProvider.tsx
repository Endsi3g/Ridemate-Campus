'use client';

import React, { createContext, useCallback, useContext, useState } from 'react';
import type { AnalyticsEvent, AnalyticsEventName } from '@/lib/analytics/events';

interface AnalyticsContextValue {
  events: AnalyticsEvent[];
  track: (
    name: AnalyticsEventName,
    props?: Record<string, string | number | boolean | null | undefined>
  ) => void;
  clearEvents: () => void;
}

const AnalyticsContext = createContext<AnalyticsContextValue | null>(null);

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);

  const track = useCallback(
    (
      name: AnalyticsEventName,
      props?: Record<string, string | number | boolean | null | undefined>
    ) => {
      const evt: AnalyticsEvent = {
        id: `an-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        timestamp: new Date().toISOString(),
        props,
      };
      setEvents((prev) => [evt, ...prev].slice(0, 80));
    },
    []
  );

  const clearEvents = useCallback(() => setEvents([]), []);

  return (
    <AnalyticsContext.Provider value={{ events, track, clearEvents }}>
      {children}
    </AnalyticsContext.Provider>
  );
}

export function useAnalytics(): AnalyticsContextValue {
  const ctx = useContext(AnalyticsContext);
  if (!ctx) {
    throw new Error('useAnalytics must be used inside AnalyticsProvider');
  }
  return ctx;
}

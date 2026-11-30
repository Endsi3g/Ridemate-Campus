'use client';

import React from 'react';
import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export interface ErrorBannerProps {
  whatHappened: string;
  why?: string;
  whatToDo: string;
  retryLabel?: string;
  onRetry?: () => void;
  isOffline?: boolean;
  className?: string;
}

/**
 * 4-Part Error Formula banner (UX Rule 19):
 * 1) What happened · 2) Why · 3) What the user should do now · 4) Recovery action.
 * Never blames the user and preserves their form input.
 */
export function ErrorBanner({
  whatHappened,
  why,
  whatToDo,
  retryLabel,
  onRetry,
  isOffline = false,
  className,
}: ErrorBannerProps) {
  const Icon = isOffline ? WifiOff : AlertCircle;

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col gap-3 rounded-[var(--radius-container)] border border-danger/35 bg-danger/8 p-4 text-left sm:flex-row sm:items-start sm:justify-between',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <Icon
          className="mt-0.5 h-5 w-5 shrink-0 text-danger"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-ink">{whatHappened}</p>
          {why && <p className="text-ink-soft">{why}</p>}
          <p className="text-ink">{whatToDo}</p>
        </div>
      </div>

      {onRetry && retryLabel && (
        <Button
          variant="outline"
          size="compact"
          onClick={onRetry}
          className="shrink-0 self-start sm:self-center"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

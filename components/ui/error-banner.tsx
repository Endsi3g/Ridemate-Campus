'use client';

import React from 'react';
import { motion } from 'motion/react';
import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from './alert';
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
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
    >
      <Alert
        variant="destructive"
        className={cn(
          'flex flex-col gap-3 rounded-[var(--radius-container)] border-danger/35 bg-danger/8 p-4 text-left text-ink sm:flex-row sm:items-start sm:justify-between',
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
            <AlertTitle className="font-semibold text-ink">
              {whatHappened}
            </AlertTitle>
            <AlertDescription className="space-y-1 text-ink-soft">
              {why && <p className="mb-0!">{why}</p>}
              <p className="mb-0! text-ink">{whatToDo}</p>
            </AlertDescription>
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
      </Alert>
    </motion.div>
  );
}

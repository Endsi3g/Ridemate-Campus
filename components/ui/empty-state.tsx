'use client';

import React from 'react';
import {
  AlertCircle,
  Compass,
  FilterX,
  Lock,
  SearchX,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export type EmptyStateVariant =
  | 'first-run'
  | 'no-results'
  | 'filtered-out'
  | 'no-permission'
  | 'error';

export interface EmptyStateProps {
  variant: EmptyStateVariant;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  icon?: React.ReactNode;
  className?: string;
}

const VARIANT_ICON = {
  'first-run': Compass,
  'no-results': SearchX,
  'filtered-out': FilterX,
  'no-permission': Lock,
  error: AlertCircle,
} as const;

/**
 * 5-type semantic empty state (UX Rule 20):
 * Distinguishes first-run, no-results, filtered-out, no-permission, and error.
 * Always centers a clear explanation and one obvious next action.
 */
export function EmptyState({
  variant,
  title,
  body,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  icon,
  className,
}: EmptyStateProps) {
  const FallbackIcon = VARIANT_ICON[variant];

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex flex-col items-center justify-center rounded-[var(--radius-container)] border border-border bg-surface px-6 py-12 text-center',
        className
      )}
    >
      <div
        className={cn(
          'flex h-12 w-12 items-center justify-center rounded-[var(--radius-control)]',
          variant === 'error'
            ? 'bg-danger/10 text-danger'
            : 'bg-surface-muted text-ink-soft'
        )}
      >
        {icon ?? (
          <FallbackIcon
            className="h-6 w-6"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
      </div>

      <h3 className="mt-4 font-display text-xl font-semibold text-ink">
        {title}
      </h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
        {body}
      </p>

      {(actionLabel || secondaryActionLabel) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <Button variant="primary" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <Button variant="outline" onClick={onSecondaryAction}>
              {secondaryActionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

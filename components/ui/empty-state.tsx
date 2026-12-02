'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Compass,
  FilterX,
  Lock,
  SearchX,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from './empty';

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
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      <Empty
        role={variant === 'error' ? 'alert' : 'status'}
        className={cn(
          'rounded-[var(--radius-container)] border border-border bg-surface px-6 py-12',
          className
        )}
      >
        <EmptyHeader>
          <EmptyMedia
            variant="icon"
            className={cn(
              'size-12 rounded-[var(--radius-control)]',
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
          </EmptyMedia>

          <EmptyTitle className="font-display text-lg font-semibold text-ink">
            {title}
          </EmptyTitle>
          <EmptyDescription className="max-w-md text-sm leading-relaxed text-ink-soft">
            {body}
          </EmptyDescription>
        </EmptyHeader>

        {(actionLabel || secondaryActionLabel) && (
          <EmptyContent className="flex-row flex-wrap items-center justify-center gap-3">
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
          </EmptyContent>
        )}
      </Empty>
    </motion.div>
  );
}

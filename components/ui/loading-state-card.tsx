'use client';

import React from 'react';
import { motion } from 'motion/react';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

export function LoadingStateCard({
  title = 'Préparation de votre espace',
  description = 'Cela peut prendre quelques secondes…',
  fullHeight = true,
  className,
}: {
  title?: string;
  description?: string;
  fullHeight?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex w-full items-center justify-center px-4',
        fullHeight && 'min-h-[60vh]',
        className
      )}
    >
      <motion.div
        role="status"
        aria-live="polite"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className="w-full max-w-md rounded-[var(--radius-container)] border border-border bg-surface px-8 py-10 text-center"
      >
        <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-border bg-surface-muted/70">
          <Spinner className="size-6 text-brand" aria-hidden="true" />
        </div>
        <p className="mt-4 text-sm font-semibold tracking-tight text-ink">
          {title}
        </p>
        <p className="mt-1.5 text-xs text-ink-soft">{description}</p>
        <div
          aria-hidden="true"
          className="mx-auto mt-5 h-1 w-32 overflow-hidden rounded-full bg-surface-muted"
        >
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '200%' }}
            transition={{
              repeat: Infinity,
              duration: 1.1,
              ease: 'easeInOut',
            }}
            className="h-full w-1/2 rounded-full bg-brand"
          />
        </div>
      </motion.div>
    </div>
  );
}

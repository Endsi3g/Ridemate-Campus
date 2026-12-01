'use client';

import React from 'react';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-[var(--radius-control)] bg-surface-muted motion-reduce:animate-none',
        className
      )}
      {...props}
    />
  );
}

export function RideCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-[var(--radius-container)] border border-border bg-surface p-6"
    >
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <div className="mt-4 space-y-2">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-5 w-2/3" />
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-border pt-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
        <Skeleton className="h-10 w-28" />
      </div>
    </div>
  );
}

export function InboxSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-2 p-4">
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="rounded-[var(--radius-control)] border border-border bg-surface p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-3 w-14" />
          </div>
          <Skeleton className="mt-2 h-3.5 w-3/4" />
          <Skeleton className="mt-2 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function ChatThreadSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4 p-4">
      <div className="flex items-end gap-2">
        <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
        <Skeleton className="h-12 w-56 rounded-2xl" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-44 rounded-2xl" />
      </div>
      <div className="flex items-end gap-2">
        <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
        <Skeleton className="h-16 w-64 rounded-2xl" />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-12 w-52 rounded-2xl" />
      </div>
    </div>
  );
}

export function MapSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex items-center justify-center rounded-[var(--radius-container)] border border-border bg-surface-muted/40',
        className
      )}
    >
      <Spinner className="size-5 text-brand" />
    </div>
  );
}

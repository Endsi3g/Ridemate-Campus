import React from 'react';
import { LoadingStateCard } from '@/components/ui/loading-state-card';
import {
  ChatThreadSkeleton,
  InboxSkeleton,
  MapSkeleton,
  RideCardSkeleton,
  Skeleton,
} from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';

export function PageLoader() {
  return <LoadingStateCard />;
}

export function OffersPageSkeleton() {
  return (
    <div className="w-full space-y-4 px-4 py-4 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Spinner className="size-5 text-brand" aria-hidden="true" />
      </div>

      <div className="rounded-[var(--radius-container)] border border-border bg-surface p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <Skeleton className="h-10 md:col-span-4" />
          <Skeleton className="h-10 md:col-span-1" />
          <Skeleton className="h-10 md:col-span-4" />
          <Skeleton className="h-10 md:col-span-3" />
        </div>
        <div className="mt-3 flex gap-2 border-t border-border pt-3">
          <Skeleton className="h-8 w-28 rounded-full" />
          <Skeleton className="h-8 w-32 rounded-full" />
          <Skeleton className="h-8 w-28 rounded-full" />
          <Skeleton className="h-8 w-36 rounded-full" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7 xl:col-span-6">
          <RideCardSkeleton />
          <RideCardSkeleton />
          <RideCardSkeleton />
        </div>
        <div className="hidden lg:col-span-5 lg:block xl:col-span-6">
          <MapSkeleton className="h-[460px] lg:h-[calc(100dvh-13rem)]" />
        </div>
      </div>
    </div>
  );
}

export function MessagesPageSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 w-full overflow-hidden bg-bg">
      <div className="w-full shrink-0 border-r border-border bg-surface lg:w-80 xl:w-[340px]">
        <InboxSkeleton />
      </div>
      <div className="hidden flex-1 flex-col bg-bg lg:flex">
        <div className="flex h-14 items-center justify-between border-b border-border bg-surface px-4">
          <Skeleton className="h-5 w-44" />
          <Spinner className="size-4 text-brand" aria-hidden="true" />
        </div>
        <div className="flex-1 p-5">
          <ChatThreadSkeleton />
        </div>
      </div>
    </div>
  );
}

export function PlannerPageSkeleton() {
  return (
    <div className="w-full space-y-4 px-4 py-4 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <Spinner className="size-5 text-brand" aria-hidden="true" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <Skeleton className="h-52 w-full rounded-[var(--radius-container)]" />
          <Skeleton className="h-28 w-full rounded-[var(--radius-container)]" />
        </div>
        <div className="lg:col-span-7">
          <MapSkeleton className="h-[440px] lg:h-[520px]" />
        </div>
      </div>
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-36" />
        <Spinner className="size-5 text-brand" aria-hidden="true" />
      </div>
      <Skeleton className="h-9 w-3/4" />
      <MapSkeleton className="h-[320px]" />
      <Skeleton className="h-32 w-full rounded-[var(--radius-container)]" />
    </div>
  );
}

export function GridPageSkeleton() {
  return (
    <div className="w-full space-y-5 px-4 py-5 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Spinner className="size-5 text-brand" aria-hidden="true" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Skeleton className="h-20 rounded-[var(--radius-container)]" />
        <Skeleton className="h-20 rounded-[var(--radius-container)]" />
        <Skeleton className="h-20 rounded-[var(--radius-container)]" />
        <Skeleton className="h-20 rounded-[var(--radius-container)]" />
      </div>
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <RideCardSkeleton />
        <RideCardSkeleton />
        <RideCardSkeleton />
        <RideCardSkeleton />
      </div>
    </div>
  );
}

export function FormPageSkeleton() {
  return (
    <div className="mx-auto max-w-[720px] space-y-6 px-4 py-10 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Spinner className="size-5 text-brand" aria-hidden="true" />
      </div>
      <Skeleton className="h-28 w-full rounded-[var(--radius-container)]" />
      <Skeleton className="h-44 w-full rounded-[var(--radius-container)]" />
      <Skeleton className="h-12 w-40 rounded-[var(--radius-control)]" />
    </div>
  );
}

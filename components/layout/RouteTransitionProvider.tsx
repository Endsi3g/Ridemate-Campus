'use client';

import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { Spinner } from '@/components/ui/spinner';

type TransitionPhase = 'idle' | 'loading' | 'completing';

interface RouteTransitionContextValue {
  isNavigating: boolean;
  pendingHref: string | null;
  startNavigation: (href?: string) => void;
}

const RouteTransitionContext = createContext<RouteTransitionContextValue>({
  isNavigating: false,
  pendingHref: null,
  startNavigation: () => {},
});

function RouteWatcher({ onRouteSettled }: { onRouteSettled: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const isFirstRef = useRef(true);

  useEffect(() => {
    if (isFirstRef.current) {
      isFirstRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      onRouteSettled();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [routeKey, onRouteSettled]);

  return null;
}

export function RouteTransitionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useThemeLocale();
  const [state, setState] = useState<{
    phase: TransitionPhase;
    pendingHref: string | null;
  }>({
    phase: 'idle',
    pendingHref: null,
  });

  const completeTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (completeTimerRef.current !== null) {
      window.clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const startNavigation = useCallback(
    (href?: string) => {
      clearTimers();
      setState({
        phase: 'loading',
        pendingHref: href ?? null,
      });
      safetyTimerRef.current = window.setTimeout(() => {
        setState({ phase: 'idle', pendingHref: null });
      }, 6000);
    },
    [clearTimers]
  );

  const completeNavigation = useCallback(() => {
    clearTimers();
    setState((prev) => {
      if (prev.phase !== 'loading') {
        return prev;
      }
      return { phase: 'completing', pendingHref: prev.pendingHref };
    });
    completeTimerRef.current = window.setTimeout(() => {
      setState({ phase: 'idle', pendingHref: null });
    }, 180);
  }, [clearTimers]);

  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as Element | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute('download')) return;
      const targetAttr = anchor.getAttribute('target');
      if (targetAttr && targetAttr !== '_self') return;

      const rawHref = anchor.getAttribute('href');
      if (!rawHref || !rawHref.startsWith('/') || rawHref.startsWith('//')) {
        return;
      }

      try {
        const nextUrl = new URL(rawHref, window.location.origin);
        if (nextUrl.origin !== window.location.origin) return;
        const currentKey = `${window.location.pathname}${window.location.search}`;
        const nextKey = `${nextUrl.pathname}${nextUrl.search}`;
        if (currentKey === nextKey) return;
        startNavigation(nextUrl.pathname);
      } catch {
        // Ignore invalid URL strings
      }
    };

    document.addEventListener('click', handleDocumentClick, true);
    return () => {
      document.removeEventListener('click', handleDocumentClick, true);
      clearTimers();
    };
  }, [startNavigation, clearTimers]);

  const value = useMemo<RouteTransitionContextValue>(
    () => ({
      isNavigating: state.phase === 'loading',
      pendingHref: state.pendingHref,
      startNavigation,
    }),
    [state.phase, state.pendingHref, startNavigation]
  );

  return (
    <RouteTransitionContext.Provider value={value}>
      <Suspense fallback={null}>
        <RouteWatcher onRouteSettled={completeNavigation} />
      </Suspense>

      {state.phase !== 'idle' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2.5px] overflow-hidden bg-transparent"
        >
          <motion.div
            key={state.pendingHref ?? 'route-bar'}
            initial={{ width: '8%', opacity: 1 }}
            animate={
              state.phase === 'completing'
                ? { width: '100%', opacity: 0 }
                : { width: '78%', opacity: 1 }
            }
            transition={{
              width: {
                duration: state.phase === 'completing' ? 0.16 : 0.28,
                ease: 'easeOut',
              },
              opacity: {
                duration: 0.16,
                delay: state.phase === 'completing' ? 0.04 : 0,
              },
            }}
            className="h-full bg-brand"
          />
        </div>
      )}

      <AnimatePresence>
        {state.phase === 'loading' && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="pointer-events-none fixed bottom-20 right-4 z-[70] inline-flex items-center gap-2 rounded-full border border-border bg-surface/95 px-3 py-1.5 text-xs font-medium text-ink shadow-[var(--shadow-elevated)] backdrop-blur-sm md:bottom-5 md:right-5"
          >
            <Spinner className="size-3.5 text-brand" aria-hidden="true" />
            <span>{t.common.loading}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {children}
    </RouteTransitionContext.Provider>
  );
}

export function useRouteTransition() {
  return useContext(RouteTransitionContext);
}

function notifyNavigationIfChanged(
  href: string,
  startNavigation: (path?: string) => void
) {
  if (typeof window === 'undefined' || !href.startsWith('/') || href.startsWith('//')) {
    return;
  }
  try {
    const nextUrl = new URL(href, window.location.origin);
    if (nextUrl.origin !== window.location.origin) return;
    const currentKey = `${window.location.pathname}${window.location.search}`;
    const nextKey = `${nextUrl.pathname}${nextUrl.search}`;
    if (currentKey !== nextKey) {
      startNavigation(nextUrl.pathname);
    }
  } catch {
    // Ignore malformed URLs
  }
}

export function useAppRouter() {
  const router = useRouter();
  const { startNavigation } = useRouteTransition();

  return useMemo(
    () => ({
      ...router,
      push: (href: string, options?: Parameters<typeof router.push>[1]) => {
        notifyNavigationIfChanged(href, startNavigation);
        router.push(href, options);
      },
      replace: (href: string, options?: Parameters<typeof router.replace>[1]) => {
        notifyNavigationIfChanged(href, startNavigation);
        router.replace(href, options);
      },
    }),
    [router, startNavigation]
  );
}

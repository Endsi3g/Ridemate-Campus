'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastInput {
  message: string;
  variant?: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  pushToast: (input: ToastInput | string) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (input: ToastInput | string) => {
      const normalized: ToastInput =
        typeof input === 'string' ? { message: input } : input;
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const item: ToastItem = {
        ...normalized,
        id,
        variant: normalized.variant ?? 'info',
      };
      setToasts((prev) => [item, ...prev].slice(0, 3));
      const ms = normalized.durationMs ?? (normalized.onAction ? 6000 : 4200);
      const timer = setTimeout(() => dismissToast(id), ms);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <div
        role="region"
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 md:bottom-6"
      >
        <AnimatePresence initial={false} mode="popLayout">
          {toasts.map((toast) => {
            const Icon =
              toast.variant === 'success'
                ? CheckCircle2
                : toast.variant === 'error'
                  ? AlertCircle
                  : toast.variant === 'warning'
                    ? AlertTriangle
                    : Info;

            const accentIconClass =
              toast.variant === 'success'
                ? 'text-success'
                : toast.variant === 'error'
                  ? 'text-danger'
                  : toast.variant === 'warning'
                    ? 'text-warning'
                    : 'text-brand';

            return (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                role={toast.variant === 'error' ? 'alert' : 'status'}
                className={cn(
                  'pointer-events-auto flex items-center gap-3 rounded-[var(--radius-container)] border border-border bg-surface px-4 py-3 text-sm text-ink shadow-[var(--shadow-elevated)]'
                )}
              >
                <motion.span
                  initial={{ scale: 0.7 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 26 }}
                  className="inline-flex shrink-0"
                >
                  <Icon
                    className={cn('h-5 w-5 shrink-0', accentIconClass)}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </motion.span>
                <p className="min-w-0 flex-1 leading-snug text-ink">
                  {toast.message}
                </p>
                {toast.actionLabel && toast.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.onAction?.();
                      dismissToast(toast.id);
                    }}
                    className="shrink-0 rounded-[var(--radius-control)] px-2 py-1 text-sm font-semibold text-brand transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    {toast.actionLabel}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Close notification"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}

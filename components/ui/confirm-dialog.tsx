'use client';

import React from 'react';
import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from './button';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void | Promise<void>;
  destructive?: boolean;
  loading?: boolean;
}

/**
 * Accessible confirmation dialog (UX Rule 18 — 4-criteria Confirmation Rule):
 * Used strictly for destructive, irreversible, or multi-user consequential actions.
 * Provides focus trap, Escape dismiss, explicit consequence copy, and safe spacing.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  destructive = true,
  loading = false,
}: ConfirmDialogProps) {
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] transition-opacity duration-200" />
        <BaseDialog.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-container)] border border-border bg-surface p-6 text-ink shadow-[var(--shadow-elevated)] focus:outline-none">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {destructive && (
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-danger/10 text-danger">
                  <AlertTriangle
                    className="h-5 w-5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              )}
              <div>
                <BaseDialog.Title className="font-display text-xl font-semibold text-ink">
                  {title}
                </BaseDialog.Title>
                <BaseDialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
                  {description}
                </BaseDialog.Description>
              </div>
            </div>
            <BaseDialog.Close
              aria-label={cancelLabel}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-soft transition-colors duration-150 hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </BaseDialog.Close>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <BaseDialog.Close
              render={
                <Button variant="outline" disabled={loading}>
                  {cancelLabel}
                </Button>
              }
            />
            <Button
              variant={destructive ? 'destructive' : 'primary'}
              loading={loading}
              onClick={() => void onConfirm()}
            >
              {confirmLabel}
            </Button>
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

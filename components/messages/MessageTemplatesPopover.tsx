'use client';

import React, { useState } from 'react';
import { MessageSquareText, Send } from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { Tooltip } from '@/components/Tooltip';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';

interface MessageTemplatesPopoverProps {
  isDriver: boolean;
  vehicleLabel: string;
  disabled?: boolean;
  onInsert: (text: string) => void;
  onSendNow: (text: string) => void;
}

export function MessageTemplatesPopover({
  isDriver,
  vehicleLabel,
  disabled = false,
  onInsert,
  onSendNow,
}: MessageTemplatesPopoverProps) {
  const { t } = useThemeLocale();
  const [open, setOpen] = useState(false);

  const groups = t.messages.templatesByRole(isDriver, vehicleLabel);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip content={t.messages.templatesButton} side="top">
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="compact"
              disabled={disabled}
              aria-expanded={open}
              aria-label={t.messages.templatesButton}
              className="h-11 w-11 shrink-0 gap-1.5 rounded-[var(--radius-control)] border-border bg-bg p-0 text-xs sm:h-10 sm:w-auto sm:px-3"
            >
              <MessageSquareText
                className="h-4 w-4 text-brand sm:h-3.5 sm:w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{t.messages.templatesButton}</span>
            </Button>
          }
        />
      </Tooltip>

      <PopoverContent align="start" side="top" className="w-[340px] max-w-[calc(100vw-2rem)] p-0 sm:w-[390px]">
        <div className="border-b border-border px-3.5 py-2.5">
          <p className="text-xs font-semibold text-ink">
            {t.messages.templatesTitle}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-soft">
            {t.messages.templatesHint}
          </p>
        </div>

        <ScrollArea className="max-h-72">
          <div className="space-y-3 p-2.5">
            {groups.map((group) => (
              <div key={group.category} className="space-y-1">
                <p className="px-2 text-[11px] font-semibold tracking-[0.04em] text-ink-soft uppercase">
                  {t.messages.templateCategories[group.category]}
                </p>
                <ul className="space-y-1">
                  {group.items.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-1 rounded-[var(--radius-control)] border border-transparent bg-bg/60 p-1 transition-colors duration-150 hover:border-border hover:bg-surface-muted/70"
                    >
                      <Tooltip content={t.messages.insertTemplateTooltip} side="top">
                        <button
                          type="button"
                          onClick={() => {
                            onInsert(item);
                            setOpen(false);
                          }}
                          className="min-w-0 flex-1 rounded px-2 py-1.5 text-left text-xs leading-snug text-ink transition-[transform,color] duration-150 hover:text-brand active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {item}
                        </button>
                      </Tooltip>

                      <Tooltip content={t.messages.sendNowTooltip} side="top">
                        <button
                          type="button"
                          aria-label={`${t.messages.sendNowTooltip}: ${item}`}
                          onClick={() => {
                            onSendNow(item);
                            setOpen(false);
                          }}
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[calc(var(--radius-control)-4px)] bg-brand/10 text-brand transition-[transform,background-color,color] duration-150 hover:bg-brand hover:text-brand-fg active:scale-[0.92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Send
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                      </Tooltip>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

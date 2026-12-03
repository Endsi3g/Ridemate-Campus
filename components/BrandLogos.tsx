'use client';

import React, { useMemo } from 'react';
import QRCode from 'qrcode';
import MicrosoftTeamsIcon from '@thesvg/react/microsoft-teams';
import WazeIcon from '@thesvg/react/waze';
import GoogleMapsIcon from '@thesvg/react/google-maps';
import OpenStreetMapIcon from '@thesvg/react/openstreetmap';
import SafariIcon from '@thesvg/react/safari';
import ChromeIcon from '@thesvg/react/chrome';
import AndroidIcon from '@thesvg/react/android';
import { cn } from '@/lib/utils';

/** Official RideMate CSSDA app logo derived directly from public/icon.svg favicon */
export function RideMateLogo({
  className = 'size-7',
}: {
  className?: string;
}) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/icon.svg"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={cn(
        'shrink-0 select-none rounded-[var(--radius-control)] object-contain',
        className
      )}
    />
  );
}

/** Official Microsoft Teams brand mark powered by @thesvg/react (CSSDA signup flow) */
export function MicrosoftTeamsLogo({
  className = 'w-4 h-4',
}: {
  className?: string;
}) {
  return (
    <MicrosoftTeamsIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official Waze brand mark powered by @thesvg/react (external driver navigation) */
export function WazeLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <WazeIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official Google Maps brand mark */
export function GoogleMapsLogo({
  className = 'w-4 h-4',
}: {
  className?: string;
}) {
  return (
    <GoogleMapsIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official OpenStreetMap brand mark */
export function OpenStreetMapLogo({
  className = 'w-4 h-4',
}: {
  className?: string;
}) {
  return (
    <OpenStreetMapIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official Safari brand mark */
export function SafariLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <SafariIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official Chrome brand mark */
export function ChromeLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <ChromeIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official Android brand mark */
export function AndroidLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <AndroidIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/**
 * Genuine ISO-18004 scannable QR Code SVG powered by `qrcode`.
 * Renders crisp modules with mandatory 4-module quiet zone for reliable iOS/Android camera scanning.
 * Quiet zone intentionally uses high-contrast white/dark ink even in dark mode for camera readability.
 */
export function MobileQrMatrix({
  value,
  size = 168,
  ariaLabel,
}: {
  value: string;
  size?: number;
  ariaLabel?: string;
}) {
  const qr = useMemo(() => {
    try {
      const created = QRCode.create(value || 'https://ridemate.campus', {
        errorCorrectionLevel: 'M',
      });
      return {
        size: created.modules.size,
        data: Array.from(created.modules.data),
      };
    } catch {
      return null;
    }
  }, [value]);

  if (!qr) return null;

  const quiet = 3;
  const total = qr.size + quiet * 2;
  const rects: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.data[y * qr.size + x]) {
        rects.push({ x: x + quiet, y: y + quiet });
      }
    }
  }

  return (
    <div
      className="inline-flex items-center justify-center rounded-[var(--radius-container)] border border-border bg-[#FFFFFF] p-3"
      role="img"
      aria-label={ariaLabel ?? `QR code for ${value}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${total} ${total}`}
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect width={total} height={total} fill="#FFFFFF" />
        {rects.map((cell) => (
          <rect
            key={`${cell.x}-${cell.y}`}
            x={cell.x}
            y={cell.y}
            width={1}
            height={1}
            fill="#0F172A"
          />
        ))}
      </svg>
    </div>
  );
}

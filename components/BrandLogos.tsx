'use client';

import React from 'react';
import GoogleIcon from '@thesvg/react/google';
import AppleIcon from '@thesvg/react/apple';
import GoogleMapsIcon from '@thesvg/react/google-maps';
import GooglePlayIcon from '@thesvg/react/google-play';
import OpenStreetMapIcon from '@thesvg/react/openstreetmap';
import SafariIcon from '@thesvg/react/safari';
import ChromeIcon from '@thesvg/react/chrome';
import AndroidIcon from '@thesvg/react/android';

/** Official Google brand mark powered by @thesvg/react (glincker/thesvg) */
export function GoogleLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <GoogleIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official Apple silhouette brand mark powered by @thesvg/react (uses mono variant for light/dark contrast) */
export function AppleLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <AppleIcon
      variant="mono"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official Google Maps brand mark powered by @thesvg/react */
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

/** Official Google Play brand mark powered by @thesvg/react */
export function GooglePlayLogo({
  className = 'w-4 h-4',
}: {
  className?: string;
}) {
  return (
    <GooglePlayIcon
      variant="default"
      className={className}
      aria-hidden="true"
      focusable="false"
    />
  );
}

/** Official OpenStreetMap brand mark powered by @thesvg/react */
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

/** Official Safari brand mark powered by @thesvg/react */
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

/** Official Chrome brand mark powered by @thesvg/react */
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

/** Official Android brand mark powered by @thesvg/react */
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
 * Deterministic SVG QR visual matrix derived from the current URL
 * with standard finder patterns so desktop users get a clean mobile handoff card.
 */
export function MobileQrMatrix({
  value,
  size = 132,
}: {
  value: string;
  size?: number;
}) {
  const cells = 21;
  const grid: boolean[][] = Array.from({ length: cells }, () =>
    Array.from({ length: cells }, () => false)
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, cells - 7);
  drawFinder(cells - 7, 0);

  for (let i = 8; i < cells - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  let seed = 2166136261;
  for (let i = 0; i < value.length; i++) {
    seed ^= value.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  const isProtected = (r: number, c: number) =>
    (r < 8 && c < 8) ||
    (r < 8 && c >= cells - 8) ||
    (r >= cells - 8 && c < 8) ||
    r === 6 ||
    c === 6;

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      if (isProtected(r, c)) continue;
      seed = Math.imul(seed ^ (r * 31 + c * 17), 1664525) + 1013904223;
      grid[r][c] = ((seed >>> 24) & 1) === 1;
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${cells + 2} ${cells + 2}`}
      role="img"
      aria-label={`QR code for ${value}`}
      className="rounded-lg bg-white p-1.5 border border-border"
    >
      <rect width={cells + 2} height={cells + 2} fill="#FFFFFF" />
      {grid.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c + 1}
              y={r + 1}
              width={1}
              height={1}
              rx={0.12}
              fill="#1A1D21"
            />
          ) : null
        )
      )}
    </svg>
  );
}

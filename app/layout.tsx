import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Source_Serif_4 } from 'next/font/google';
import './globals.css';
import { cn } from '@/lib/utils';
import { AppProviders } from '@/components/providers/AppProviders';
import { AppShell } from '@/components/layout/AppShell';
import { CHUNK_RECOVERY_INIT_SCRIPT } from '@/lib/chunk-recovery';
import { getPublicAppUrl } from '@/src/lib/env';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

const sourceSerif4 = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-serif',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#2563EB',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL(getPublicAppUrl()),
  title: {
    default: 'RideMate CSSDA — Covoiturage du Centre de services scolaire des Affluents',
    template: '%s · RideMate CSSDA',
  },
  description:
    'Covoiturage réservé aux élèves et au personnel du CSSDA (CFP des Riverains, CFP des Moulins, centres d’adultes et écoles secondaires).',
  alternates: {
    canonical: '/',
    languages: {
      'fr-CA': '/',
      'en-CA': '/',
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'RideMate CSSDA',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'RideMate CSSDA — Covoiturage du CSSDA',
    description:
      'Partagez vos trajets gratuitement entre les 20 établissements du Centre de services scolaire des Affluents.',
    type: 'website',
    locale: 'fr_CA',
    siteName: 'RideMate CSSDA',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'RideMate CSSDA — Covoiturage gratuit du Centre de services scolaire des Affluents',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'RideMate CSSDA — Covoiturage du CSSDA',
    description:
      'Covoiturage 100 % gratuit réservé au réseau CSSDA (Lanaudière-Sud).',
    images: ['/og-image.png'],
  },
};

/**
 * Tiny synchronous pre-paint script preventing light/dark FOUC; defaults strictly to light mode.
 */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('ridemate_theme_v2');if(t==='dark'){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}var l=localStorage.getItem('ridemate_locale');if(l==='en'||l==='fr'){document.documentElement.lang=l;}}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={cn(
        inter.variable,
        jetbrainsMono.variable,
        sourceSerif4.variable,
        'font-sans'
      )}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: CHUNK_RECOVERY_INIT_SCRIPT }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-dvh bg-bg text-ink font-sans antialiased transition-colors duration-200 selection:bg-brand/15 selection:text-brand"
      >
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import { Fraunces, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { cn } from '@/lib/utils';
import { AppProviders } from '@/components/providers/AppProviders';
import { AppShell } from '@/components/layout/AppShell';
import { getPublicAppUrl } from '@/src/lib/env';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
  display: 'swap',
});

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

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#C2410C' },
    { media: '(prefers-color-scheme: dark)', color: '#121417' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(getPublicAppUrl()),
  title: {
    default: 'RideMate Campus — Covoiturage étudiant gratuit et vérifié',
    template: '%s · RideMate Campus',
  },
  description:
    'Covoiturage gratuit, bilingue et sans commission entre étudiants d’universités et de cégeps du Québec — réservations confirmées, carte interactive et conformité Loi 25.',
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
    title: 'RideMate',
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
    title: 'RideMate Campus — Covoiturage étudiant gratuit et vérifié',
    description:
      'Trouvez ou partagez un trajet vers le campus entre étudiants vérifiés du Québec, sans frais ni commission.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'RideMate Campus',
    description:
      'Covoiturage simple, sûr et gratuit entre étudiants du Québec.',
  },
};

/**
 * Tiny synchronous pre-paint script preventing light/dark FOUC and honoring prefers-color-scheme.
 */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('ridemate_theme');var d=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');}var l=localStorage.getItem('ridemate_locale');if(l==='en'||l==='fr'){document.documentElement.lang=l;}}catch(e){}})();`;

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
        fraunces.variable,
        inter.variable,
        jetbrainsMono.variable,
        'font-sans'
      )}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-bg text-ink font-sans antialiased transition-colors duration-200 selection:bg-brand/15 selection:text-brand"
      >
        <AppProviders>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from 'next';
import { Fraunces, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { cn } from '@/lib/utils';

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
    { media: '(prefers-color-scheme: light)', color: '#0F5F5C' },
    { media: '(prefers-color-scheme: dark)', color: '#121417' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'RideMate Campus — Covoiturage étudiant gratuit et vérifié',
  description:
    "Application gratuite et bilingue de covoiturage entre étudiants d'un même campus — publication d'offres, filtres, messagerie intégrée, sécurité et carte interactive.",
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
      "Trouvez ou partagez un trajet vers le campus entre étudiants vérifiés, sans frais ni paiement dans l'application.",
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'RideMate Campus',
    description:
      'Covoiturage simple, sûr et gratuit entre étudiants du même campus.',
  },
};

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
      <body
        suppressHydrationWarning
        className="min-h-screen bg-bg text-ink font-sans antialiased transition-colors duration-300 selection:bg-brand/15 selection:text-brand"
      >
        {children}
      </body>
    </html>
  );
}

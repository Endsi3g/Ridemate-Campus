'use client';

import React from 'react';

/**
 * Standalone root error boundary catching crashes inside RootLayout or Providers.
 * Must render its own <html> and <body> with zero external context dependencies.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          backgroundColor: '#FAF7F2',
          color: '#1A1D21',
          fontFamily:
            'Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        }}
      >
        <main
          role="alert"
          style={{
            maxWidth: '520px',
            width: '100%',
            backgroundColor: '#FFFFFF',
            border: '1px solid #E4E0D8',
            borderRadius: '16px',
            padding: '32px',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '12px',
              fontWeight: 600,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#C2410C',
            }}
          >
            RideMate Campus
          </p>
          <h1
            style={{
              margin: '12px 0 8px',
              fontSize: '28px',
              lineHeight: 1.2,
              fontWeight: 700,
            }}
          >
            Une erreur critique est survenue / Critical error
          </h1>
          <p
            style={{
              margin: '0 0 24px',
              fontSize: '16px',
              lineHeight: 1.6,
              color: '#5B6470',
            }}
          >
            L’application a rencontré une interruption inattendue. Vos données
            locales demeurent intactes — essayez de recharger l’écran.
          </p>
          {error?.digest ? (
            <p
              style={{
                margin: '0 0 20px',
                fontSize: '12px',
                fontFamily: 'monospace',
                color: '#5B6470',
              }}
            >
              Ref: {error.digest}
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                minHeight: '44px',
                padding: '0 20px',
                borderRadius: '12px',
                border: 'none',
                backgroundColor: '#C2410C',
                color: '#FFFFFF',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Réessayer / Try again
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') window.location.href = '/';
              }}
              style={{
                minHeight: '44px',
                padding: '0 20px',
                borderRadius: '12px',
                border: '1px solid #E4E0D8',
                backgroundColor: '#FFFFFF',
                color: '#1A1D21',
                fontSize: '14px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Retour à l’accueil / Home
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}

'use client';

import React, { useEffect } from 'react';
import {
  attemptStaleAssetReload,
  isStaleAssetError,
} from '@/lib/chunk-recovery';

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
  const staleChunk = isStaleAssetError(error);

  useEffect(() => {
    if (staleChunk) {
      attemptStaleAssetReload();
    }
  }, [staleChunk]);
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
          backgroundColor: '#F7F8FA',
          color: '#0F172A',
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
            border: '1px solid #E2E5EB',
            borderRadius: '8px',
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
              color: '#2563EB',
            }}
          >
            RideMate CSSDA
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
              color: '#5B6577',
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
                color: '#5B6577',
              }}
            >
              Ref: {error.digest}
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                if (staleChunk && typeof window !== 'undefined') {
                  window.location.reload();
                  return;
                }
                reset();
              }}
              style={{
                minHeight: '44px',
                padding: '0 20px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#2563EB',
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
                borderRadius: '6px',
                border: '1px solid #E2E5EB',
                backgroundColor: '#FFFFFF',
                color: '#0F172A',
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

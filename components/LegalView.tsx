'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function LegalView() {
  const searchParams = useSearchParams();
  const { t, locale } = useThemeLocale();
  const tabParam =
    searchParams.get('tab') === 'privacy' ? 'privacy' : 'terms';
  const [override, setOverride] = useState<{
    param: 'terms' | 'privacy';
    value: 'terms' | 'privacy';
  } | null>(null);
  const tab = override?.param === tabParam ? override.value : tabParam;
  const setTab = (value: 'terms' | 'privacy') =>
    setOverride({ param: tabParam, value });

  return (
    <div className="mx-auto max-w-[720px] px-4 py-10 sm:px-6 lg:py-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/offers"
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.legal.backToApp}
        </Link>

        <Button
          variant="outline"
          size="compact"
          onClick={() => typeof window !== 'undefined' && window.print()}
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          {t.legal.printButton}
        </Button>
      </div>

      {/* Terms <-> Privacy Tab Switcher */}
      <div
        role="tablist"
        className="mt-6 grid grid-cols-2 gap-2 rounded-[var(--radius-control)] border border-border bg-surface p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'terms'}
          onClick={() => setTab('terms')}
          className={cn(
            'min-h-[44px] rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors duration-150',
            tab === 'terms'
              ? 'bg-brand text-brand-fg'
              : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
          )}
        >
          {t.legal.termsTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'privacy'}
          onClick={() => setTab('privacy')}
          className={cn(
            'min-h-[44px] rounded-[var(--radius-control)] px-3 text-sm font-medium transition-colors duration-150',
            tab === 'privacy'
              ? 'bg-brand text-brand-fg'
              : 'text-ink-soft hover:bg-surface-muted hover:text-ink'
          )}
        >
          {t.legal.privacyTab}
        </button>
      </div>

      <article role="tabpanel" className="mt-8 space-y-6">
        <header className="space-y-2 border-b border-border pb-6">
          <h1 className="font-display text-3xl font-bold text-ink">
            {tab === 'terms' ? t.legal.termsTitle : t.legal.privacyTitle}
          </h1>
          <p className="font-mono text-xs text-ink-soft">
            {t.legal.lastUpdated}
          </p>
        </header>

        {tab === 'terms' ? (
          locale === 'fr' ? (
            <div className="prose max-w-none text-ink dark:prose-invert">
              <h2>1. Cadre non lucratif du covoiturage au Québec (SAAQ)</h2>
              <p>
                RideMate Campus est une plateforme gratuite et sans commission destinée exclusivement aux étudiants d’établissements postsecondaires et de centres de formation du Québec. Aucun paiement n’est collecté dans l’application. Tout partage de frais d’essence convenu entre occupants doit demeurer strictement non lucratif conformément aux règles de la SAAQ.
              </p>
              <h2>2. Sécurité, points de rencontre et conduite</h2>
              <p>
                Chaque conducteur demeure pleinement responsable de son permis de conduire valide, de l’état mécanique de son véhicule et de son assurance automobile. Nous recommandons de choisir des points de rencontre publics et éclairés (métro, REM, pavillons universitaires).
              </p>
              <h2>3. Réservations, annulations et modération</h2>
              <p>
                Toute annulation à moins de 2 heures du départ est signalée comme tardive. Les comportements dangereux, sollicitations commerciales ou propos irrespectueux peuvent être signalés via l’outil de sécurité et entraîner une suspension.
              </p>
              <h2>4. Services cartographiques et tiers</h2>
              <p>
                La cartographie utilise OpenStreetMap / OSRM et MapLibre GL. En mode serveur connecté, certains services optionnels peuvent utiliser Google Maps Places, Firebase Auth ou Gemini AI selon leurs conditions respectives (
                <a
                  href="https://maps.google.com/help/terms_maps/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Conditions Google Maps
                </a>
                ).
              </p>
            </div>
          ) : (
            <div className="prose max-w-none text-ink dark:prose-invert">
              <h2>1. Non-Profit Carpooling Framework in Quebec (SAAQ)</h2>
              <p>
                RideMate Campus is a free, commission-free platform built exclusively for university, CÉGEP, and vocational students in Quebec. No payments are processed in the app. Any fuel-cost sharing agreed upon between riders must remain strictly non-profit in compliance with SAAQ guidelines.
              </p>
              <h2>2. Safety, Meeting Points, and Driver Responsibility</h2>
              <p>
                Drivers remain fully responsible for holding a valid license, safe vehicle condition, and personal auto insurance. Riders and drivers should always choose well-lit public meeting locations such as STM metro stations, REM stations, or campus pavilions.
              </p>
              <h2>3. Seat Bookings, Cancellations, and Moderation</h2>
              <p>
                Cancelling less than 2 hours before departure is marked as a late cancellation. Unsafe conduct, commercial solicitation, or harassment can be reported through the safety workflow and may result in account suspension.
              </p>
              <h2>4. Mapping and Third-Party Services</h2>
              <p>
                Mapping relies on OpenStreetMap / OSRM and MapLibre GL. When connected to live backend services, optional integrations may use Google Maps Places, Firebase Auth, or Gemini AI subject to their terms (
                <a
                  href="https://maps.google.com/help/terms_maps/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Google Maps Terms
                </a>
                ).
              </p>
            </div>
          )
        ) : locale === 'fr' ? (
          <div className="prose max-w-none text-ink dark:prose-invert">
            <h2>1. Minimisation et confidentialité des renseignements</h2>
            <p>
              Conformément à la <strong>Loi 25 du Québec</strong>, RideMate Campus ne collecte que les informations strictement nécessaires à la mise en relation étudiante (prénom, établissement, courriel vérifié, préférences de trajet). Votre courriel et vos identifiants techniques ne sont jamais affichés publiquement.
            </p>
            <h2>2. Sous-traitants et stockage</h2>
            <p>
              En mode démonstration frontend, vos données résident exclusivement dans le stockage local de votre navigateur (<code>localStorage</code>). En mode serveur connecté, les services suivants peuvent intervenir : PostgreSQL (hébergement données), Firebase Auth (authentification), OpenStreetMap / OSRM &amp; MapLibre (cartographie), Google Maps Places (vérification optionnelle d’établissement,{' '}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
              >
                Politique de confidentialité Google
              </a>
              ) et Gemini AI (suggestions contextuelles optionnelles).
            </p>
            <h2>3. Vos droits : portabilité et effacement</h2>
            <p>
              Depuis votre page <Link href="/profile">Profil</Link>, vous pouvez télécharger à tout moment une archive JSON complète de vos données personnelles et supprimer définitivement votre compte ainsi que vos annonces actives.
            </p>
            <h2>4. Responsable de la protection des renseignements personnels</h2>
            <p>
              Pour toute question, demande d’accès ou rectification relative à la Loi 25, contactez notre Responsable de la protection des renseignements personnels à l’adresse{' '}
              <a href="mailto:confidentialite@ridemate.campus">
                confidentialite@ridemate.campus
              </a>
              .
            </p>
          </div>
        ) : (
          <div className="prose max-w-none text-ink dark:prose-invert">
            <h2>1. Data Minimization &amp; Privacy by Default</h2>
            <p>
              In accordance with <strong>Quebec Law 25</strong>, RideMate Campus collects only the minimum information needed for student carpooling (first name, institution, verified email, and commute preferences). Your email address and internal identifiers are never exposed publicly.
            </p>
            <h2>2. Subprocessors and Data Storage</h2>
            <p>
              In frontend demo mode, your data stays exclusively inside your browser’s local storage (<code>localStorage</code>). When connected to live backend services, the following providers may process requests: PostgreSQL (database), Firebase Auth (authentication), OpenStreetMap / OSRM &amp; MapLibre (routing and maps), Google Maps Places (optional school verification,{' '}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Privacy Policy
              </a>
              ), and Gemini AI (optional commute tips).
            </p>
            <h2>3. Your Rights: Portability and Erasure</h2>
            <p>
              From your <Link href="/profile">Profile</Link> page, you may export a complete JSON copy of your personal data at any time and permanently delete your account, active ride offers, and personal profile.
            </p>
            <h2>4. Privacy Officer Contact (Quebec Law 25)</h2>
            <p>
              For any privacy inquiry, access request, or correction under Quebec Law 25, contact our designated Privacy Officer at{' '}
              <a href="mailto:confidentialite@ridemate.campus">
                confidentialite@ridemate.campus
              </a>
              .
            </p>
          </div>
        )}
      </article>
    </div>
  );
}

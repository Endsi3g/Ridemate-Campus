'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip } from '@/components/Tooltip';

export function LegalView() {
  const searchParams = useSearchParams();
  const { t, locale } = useThemeLocale();
  const { currentUser } = useRideMateStore();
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
          href={currentUser ? '/' : '/auth'}
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.legal.backToApp}
        </Link>

        <Tooltip content={t.legal.printButton}>
          <Button
            variant="outline"
            size="compact"
            onClick={() => typeof window !== 'undefined' && window.print()}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t.legal.printButton}
          </Button>
        </Tooltip>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => {
          if (v === 'terms' || v === 'privacy') setTab(v);
        }}
        className="mt-6"
      >
        <TabsList className="grid h-11 w-full grid-cols-2 rounded-[var(--radius-control)] bg-surface-muted p-1">
          <TabsTrigger value="terms" className="h-9 text-sm font-medium">
            {t.legal.termsTab}
          </TabsTrigger>
          <TabsTrigger value="privacy" className="h-9 text-sm font-medium">
            {t.legal.privacyTab}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <AnimatePresence mode="wait" initial={false}>
        <motion.article
          key={tab}
          role="tabpanel"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          className="mt-8 space-y-6"
        >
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
              <h2>1. Réseau fermé CSSDA</h2>
              <p>
                RideMate CSSDA est réservé exclusivement aux élèves (
                <code>@ele.cssda.ca</code>, <code>@ele.cssda.gouv.qc.ca</code>)
                et au personnel (<code>@cssda.ca</code>,{' '}
                <code>@cssda.gouv.qc.ca</code>) du Centre de services scolaire
                des Affluents. Il s&apos;agit d&apos;un réseau d&apos;entraide
                sans but lucratif : les trajets ne donnent lieu à aucun
                paiement.
              </p>
              <h2>2. Inscription via Microsoft Teams</h2>
              <p>
                Les demandes d&apos;inscription passent par l&apos;équipe
                Microsoft Teams officielle du CSSDA afin de confirmer
                l&apos;appartenance à un établissement (CFP des Riverains, CFP
                des Moulins, centres d&apos;adultes ou écoles secondaires).
              </p>
              <h2>3. Sécurité, points de rencontre et conduite</h2>
              <p>
                Chaque conducteur demeure responsable de son permis valide, de
                l&apos;état mécanique de son véhicule et de son assurance
                automobile. Privilégiez les points de rencontre publics et
                éclairés (stationnements municipaux, dépose-minute, entrées d&apos;établissement).
              </p>
              <h2>4. Réservations, annulations et modération</h2>
              <p>
                Toute annulation à moins de 2 heures du départ est signalée
                comme tardive. Les comportements dangereux ou toute demande
                d&apos;argent peuvent être signalés et entraîner une suspension.
              </p>
            </div>
          ) : (
            <div className="prose max-w-none text-ink dark:prose-invert">
              <h2>1. Closed CSSDA Network</h2>
              <p>
                RideMate CSSDA is exclusively reserved for students (
                <code>@ele.cssda.ca</code>, <code>@ele.cssda.gouv.qc.ca</code>)
                and staff (<code>@cssda.ca</code>,{' '}
                <code>@cssda.gouv.qc.ca</code>) of the Centre de services
                scolaire des Affluents. It is a non-profit mutual-aid network:
                rides involve no payments.
              </p>
              <h2>2. Registration via Microsoft Teams</h2>
              <p>
                New member registrations go through the official CSSDA Microsoft
                Teams channel to verify affiliation with a CSSDA centre or
                secondary school.
              </p>
              <h2>3. Safety, Meeting Points, and Driver Responsibility</h2>
              <p>
                Drivers remain responsible for holding a valid license, safe
                vehicle condition, and active personal auto insurance. Always
                use well-lit public meeting points (municipal parking lots,
                drop-off zones, school entrances).
              </p>
              <h2>4. Bookings, Cancellations, and Moderation</h2>
              <p>
                Cancelling less than 2 hours before departure is marked late.
                Unsafe behavior or requesting money can be reported and may
                result in suspension.
              </p>
            </div>
          )
        ) : locale === 'fr' ? (
          <div className="prose max-w-none text-ink dark:prose-invert">
            <h2>1. Minimisation des données (Loi 25 du Québec)</h2>
            <p>
              Conformément à la <strong>Loi 25 du Québec</strong>, RideMate
              CSSDA collecte uniquement les renseignements nécessaires à la mise
              en relation (prénom, établissement CSSDA, courriel vérifié,
              préférences de trajet). Votre courriel et votre plaque ne sont
              jamais affichés publiquement.
            </p>
            <h2>2. Stockage et services tiers</h2>
            <p>
              En mode démonstration local, les données restent dans votre
              navigateur (<code>localStorage</code>). En mode serveur connecté,
              la cartographie s&apos;appuie sur OpenStreetMap / OSRM et MapLibre
              GL, sans aucun fournisseur OAuth tiers (ni Apple ni Google).
            </p>
            <h2>3. Portabilité et effacement</h2>
            <p>
              Depuis votre page <Link href="/profile">Profil</Link>, vous pouvez
              exporter une archive JSON complète de vos données ou supprimer
              définitivement votre compte à tout moment.
            </p>
          </div>
        ) : (
          <div className="prose max-w-none text-ink dark:prose-invert">
            <h2>1. Data Minimization (Quebec Law 25)</h2>
            <p>
              Under <strong>Quebec Law 25</strong>, RideMate CSSDA collects only
              the minimum data needed for carpooling (first name, CSSDA
              establishment, verified email, and ride preferences). Your email
              and plate are never displayed publicly.
            </p>
            <h2>2. Storage and Services</h2>
            <p>
              In local demo mode, data stays inside your browser (
              <code>localStorage</code>). In live server mode, mapping uses
              OpenStreetMap / OSRM and MapLibre GL, with zero third-party
              Google or Apple OAuth tracking.
            </p>
            <h2>3. Portability and Erasure</h2>
            <p>
              From your <Link href="/profile">Profile</Link> page, you can
              download a full JSON archive of your data or permanently erase
              your account at any time.
            </p>
          </div>
        )}
        </motion.article>
      </AnimatePresence>
    </div>
  );
}

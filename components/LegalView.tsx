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
              <h2>1. Réseau fermé CSSDA & inscription vérifiée</h2>
              <p>
                RideMate CSSDA est réservé exclusivement aux élèves (
                <code>@ele.cssda.ca</code>, <code>@ele.cssda.gouv.qc.ca</code>)
                et au personnel (<code>@cssda.ca</code>,{' '}
                <code>@cssda.gouv.qc.ca</code>) du Centre de services scolaire
                des Affluents. Les inscriptions se font directement sur{' '}
                <Link href="/auth?mode=signup">/auth</Link> avec vérification par
                code OTP à usage unique et validation d&apos;accès par
                l&apos;administration CSSDA.
              </p>
              <h2>2. Cadre non lucratif SAAQ & Code de la sécurité routière</h2>
              <p>
                Conformément à la réglementation de la <strong>SAAQ</strong> et
                à la <em>Loi sur les transports</em>, RideMate CSSDA interdit
                tout transport rémunéré de personnes ou recherche de profit.
                Aucune commission n&apos;est perçue ; les estimations de partage
                d&apos;essence affichées sont strictement indicatives. Chaque
                conducteur atteste détenir un permis valide, une assurance
                responsabilité civile active, un véhicule sécuritaire et des{' '}
                <strong>pneus d&apos;hiver obligatoires du 1er décembre au 15 mars</strong>{' '}
                (art. 440.1 du Code de la sécurité routière du Québec).
              </p>
              <h2>3. Sécurité, élèves mineurs & signalement</h2>
              <p>
                Privilégiez toujours les points de rencontre publics et éclairés
                (entrées d&apos;établissement, dépose-minute, stationnements
                municipaux). Pour les élèves mineurs des écoles secondaires,
                l&apos;utilisation de la plateforme demeure assujettie à
                l&apos;autorisation des parents ou tuteurs légaux et aux règles de
                l&apos;établissement. En cas d&apos;urgence, composez le{' '}
                <strong>911</strong> ou contactez la sécurité du CSSDA ; tout
                signalement transmis via <Link href="/report">/report</Link> est
                examiné en moins de 24 heures.
              </p>
              <h2>4. Charte de la langue française (Loi 96) & Accessibilité</h2>
              <p>
                Conformément à la <strong>Loi 96</strong>, l&apos;interface
                principale et les mentions officielles sont offertes par défaut en
                français au Québec, avec option bilingue. La plateforme vise la
                conformité <strong>SGQRI 008 / WCAG 2.1 AA</strong> (navigation
                clavier, contrastes élevés, réduction des mouvements).
              </p>
            </div>
          ) : (
            <div className="prose max-w-none text-ink dark:prose-invert">
              <h2>1. Closed CSSDA Network & Verified Sign-Up</h2>
              <p>
                RideMate CSSDA is exclusively reserved for verified students (
                <code>@ele.cssda.ca</code>, <code>@ele.cssda.gouv.qc.ca</code>)
                and staff (<code>@cssda.ca</code>,{' '}
                <code>@cssda.gouv.qc.ca</code>) of the Centre de services
                scolaire des Affluents. Registration happens directly at{' '}
                <Link href="/auth?mode=signup">/auth</Link> via single-use OTP
                code and CSSDA admin approval.
              </p>
              <h2>2. Non-Profit SAAQ & Quebec Highway Safety Code</h2>
              <p>
                Under <strong>Quebec SAAQ</strong> and transport regulations,
                commercial passenger transport and for-profit rides are strictly
                prohibited. Zero commissions are collected; displayed fuel-share
                estimates are purely indicative. Every driver remains solely
                responsible for a valid driver&apos;s license, active personal
                auto insurance, roadworthy vehicle maintenance, and{' '}
                <strong>mandatory winter tires from December 1 to March 15</strong>{' '}
                (s. 440.1 of the Quebec Highway Safety Code).
              </p>
              <h2>3. Safety, Minors & Incident Reporting</h2>
              <p>
                Always use well-lit public meeting points (school drop-off
                zones, municipal parking lots). For minor high-school students,
                participation remains subject to parental/guardian consent and
                school policies. In emergencies call <strong>911</strong> or
                campus security; any safety report via{' '}
                <Link href="/report">/report</Link> is reviewed under 24 hours.
              </p>
              <h2>4. Charter of the French Language (Law 96) & Accessibility</h2>
              <p>
                In compliance with <strong>Quebec Law 96</strong>, the platform
                defaults to French across Quebec with full bilingual support, and
                targets <strong>SGQRI 008 / WCAG 2.1 AA</strong> accessibility
                (keyboard navigation, high contrast, reduced motion).
              </p>
            </div>
          )
        ) : locale === 'fr' ? (
          <div className="prose max-w-none text-ink dark:prose-invert">
            <h2>1. Loi 25 du Québec & Responsable de la protection (RPRP)</h2>
            <p>
              Conformément à la <strong>Loi 25 du Québec</strong>, RideMate
              CSSDA collecte uniquement les renseignements nécessaires à la mise
              en relation (prénom, établissement CSSDA, courriel vérifié, rôle
              et paramètres de véhicule volontaires). Votre courriel et votre
              plaque d&apos;immatriculation complète ne sont jamais exposés
              publiquement (plaque démasquée uniquement à l&apos;approche du
              départ). Le <strong>Responsable de la protection des renseignements personnels (RPRP)</strong>{' '}
              peut être joint via l&apos;administration CSSDA ou la page{' '}
              <Link href="/report">/report</Link> pour toute demande ou avis
              d&apos;incident.
            </p>
            <h2>2. Témoins (cookies), stockage et LCAP (anti-pourriel)</h2>
            <p>
              Seuls des témoins techniques strictement nécessaires à la session
              sécurisée (<code>HttpOnly</code>, <code>SameSite=Lax</code>) et les
              préférences d&apos;affichage locales (<code>localStorage</code>)
              sont utilisés — aucun témoin publicitaire ni courtier de données
              tiers. Conformément à la <strong>LCAP (CASL)</strong>, seuls les
              courriels transactionnels essentiels (codes OTP, réservations) sont
              envoyés ; les alertes de corridor et notifications push exigent un
              consentement explicite révocable en un clic dans{' '}
              <Link href="/profile/privacy">Confidentialité</Link>.
            </p>
            <h2>3. Droits d&apos;accès, de rectification et d&apos;effacement</h2>
            <p>
              Vous pouvez modifier vos informations dans{' '}
              <Link href="/profile">Profil</Link>, régler la visibilité dans{' '}
              <Link href="/profile/privacy">Confidentialité</Link>, et télécharger
              une archive JSON complète ou supprimer définitivement votre compte
              dans <Link href="/profile/data">Accès aux données</Link>.
            </p>
          </div>
        ) : (
          <div className="prose max-w-none text-ink dark:prose-invert">
            <h2>1. Quebec Law 25 & Privacy Officer (RPRP)</h2>
            <p>
              Under <strong>Quebec Law 25</strong>, RideMate CSSDA collects only
              the minimum data needed for carpooling (first name, CSSDA
              establishment, verified email, role, and optional vehicle details).
              Your email and full license plate are never public (plates are
              only briefly shown near pickup time). Our{' '}
              <strong>Privacy Officer (RPRP)</strong> is reachable via CSSDA
              administration or <Link href="/report">/report</Link> for privacy
              inquiries or incident notices.
            </p>
            <h2>2. Essential Cookies, Storage & CASL Anti-Spam</h2>
            <p>
              We use strictly essential session cookies (<code>HttpOnly</code>,{' '}
              <code>SameSite=Lax</code>) and local display preferences (
              <code>localStorage</code>) — zero advertising cookies or third-party
              tracking. Under Canada&apos;s <strong>CASL</strong>, automated
              emails are strictly transactional (OTP & booking notices), while
              corridor alerts and push notifications require explicit opt-in
              manageable anytime in <Link href="/profile/privacy">Privacy</Link>.
            </p>
            <h2>3. Access, Correction & Erasure Rights</h2>
            <p>
              Update your personal details in <Link href="/profile">Profile</Link>,
              configure sharing controls in{' '}
              <Link href="/profile/privacy">Privacy</Link>, and download a
              complete JSON export or permanently delete your account in{' '}
              <Link href="/profile/data">Data access</Link>.
            </p>
          </div>
        )}
        </motion.article>
      </AnimatePresence>
    </div>
  );
}

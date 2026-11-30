'use client';

import React from 'react';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import type { Locale } from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';

export function LegalView({
  mode,
  locale,
  t,
  onBack,
}: {
  mode: 'terms' | 'privacy';
  locale: Locale;
  t: Translations;
  onBack: () => void;
}) {
  return (
    <article className="max-w-3xl mx-auto py-8 px-4 sm:px-6">
      <motion.button
        type="button"
        whileHover={{ x: -2 }}
        whileTap={{ scale: 0.97 }}
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink min-h-[44px]"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.legal.backToApp}
      </motion.button>

      <div className="mt-6 bg-surface border border-border rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
        <header className="border-b border-border pb-5">
          <p className="text-xs font-mono text-ink-soft">
            {locale === 'fr'
              ? 'Version pilote 1.1 · 27 novembre 2026'
              : 'Pilot Version 1.1 · November 27, 2026'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink mt-2">
            {mode === 'terms' ? t.legal.termsTitle : t.legal.privacyTitle}
          </h1>
        </header>

        {mode === 'terms' ? (
          locale === 'fr' ? (
            <div className="space-y-5 text-sm leading-relaxed text-ink-soft">
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  1. Objet du service (mise en relation uniquement)
                </h2>
                <p>
                  RideMate Campus est une plateforme gratuite de mise en
                  relation entre élèves et étudiants d’établissements
                  d’enseignement autorisés. L’application ne fournit aucun
                  service de transport, ne fixe aucun tarif, ne traite aucun
                  paiement et n’effectue aucune réservation.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  2. Partage des frais sans but lucratif
                </h2>
                <p>
                  Le covoiturage publié sur RideMate Campus vise strictement le
                  partage équitable des frais réels de déplacement (carburant,
                  stationnement, usure), sans recherche de profit. Toute
                  activité commerciale ou de transport rémunéré est interdite et
                  peut être signalée.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  3. Responsabilité, permis et sécurité
                </h2>
                <p>
                  La version 1 ne procède pas à la vérification du permis de
                  conduire ni de l’assurance automobile. Chaque conducteur
                  s’engage à détenir un permis valide et une couverture
                  d’assurance conforme aux lois applicables au Québec et au
                  Canada. Nous recommandons à chaque membre de fixer le
                  rendez-vous dans un lieu public du campus et de partager les
                  détails de son trajet avec un proche.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  4. Modération et respect
                </h2>
                <p>
                  Tout membre peut signaler une offre ou un message et bloquer
                  un utilisateur immédiatement. Les signalements sont traités
                  par un modérateur humain en moins de 24 heures.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  5. Services tiers (Google Maps Platform)
                </h2>
                <p>
                  Cette application intègre des fonctionnalités de cartographie
                  et de recherche de lieux Google Maps. En utilisant ces
                  fonctions, vous acceptez les{' '}
                  <a
                    href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-brand hover:text-brand-hover"
                  >
                    Conditions supplémentaires d’utilisation de Google Maps
                  </a>{' '}
                  et la{' '}
                  <a
                    href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-brand hover:text-brand-hover"
                  >
                    Politique de confidentialité de Google
                  </a>
                  .
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-5 text-sm leading-relaxed text-ink-soft">
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  1. Purpose of Service (Peer-to-Peer Matching Only)
                </h2>
                <p>
                  RideMate Campus is a free campus carpool matching tool for
                  verified students. The application does not provide
                  transportation services, set fares, process payments, or
                  manage formal bookings.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  2. Non-Profit Cost Sharing Only
                </h2>
                <p>
                  Rides posted on RideMate Campus are strictly intended for
                  sharing actual trip expenses without profit. Commercial
                  driving or for-profit solicitation is strictly prohibited and
                  subject to removal.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  3. Safety, Licensing, and Responsibility
                </h2>
                <p>
                  Version 1 does not verify driver’s licenses or vehicle
                  insurance. Each driver confirms they hold a valid license and
                  adequate coverage under Quebec and Canadian law. Users are
                  encouraged to meet in public campus locations and share trip
                  details with someone they trust.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  4. Reporting & Blocking
                </h2>
                <p>
                  Members can report any listing or message and immediately
                  block another user. All safety reports are reviewed by a human
                  moderator within 24 hours.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display text-base font-semibold text-ink">
                  5. Third-Party Services (Google Maps Platform)
                </h2>
                <p>
                  This application integrates Google Maps features and place
                  autocomplete. By using them, you are bound by the{' '}
                  <a
                    href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-brand hover:text-brand-hover"
                  >
                    Google Maps/Google Earth Additional Terms of Service
                  </a>{' '}
                  and the{' '}
                  <a
                    href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-brand hover:text-brand-hover"
                  >
                    Google Privacy Policy
                  </a>
                  .
                </p>
              </section>
            </div>
          )
        ) : locale === 'fr' ? (
          <div className="space-y-5 text-sm leading-relaxed text-ink-soft">
            <section className="space-y-2">
              <h2 className="font-display text-base font-semibold text-ink">
                1. Collecte minimale des renseignements personnels (Loi 25)
              </h2>
              <p>
                Conformément à la Loi 25 du Québec et aux lois canadiennes sur
                la protection des renseignements personnels, RideMate Campus ne
                collecte que le strict nécessaire : votre courriel scolaire (à
                des fins de vérification uniquement), votre prénom et votre
                établissement. Aucun numéro de téléphone, adresse domiciliaire
                ni donnée bancaire n’est demandé.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-base font-semibold text-ink">
                2. Confidentialité des coordonnées
              </h2>
              <p>
                Votre courriel scolaire n’est jamais affiché aux autres
                utilisateurs, que ce soit sur vos offres ou dans la messagerie
                intégrée. Les échanges s’effectuent exclusivement dans
                l’application.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-base font-semibold text-ink">
                3. Conservation, consentement et suppression sur demande
              </h2>
              <p>
                Les offres expirent automatiquement après l’heure de départ
                prévue. Vous pouvez supprimer votre compte et vos données
                personnelles en tout temps depuis l’onglet « Profil et
                paramètres ». Les utilisateurs mineurs doivent obtenir le
                consentement parental requis par la loi.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-base font-semibold text-ink">
                4. Responsable de la protection des renseignements personnels
              </h2>
              <p>
                Pour toute question relative à vos données ou exercer vos droits
                d’accès et de rectification, contactez l’équipe pilote RideMate
                Campus via votre espace Profil.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-5 text-sm leading-relaxed text-ink-soft">
            <section className="space-y-2">
              <h2 className="font-display text-base font-semibold text-ink">
                1. Minimal Personal Data Collection (Quebec Law 25)
              </h2>
              <p>
                In compliance with Quebec Law 25 and Canadian privacy
                legislation, RideMate Campus collects only the minimum required
                data: your school email (for verification only), your first
                name, and your school. No phone number, home address, or payment
                information is collected.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-base font-semibold text-ink">
                2. Contact Information Protection
              </h2>
              <p>
                Your school email address is never displayed to other members on
                ride listings or inside messages. All coordination stays inside
                in-app messaging.
              </p>
            </section>
            <section className="space-y-2">
              <h2 className="font-display text-base font-semibold text-ink">
                3. Retention, Consent, and On-Demand Deletion
              </h2>
              <p>
                Ride listings automatically expire once their departure time
                passes. You may permanently delete your account and personal
                data at any time from the “Profile & Settings” screen. Minors
                must obtain parental consent as required by law.
              </p>
            </section>
          </div>
        )}
      </div>
    </article>
  );
}

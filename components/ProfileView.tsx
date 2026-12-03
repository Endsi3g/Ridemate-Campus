'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Download,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  localizeSchoolName,
  type Locale,
} from '../lib/ridemate-rules';
import type { Translations } from '../lib/i18n';
import type {
  AdminReportItem,
  BlockedUserItem,
  SchoolItem,
  UserProfile,
} from './types';
import { SchoolCategoryPicker } from './SchoolCategoryPicker';

export function ProfileView({
  user,
  schools,
  blockedUsers,
  adminReports,
  locale,
  t,
  onLocaleChange,
  onUpdateProfile,
  onExportData,
  onUnblockUser,
  onUpdateReportStatus,
  onDeleteAccount,
  onSignOut,
  onOpenAuth,
  onPilotSignIn,
}: {
  user: UserProfile | null;
  schools: SchoolItem[];
  blockedUsers: BlockedUserItem[];
  adminReports: AdminReportItem[];
  locale: Locale;
  t: Translations;
  onLocaleChange: (loc: Locale) => void;
  onUpdateProfile: (payload: {
    firstName: string;
    schoolId: number;
    commuteRole: 'driver' | 'passenger' | 'both';
    nurturingOptIn: boolean;
    showSchoolOnProfile: boolean;
    allowDirectMessages: boolean;
    sameSchoolOnly: boolean;
    hideAvatarPublicly: boolean;
  }) => Promise<void>;
  onExportData?: () => Promise<void>;
  onUnblockUser: (blockedId: number) => Promise<void>;
  onUpdateReportStatus: (
    id: number,
    status: 'reviewed' | 'resolved'
  ) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onPilotSignIn: () => Promise<void>;
}) {
  const isDemoMode = !user;

  const [firstName, setFirstName] = useState(
    user?.firstName ?? 'Alex (Aperçu)'
  );
  const [schoolId, setSchoolId] = useState<number>(
    user?.schoolId ?? schools[0]?.id ?? 1
  );
  const [commuteRole, setCommuteRole] = useState<
    'driver' | 'passenger' | 'both'
  >(user?.commuteRole ?? 'both');
  const [nurturingOptIn, setNurturingOptIn] = useState<boolean>(
    user?.nurturingOptIn ?? true
  );
  const [showSchoolOnProfile, setShowSchoolOnProfile] = useState<boolean>(
    user?.showSchoolOnProfile ?? true
  );
  const [allowDirectMessages, setAllowDirectMessages] = useState<boolean>(
    user?.allowDirectMessages ?? true
  );
  const [sameSchoolOnly, setSameSchoolOnly] = useState<boolean>(
    user?.sameSchoolOnly ?? false
  );
  const [hideAvatarPublicly, setHideAvatarPublicly] = useState<boolean>(
    user?.hideAvatarPublicly ?? false
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      onOpenAuth('signup');
      return;
    }
    if (!firstName.trim()) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await onUpdateProfile({
        firstName: firstName.trim(),
        schoolId,
        commuteRole,
        nurturingOptIn,
        showSchoolOnProfile,
        allowDirectMessages,
        sameSchoolOnly,
        hideAvatarPublicly,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const nurturingTimeline =
    locale === 'fr'
      ? [
          {
            day: 'Jour 0',
            title: 'Bienvenue & guide sécurité campus',
            status: 'Envoyé',
          },
          {
            day: 'Jour +2',
            title: 'Corridors actifs vers votre établissement',
            status: 'Planifié',
          },
          {
            day: 'Jour +5',
            title: 'Points de rencontre publics & Loi 25',
            status: 'Planifié',
          },
          {
            day: 'Jour +10',
            title: 'Astuces application mobile & cohorte',
            status: 'Planifié',
          },
        ]
      : [
          {
            day: 'Day 0',
            title: 'Welcome & campus safety checklist',
            status: 'Sent',
          },
          {
            day: 'Day +2',
            title: 'Active corridors near your campus',
            status: 'Scheduled',
          },
          {
            day: 'Day +5',
            title: 'Safe public pickup spots & Law 25',
            status: 'Scheduled',
          },
          {
            day: 'Day +10',
            title: 'Mobile app tips & classmate invites',
            status: 'Scheduled',
          },
        ];

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
            {t.profile.heading}
          </h1>
          <p className="text-sm text-ink-soft mt-1">{t.profile.subheading}</p>
        </div>

        {user && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void onSignOut()}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-danger bg-surface border border-danger/30 hover:bg-danger/10 rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.auth.signOut}</span>
          </motion.button>
        )}
      </div>

      {/* Interactive Demo Mode Banner */}
      {isDemoMode && (
        <div className="p-5 rounded-2xl bg-brand/8 border border-brand/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-brand shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm space-y-0.5">
              <p className="font-semibold text-ink">
                {locale === 'fr'
                  ? 'Aperçu du profil étudiant (Mode démo)'
                  : 'Student Profile Preview (Demo Mode)'}
              </p>
              <p className="text-ink-soft">
                {locale === 'fr'
                  ? 'Connectez-vous ou inscrivez-vous pour personnaliser votre profil, enregistrer votre école et gérer vos préférences Loi 25.'
                  : 'Sign in or create an account to save your campus profile, custom school, and Law 25 preferences.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => onOpenAuth('signin')}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t.nav.signIn}</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => onOpenAuth('signup')}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-ink bg-surface border border-border hover:border-brand rounded-lg inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{locale === 'fr' ? 'S’inscrire' : 'Sign up'}</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => void onPilotSignIn()}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-ink bg-surface-muted hover:bg-border/60 rounded-lg inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-brand" />
              <span>{locale === 'fr' ? 'Pilote' : 'Pilot'}</span>
            </motion.button>
          </div>
        </div>
      )}

      {/* Profile Form */}
      <form
        onSubmit={handleSave}
        className="bg-surface border border-border rounded-2xl p-6 space-y-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-success">
            <UserCheck className="w-4 h-4" />
            <span>
              {isDemoMode
                ? locale === 'fr'
                  ? 'Exemple de profil étudiant vérifié'
                  : 'Sample verified student profile'
                : user.emailVerified
                  ? t.auth.verifiedBadge
                  : locale === 'fr'
                    ? 'Compte étudiant actif'
                    : 'Active student account'}
            </span>
          </div>
          {user?.authProvider && (
            <span className="text-[11px] font-mono text-ink-soft">
              {locale === 'fr' ? 'Méthode :' : 'Provider:'} {user.authProvider}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-firstname"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              {t.profile.firstNameLabel}
            </label>
            <input
              id="profile-firstname"
              type="text"
              required
              maxLength={60}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
            />
          </div>

          <div>
            <label
              htmlFor="profile-school"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              {t.profile.schoolLabel}
            </label>
            <SchoolCategoryPicker
              id="profile-school"
              schools={schools}
              selectedSchoolId={schoolId}
              locale={locale}
              collapsible
              onSelectSchool={(id) => setSchoolId(id)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-email"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              {t.profile.emailLabel}
            </label>
            <input
              id="profile-email"
              type="email"
              readOnly
              value={user?.schoolEmail ?? 'alex.roy@ele.cssda.ca'}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-border bg-surface-muted/70 text-ink-soft"
            />
          </div>

          <div>
            <label
              htmlFor="profile-commute-role"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              {locale === 'fr' ? 'Rôle de covoiturage' : 'Carpool role'}
            </label>
            <select
              id="profile-commute-role"
              value={commuteRole}
              onChange={(e) =>
                setCommuteRole(
                  e.target.value as 'driver' | 'passenger' | 'both'
                )
              }
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-border bg-bg text-ink focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
            >
              <option value="both">
                {locale === 'fr'
                  ? 'Conducteur & Passager'
                  : 'Driver & Passenger'}
              </option>
              <option value="passenger">
                {locale === 'fr' ? 'Passager' : 'Passenger'}
              </option>
              <option value="driver">
                {locale === 'fr' ? 'Conducteur' : 'Driver'}
              </option>
            </select>
          </div>
        </div>

        <div>
          <span className="block text-sm font-medium text-ink mb-2">
            {t.profile.languageLabel}
          </span>
          <div className="inline-flex p-1 bg-surface-muted rounded-lg border border-border">
            <button
              type="button"
              onClick={() => onLocaleChange('fr')}
              className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                locale === 'fr'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              Français (FR)
            </button>
            <button
              type="button"
              onClick={() => onLocaleChange('en')}
              className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                locale === 'en'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-soft hover:text-ink'
              }`}
            >
              English (EN)
            </button>
          </div>
        </div>

        {/* Nurturing Email Sequence Opt-in */}
        <label className="flex items-start gap-3 p-3.5 rounded-xl bg-surface-muted/60 border border-border cursor-pointer">
          <input
            type="checkbox"
            checked={nurturingOptIn}
            onChange={(e) => setNurturingOptIn(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
          />
          <span className="text-xs text-ink leading-relaxed">
            {locale === 'fr'
              ? 'Recevoir les courriels de bienvenue et les corridors populaires de mon établissement.'
              : 'Receive student onboarding emails and active commute digests for my campus.'}
          </span>
        </label>

        {/* Privacy Controls (Law 25) */}
        <div className="pt-2 space-y-3 border-t border-border">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-brand" />
              <h3 className="font-display text-base font-semibold text-ink">
                {locale === 'fr'
                  ? 'Paramètres de confidentialité (Loi 25)'
                  : 'Privacy Settings (Quebec Law 25)'}
              </h3>
            </div>
            {onExportData && user && (
              <button
                type="button"
                disabled={exporting}
                onClick={async () => {
                  setExporting(true);
                  try {
                    await onExportData();
                  } finally {
                    setExporting(false);
                  }
                }}
                className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-ink bg-surface-muted hover:bg-border/50 border border-border rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-brand" />
                <span>
                  {exporting
                    ? t.common.loading
                    : locale === 'fr'
                      ? 'Exporter mes données (JSON)'
                      : 'Export my data (JSON)'}
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-start gap-3 p-3 rounded-xl bg-surface-muted/50 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={showSchoolOnProfile}
                onChange={(e) => setShowSchoolOnProfile(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
              />
              <div>
                <p className="text-xs font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Afficher mon établissement'
                    : 'Show my school publicly'}
                </p>
                <p className="text-[11px] text-ink-soft leading-snug mt-0.5">
                  {locale === 'fr'
                    ? 'Sinon, seul « CSSDA Vérifié » apparaît sur vos trajets.'
                    : 'Otherwise only “CSSDA Verified” is displayed.'}
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl bg-surface-muted/50 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={allowDirectMessages}
                onChange={(e) => setAllowDirectMessages(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
              />
              <div>
                <p className="text-xs font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Autoriser les nouveaux messages'
                    : 'Allow new direct messages'}
                </p>
                <p className="text-[11px] text-ink-soft leading-snug mt-0.5">
                  {locale === 'fr'
                    ? 'Désactivez pour suspendre toute nouvelle demande de trajet.'
                    : 'Turn off to pause incoming ride message threads.'}
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl bg-surface-muted/50 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={sameSchoolOnly}
                onChange={(e) => setSameSchoolOnly(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
              />
              <div>
                <p className="text-xs font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Mon établissement seulement'
                    : 'Same school only'}
                </p>
                <p className="text-[11px] text-ink-soft leading-snug mt-0.5">
                  {locale === 'fr'
                    ? 'Limite la visibilité de vos offres aux membres de votre école.'
                    : 'Restricts visibility of your offers to peers at your school.'}
                </p>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-xl bg-surface-muted/50 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={hideAvatarPublicly}
                onChange={(e) => setHideAvatarPublicly(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
              />
              <div>
                <p className="text-xs font-semibold text-ink">
                  {locale === 'fr'
                    ? 'Masquer ma photo publiquement'
                    : 'Hide avatar publicly'}
                </p>
                <p className="text-[11px] text-ink-soft leading-snug mt-0.5">
                  {locale === 'fr'
                    ? 'Affiche uniquement votre initiale sur les annonces.'
                    : 'Displays only your anonymous initial on listings.'}
                </p>
              </div>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <div>
            {savedNotice && (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-success"
              >
                <CheckCircle2 className="w-4 h-4" />
                {t.profile.savedMessage}
              </span>
            )}
          </div>
          <motion.button
            type="submit"
            whileTap={{ scale: 0.97 }}
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-brand-fg bg-brand hover:bg-brand-hover disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
          >
            {isDemoMode
              ? locale === 'fr'
                ? 'Créer mon vrai profil'
                : 'Create my real profile'
              : saving
                ? t.common.loading
                : t.profile.saveButton}
          </motion.button>
        </div>
      </form>

      {/* Active Student Email Nurturing Sequence */}
      <div className="bg-surface border border-border rounded-2xl p-6 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-brand" />
          <h2 className="font-display text-lg font-semibold text-ink">
            {locale === 'fr'
              ? 'Séquence courriel étudiante (4 étapes)'
              : 'Student Onboarding Email Sequence (4 Steps)'}
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {nurturingTimeline.map((item) => (
            <div
              key={item.day}
              className="p-3.5 rounded-xl bg-surface-muted/60 border border-border flex items-start justify-between gap-3"
            >
              <div>
                <p className="text-[11px] font-mono font-semibold text-brand">
                  {item.day}
                </p>
                <p className="text-xs font-semibold text-ink mt-0.5">
                  {item.title}
                </p>
              </div>
              <span className="text-[11px] font-medium text-ink-soft shrink-0">
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Blocked Users Section */}
      {user && (
        <div className="bg-surface border border-border rounded-2xl p-6 space-y-4 shadow-xs">
          <h2 className="font-display text-lg font-semibold text-ink">
            {t.profile.blockedSectionTitle}
          </h2>
          {blockedUsers.length === 0 ? (
            <p className="text-sm text-ink-soft">{t.profile.blockedEmpty}</p>
          ) : (
            <ul className="divide-y divide-border">
              {blockedUsers.map((b) => (
                <li
                  key={b.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {b.firstName}
                    </p>
                    <p className="text-xs text-ink-soft">
                      {b.schoolName
                        ? localizeSchoolName(b.schoolName, locale)
                        : b.schoolName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onUnblockUser(b.id)}
                    className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted border border-border rounded-lg"
                  >
                    {t.profile.unblockButton}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Admin Moderation Queue */}
      {user?.role === 'admin' && (
        <div className="bg-surface border border-border rounded-2xl p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-brand" />
            <h2 className="font-display text-lg font-semibold text-ink">
              {t.profile.moderationTitle}
            </h2>
          </div>
          <p className="text-xs text-ink-soft">
            {t.profile.moderationSubtitle}
          </p>

          {adminReports.length === 0 ? (
            <p className="text-sm text-ink-soft">
              {t.profile.moderationEmpty}
            </p>
          ) : (
            <div className="divide-y divide-border">
              {adminReports.map((rep) => (
                <div
                  key={rep.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 text-sm">
                    <p className="font-medium text-ink">
                      {rep.targetType} #{rep.targetId} · {rep.reason}
                    </p>
                    <p className="text-xs text-ink-soft">
                      {rep.details || '—'} · {rep.reporterFirstName} ·{' '}
                      <span className="font-mono">{rep.status}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateReportStatus(rep.id, 'reviewed')
                      }
                      className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-ink border border-border hover:bg-surface-muted rounded-lg"
                    >
                      {t.profile.markReviewed}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateReportStatus(rep.id, 'resolved')
                      }
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-brand-fg bg-brand hover:bg-brand-hover rounded-lg"
                    >
                      {t.profile.markResolved}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Law 25 Account & Data Deletion */}
      {user && (
        <div className="bg-surface border border-danger/35 rounded-2xl p-6 space-y-4 shadow-xs">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-danger">
              {t.profile.dangerZoneTitle}
            </h2>
            <p className="text-xs text-ink-soft leading-relaxed">
              {t.profile.dangerZoneDesc}
            </p>
          </div>

          {!confirmDelete ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setConfirmDelete(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-danger hover:bg-danger/10 border border-danger/40 rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              {t.profile.deleteAccountButton}
            </motion.button>
          ) : (
            <div className="p-4 rounded-xl bg-danger/10 border border-danger/30 space-y-3">
              <p className="text-sm font-semibold text-danger">
                {t.profile.deleteConfirmTitle}
              </p>
              <p className="text-xs text-ink">{t.profile.deleteConfirmDesc}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      await onDeleteAccount();
                    } finally {
                      setDeleting(false);
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-danger hover:opacity-90 rounded-lg"
                >
                  {deleting ? t.common.loading : t.profile.confirmDeleteAccount}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium text-ink hover:bg-surface rounded-lg"
                >
                  {t.common.cancel}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

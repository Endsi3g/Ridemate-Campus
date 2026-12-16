'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Car,
  Compass,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { SchoolItem } from '@/components/types';
import { cn } from '@/lib/utils';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { RideMateLogo } from '@/components/BrandLogos';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  groupSchoolsByCategory,
  isAcceptedMemberEmail,
  isValidEmailAddress,
  localizeSchoolName,
} from '@/lib/ridemate-rules';

export interface CssdaLoginFormProps {
  mode: 'signin' | 'signup';
  onModeChange: (mode: 'signin' | 'signup') => void;
  email: string;
  onEmailChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  passwordConfirm: string;
  onPasswordConfirmChange: (value: string) => void;
  setupPasswordMode?: boolean;
  onCancelSetupPassword?: () => void;
  firstName: string;
  onFirstNameChange: (value: string) => void;
  lastName: string;
  onLastNameChange: (value: string) => void;
  schoolId: number | null;
  onSchoolIdChange: (value: number) => void;
  commuteRole: 'passenger' | 'driver' | 'both';
  onCommuteRoleChange: (value: 'passenger' | 'driver' | 'both') => void;
  schools: SchoolItem[];
  formBusy: boolean;
  pilotBusy: boolean;
  pilotAdminBusy?: boolean;
  mockMode: boolean;
  allowPilotSignIn?: boolean;
  errorMsg: string | null;
  onSubmitPassword: (e: React.FormEvent) => void;
  onPilotSignIn: (role?: 'student' | 'admin') => void;
  className?: string;
}

/**
 * Direct in-app CSSDA authentication and registration form:
 * - Sign in or create an account directly with CSSDA email + password (no OTP / no Microsoft Teams)
 * - Strict CSSDA email domain & password validation on blur / submit
 * - Seamless first-time password setup for pre-authorized or legacy accounts
 */
export function LoginForm({
  mode,
  onModeChange,
  email,
  onEmailChange,
  password,
  onPasswordChange,
  passwordConfirm,
  onPasswordConfirmChange,
  setupPasswordMode = false,
  onCancelSetupPassword,
  firstName,
  onFirstNameChange,
  lastName,
  onLastNameChange,
  schoolId,
  onSchoolIdChange,
  commuteRole,
  onCommuteRoleChange,
  schools,
  formBusy,
  pilotBusy,
  pilotAdminBusy = false,
  mockMode,
  allowPilotSignIn = false,
  errorMsg,
  onSubmitPassword,
  onPilotSignIn,
  className,
}: CssdaLoginFormProps) {
  const { t, locale } = useThemeLocale();
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [touchedFirstName, setTouchedFirstName] = useState(false);
  const [touchedPassword, setTouchedPassword] = useState(false);
  const [touchedConfirm, setTouchedConfirm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const groupedSchools = useMemo(
    () => groupSchoolsByCategory(schools, locale),
    [schools, locale]
  );

  const inlineEmailError = (() => {
    if (!touchedEmail || !email.trim()) return undefined;
    if (!isValidEmailAddress(email)) return t.auth.invalidEmailError;
    if (!isAcceptedMemberEmail(email)) return t.auth.cssdaDomainError;
    return undefined;
  })();

  const emailSpecificError =
    errorMsg &&
    (errorMsg === t.auth.invalidEmailError || errorMsg === t.auth.cssdaDomainError)
      ? errorMsg
      : undefined;

  const fieldEmailError = inlineEmailError ?? emailSpecificError;

  const inlineFirstNameError = (() => {
    if (mode !== 'signup' || !touchedFirstName) return undefined;
    if (firstName.trim().length < 2) return t.auth.signupFirstNameError;
    return undefined;
  })();

  const firstNameSpecificError =
    mode === 'signup' && errorMsg === t.auth.signupFirstNameError
      ? errorMsg
      : undefined;

  const fieldFirstNameError = inlineFirstNameError ?? firstNameSpecificError;

  const inlinePasswordError = (() => {
    if (!touchedPassword || !password) return undefined;
    if (password.length < 8) return t.auth.passwordMinLengthError;
    return undefined;
  })();

  const passwordSpecificError =
    errorMsg === t.auth.passwordMinLengthError ? errorMsg : undefined;

  const fieldPasswordError = inlinePasswordError ?? passwordSpecificError;

  const needsConfirm = mode === 'signup' || setupPasswordMode;
  const inlineConfirmError = (() => {
    if (!needsConfirm || !touchedConfirm || !passwordConfirm) return undefined;
    if (password !== passwordConfirm) return t.auth.passwordMismatchError;
    return undefined;
  })();

  const confirmSpecificError =
    needsConfirm && errorMsg === t.auth.passwordMismatchError
      ? errorMsg
      : undefined;

  const fieldConfirmError = inlineConfirmError ?? confirmSpecificError;

  const bannerError =
    errorMsg &&
    errorMsg !== fieldEmailError &&
    errorMsg !== fieldFirstNameError &&
    errorMsg !== fieldPasswordError &&
    errorMsg !== fieldConfirmError
      ? errorMsg
      : null;

  const renderEmailField = (inputId: string) => (
    <Field data-invalid={Boolean(fieldEmailError) || undefined}>
      <FieldLabel htmlFor={inputId}>{t.auth.emailLabel}</FieldLabel>
      <Input
        id={inputId}
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => {
          setTouchedEmail(false);
          onEmailChange(e.target.value);
        }}
        onBlur={() => setTouchedEmail(true)}
        placeholder={t.auth.emailPlaceholder}
        aria-invalid={Boolean(fieldEmailError) || undefined}
        className="h-11 rounded-[var(--radius-control)] border-border bg-surface px-3.5 font-mono text-sm text-ink"
      />
      {fieldEmailError ? (
        <FieldError>{fieldEmailError}</FieldError>
      ) : (
        <FieldDescription className="text-xs text-ink-soft">
          {t.auth.cssdaAllowedDomainsHint}
        </FieldDescription>
      )}
    </Field>
  );

  const renderPasswordField = (
    inputId: string,
    autoComplete: 'current-password' | 'new-password'
  ) => (
    <Field data-invalid={Boolean(fieldPasswordError) || undefined}>
      <FieldLabel htmlFor={inputId}>{t.auth.passwordLabel}</FieldLabel>
      <div className="relative">
        <Input
          id={inputId}
          type={showPassword ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          minLength={8}
          maxLength={128}
          value={password}
          onChange={(e) => {
            setTouchedPassword(false);
            onPasswordChange(e.target.value);
          }}
          onBlur={() => setTouchedPassword(true)}
          placeholder={t.auth.passwordPlaceholder}
          aria-invalid={Boolean(fieldPasswordError) || undefined}
          className="h-11 rounded-[var(--radius-control)] border-border bg-surface pl-3.5 pr-11 text-sm text-ink"
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={
            showPassword ? t.auth.hidePasswordAria : t.auth.showPasswordAria
          }
          className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[calc(var(--radius-control)-4px)] text-ink-soft transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
        >
          {showPassword ? (
            <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>
      {fieldPasswordError ? (
        <FieldError>{fieldPasswordError}</FieldError>
      ) : mode === 'signup' || setupPasswordMode ? (
        <FieldDescription className="text-xs text-ink-soft">
          {t.auth.passwordHint}
        </FieldDescription>
      ) : null}
    </Field>
  );

  const renderConfirmPasswordField = (inputId: string) => (
    <Field data-invalid={Boolean(fieldConfirmError) || undefined}>
      <FieldLabel htmlFor={inputId}>{t.auth.passwordConfirmLabel}</FieldLabel>
      <Input
        id={inputId}
        type={showPassword ? 'text' : 'password'}
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        value={passwordConfirm}
        onChange={(e) => {
          setTouchedConfirm(false);
          onPasswordConfirmChange(e.target.value);
        }}
        onBlur={() => setTouchedConfirm(true)}
        placeholder={t.auth.passwordConfirmPlaceholder}
        aria-invalid={Boolean(fieldConfirmError) || undefined}
        className="h-11 rounded-[var(--radius-control)] border-border bg-surface px-3.5 text-sm text-ink"
      />
      {fieldConfirmError && <FieldError>{fieldConfirmError}</FieldError>}
    </Field>
  );

  const renderPilotSection = () =>
    (mockMode || allowPilotSignIn) && (
      <>
        <FieldSeparator>{t.auth.pilotQuickLabel}</FieldSeparator>

        <Field className="gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="touch"
            loading={pilotBusy}
            disabled={pilotAdminBusy}
            onClick={() => onPilotSignIn('student')}
            className="w-full"
          >
            <UserCheck
              className="h-4 w-4 text-brand"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {t.auth.pilotButton}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="touch"
            loading={pilotAdminBusy}
            disabled={pilotBusy}
            onClick={() => onPilotSignIn('admin')}
            className="w-full"
          >
            <ShieldCheck
              className="h-4 w-4 text-brand"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {t.auth.pilotAdminButton}
          </Button>
          <FieldDescription className="text-center text-xs text-ink-soft">
            {t.auth.pilotHelper}
          </FieldDescription>
        </Field>
      </>
    );

  return (
    <div className={cn('flex flex-col gap-6', className)}>
      {/* Centered Brand Header */}
      <div className="flex flex-col items-center gap-2 text-center">
        <Link
          href="/"
          aria-label="RideMate CSSDA"
          className="flex size-10 items-center justify-center rounded-[var(--radius-control)] bg-brand text-brand-fg shadow-xs transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97]"
        >
          <RideMateLogo className="size-6" />
        </Link>
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
          {mode === 'signup' ? t.auth.titleSignUp : t.auth.titleSignIn}
        </h1>
        <p className="max-w-sm text-sm leading-relaxed text-ink-soft">
          {mode === 'signup' ? t.auth.signupSubtitle : t.auth.subtitle}
        </p>
      </div>

      {/* Mode Switch Tabs */}
      <Tabs
        value={mode}
        onValueChange={(v) => {
          const next = v === 'signup' ? 'signup' : 'signin';
          if (next !== mode) {
            setTouchedEmail(false);
            setTouchedFirstName(false);
            setTouchedPassword(false);
            setTouchedConfirm(false);
            onModeChange(next);
          }
        }}
        className="w-full"
      >
        <TabsList className="grid w-full grid-cols-2 rounded-[var(--radius-control)] bg-surface-muted p-1 group-data-horizontal/tabs:h-11">
          <TabsTrigger
            value="signin"
            className="h-full rounded-[calc(var(--radius-control)-4px)] px-3 text-sm font-medium"
          >
            {t.auth.tabSignIn}
          </TabsTrigger>
          <TabsTrigger
            value="signup"
            className="h-full rounded-[calc(var(--radius-control)-4px)] px-3 text-sm font-medium"
          >
            {t.auth.tabSignUp}
          </TabsTrigger>
        </TabsList>

        {bannerError && (
          <Alert
            variant="destructive"
            className="mt-4 rounded-[var(--radius-control)] border-danger/35 bg-danger/8 p-3.5 text-ink"
          >
            <AlertTitle className="text-sm font-semibold text-ink">
              {t.errors.whatHappenedDefault}
            </AlertTitle>
            <AlertDescription className="text-xs leading-relaxed text-ink">
              {bannerError}
            </AlertDescription>
          </Alert>
        )}

        {/* TAB 1: Sign In with CSSDA Email + Password */}
        <TabsContent value="signin" className="mt-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.form
              key={setupPasswordMode ? 'signin-setup-pw' : 'signin-password'}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              onSubmit={onSubmitPassword}
              noValidate
            >
              <FieldGroup className="gap-5">
                {setupPasswordMode && (
                  <Alert className="rounded-[var(--radius-control)] border-brand/35 bg-brand/8 p-3.5 text-ink">
                    <AlertDescription className="text-xs leading-relaxed text-ink">
                      {t.auth.passwordSetupNotice}
                    </AlertDescription>
                  </Alert>
                )}

                {renderEmailField('cssda-email')}
                {renderPasswordField(
                  'cssda-password',
                  setupPasswordMode ? 'new-password' : 'current-password'
                )}
                {setupPasswordMode &&
                  renderConfirmPasswordField('cssda-password-confirm')}

                <Field className="gap-2.5">
                  <Button
                    type="submit"
                    variant="primary"
                    size="touch"
                    loading={formBusy}
                    className="w-full"
                  >
                    <Lock
                      className="h-4 w-4"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    {setupPasswordMode
                      ? t.auth.passwordSetupSubmitButton
                      : t.auth.signInSubmitButton}
                  </Button>

                  {setupPasswordMode && onCancelSetupPassword && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={onCancelSetupPassword}
                      className="w-full"
                    >
                      <ArrowLeft
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      {t.auth.backButton}
                    </Button>
                  )}
                </Field>

                <FieldDescription className="text-center text-sm text-ink-soft">
                  {t.auth.noAccountPrompt}{' '}
                  <button
                    type="button"
                    onClick={() => onModeChange('signup')}
                    className="font-medium text-brand underline-offset-4 hover:underline"
                  >
                    {t.auth.createAccountLink}
                  </button>
                </FieldDescription>

                {renderPilotSection()}
              </FieldGroup>
            </motion.form>
          </AnimatePresence>
        </TabsContent>

        {/* TAB 2: Direct In-App Sign Up with Password (Zero OTP / Zero Teams) */}
        <TabsContent value="signup" className="mt-6">
          <motion.form
            key="signup-direct"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            onSubmit={onSubmitPassword}
            noValidate
          >
            <FieldGroup className="gap-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field data-invalid={Boolean(fieldFirstNameError) || undefined}>
                  <FieldLabel htmlFor="signup-firstname">
                    {t.auth.signupFirstNameLabel}
                  </FieldLabel>
                  <Input
                    id="signup-firstname"
                    type="text"
                    autoComplete="given-name"
                    required
                    maxLength={60}
                    value={firstName}
                    onChange={(e) => {
                      setTouchedFirstName(false);
                      onFirstNameChange(e.target.value);
                    }}
                    onBlur={() => setTouchedFirstName(true)}
                    placeholder={t.auth.signupFirstNamePlaceholder}
                    aria-invalid={Boolean(fieldFirstNameError) || undefined}
                    className="h-11 rounded-[var(--radius-control)] border-border bg-surface px-3.5 text-sm text-ink"
                  />
                  {fieldFirstNameError && (
                    <FieldError>{fieldFirstNameError}</FieldError>
                  )}
                </Field>

                <Field>
                  <FieldLabel htmlFor="signup-lastname">
                    <span>{t.auth.signupLastNameLabel}</span>{' '}
                    <span className="font-normal text-ink-soft">
                      ({t.common.optionalTag})
                    </span>
                  </FieldLabel>
                  <Input
                    id="signup-lastname"
                    type="text"
                    autoComplete="family-name"
                    maxLength={60}
                    value={lastName}
                    onChange={(e) => onLastNameChange(e.target.value)}
                    placeholder={t.auth.signupLastNamePlaceholder}
                    className="h-11 rounded-[var(--radius-control)] border-border bg-surface px-3.5 text-sm text-ink"
                  />
                </Field>
              </div>

              {renderEmailField('signup-cssda-email')}
              {renderPasswordField('signup-password', 'new-password')}
              {renderConfirmPasswordField('signup-password-confirm')}

              <Field>
                <FieldLabel htmlFor="signup-school">
                  {t.auth.signupSchoolLabel}
                </FieldLabel>
                <select
                  id="signup-school"
                  value={schoolId ?? schools[0]?.id ?? 1}
                  onChange={(e) => onSchoolIdChange(Number(e.target.value))}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none"
                >
                  {groupedSchools.map((group) => (
                    <optgroup key={group.key} label={group.label}>
                      {group.schools.map((school) => (
                        <option key={school.id} value={school.id}>
                          {localizeSchoolName(
                            school.nameFr ?? school.name,
                            locale
                          )}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>

              <Field>
                <FieldLabel>{t.auth.signupRoleLabel}</FieldLabel>
                <div
                  role="group"
                  aria-label={t.auth.signupRoleLabel}
                  className="grid grid-cols-3 gap-2"
                >
                  {(
                    [
                      {
                        id: 'passenger',
                        label: t.onboarding.roles.passenger.title,
                        icon: Compass,
                      },
                      {
                        id: 'driver',
                        label: t.onboarding.roles.driver.title,
                        icon: Car,
                      },
                      {
                        id: 'both',
                        label: t.onboarding.roles.both.title,
                        icon: Users,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = commuteRole === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onCommuteRoleChange(opt.id)}
                        className={cn(
                          'inline-flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] border px-2 py-2 text-xs font-medium transition-colors duration-150',
                          active
                            ? 'border-brand bg-brand/10 text-brand'
                            : 'border-border bg-surface text-ink-soft hover:text-ink'
                        )}
                      >
                        <Icon
                          className="h-4 w-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                <FieldDescription className="text-xs leading-relaxed text-ink-soft">
                  {t.auth.signupApprovalNotice}
                </FieldDescription>
              </Field>

              <Field>
                <Button
                  type="submit"
                  variant="primary"
                  size="touch"
                  loading={formBusy}
                  className="w-full"
                >
                  <UserPlus
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  {t.auth.signupSubmitButton}
                </Button>
              </Field>

              <FieldDescription className="text-center text-sm text-ink-soft">
                {t.auth.alreadyHaveAccountPrompt}{' '}
                <button
                  type="button"
                  onClick={() => onModeChange('signin')}
                  className="font-medium text-brand underline-offset-4 hover:underline"
                >
                  {t.auth.backToSignInLink}
                </button>
              </FieldDescription>
            </FieldGroup>
          </motion.form>
        </TabsContent>
      </Tabs>

      {/* Bottom Legal Footer */}
      <FieldDescription className="px-4 text-center text-xs leading-relaxed text-ink-soft">
        {t.auth.legalPrefix}{' '}
        <Link
          href="/legal?tab=terms"
          className="underline underline-offset-4 hover:text-ink"
        >
          {t.legal.termsLink}
        </Link>{' '}
        {t.auth.legalAnd}{' '}
        <Link
          href="/legal?tab=privacy"
          className="underline underline-offset-4 hover:text-ink"
        >
          {t.legal.privacyLink}
        </Link>
        .
      </FieldDescription>
    </div>
  );
}

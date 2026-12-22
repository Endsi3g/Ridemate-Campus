'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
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
  isAcceptedMemberEmail,
  isValidEmailAddress,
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
 * - Profile identity, school, and commute role are configured in the onboarding wizard right after sign-up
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
  const { t } = useThemeLocale();
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [touchedPassword, setTouchedPassword] = useState(false);
  const [touchedConfirm, setTouchedConfirm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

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
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={inputId}>{t.auth.passwordLabel}</FieldLabel>
        {mode === 'signin' && !setupPasswordMode && (
          <Link
            href={
              email.trim()
                ? `/auth/reset-password?email=${encodeURIComponent(email.trim())}`
                : '/auth/reset-password'
            }
            className="text-xs font-medium text-brand underline-offset-4 hover:underline"
          >
            {t.auth.forgotPasswordLink}
          </Link>
        )}
      </div>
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
              {renderEmailField('signup-cssda-email')}
              {renderPasswordField('signup-password', 'new-password')}
              {renderConfirmPasswordField('signup-password-confirm')}

              <FieldDescription className="text-xs leading-relaxed text-ink-soft">
                {t.auth.signupApprovalNotice}
              </FieldDescription>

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

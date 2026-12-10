'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Car,
  Compass,
  Mail,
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
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from '@/components/ui/input-otp';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  groupSchoolsByCategory,
  isCssdaEmail,
  isValidEmailAddress,
  localizeSchoolName,
} from '@/lib/ridemate-rules';

export interface CssdaLoginFormProps {
  mode: 'signin' | 'signup';
  onModeChange: (mode: 'signin' | 'signup') => void;
  email: string;
  onEmailChange: (value: string) => void;
  firstName: string;
  onFirstNameChange: (value: string) => void;
  lastName: string;
  onLastNameChange: (value: string) => void;
  schoolId: number | null;
  onSchoolIdChange: (value: number) => void;
  commuteRole: 'passenger' | 'driver' | 'both';
  onCommuteRoleChange: (value: 'passenger' | 'driver' | 'both') => void;
  schools: SchoolItem[];
  codeStep: boolean;
  onBackFromCode: () => void;
  code: string;
  onCodeChange: (value: string) => void;
  previewCode: string | null;
  resendCooldownSec?: number;
  formBusy: boolean;
  pilotBusy: boolean;
  pilotAdminBusy?: boolean;
  mockMode: boolean;
  allowPilotSignIn?: boolean;
  errorMsg: string | null;
  onRequestCode: (e: React.FormEvent) => void;
  onConfirmCode: (e: React.FormEvent) => void;
  onPilotSignIn: (role?: 'student' | 'admin') => void;
  className?: string;
}

/**
 * Direct in-app CSSDA authentication and registration form:
 * - Sign in or create an account directly in-app (no Microsoft Teams dependency)
 * - Strict CSSDA email domain validation on blur / submit (zero duplicate alerts)
 * - 6-digit InputOTP confirmation + Admin approval badge info
 */
export function LoginForm({
  mode,
  onModeChange,
  email,
  onEmailChange,
  firstName,
  onFirstNameChange,
  lastName,
  onLastNameChange,
  schoolId,
  onSchoolIdChange,
  commuteRole,
  onCommuteRoleChange,
  schools,
  codeStep,
  onBackFromCode,
  code,
  onCodeChange,
  previewCode,
  resendCooldownSec = 0,
  formBusy,
  pilotBusy,
  pilotAdminBusy = false,
  mockMode,
  allowPilotSignIn = false,
  errorMsg,
  onRequestCode,
  onConfirmCode,
  onPilotSignIn,
  className,
}: CssdaLoginFormProps) {
  const { t, locale } = useThemeLocale();
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [touchedFirstName, setTouchedFirstName] = useState(false);

  const groupedSchools = useMemo(
    () => groupSchoolsByCategory(schools, locale),
    [schools, locale]
  );

  const inlineEmailError = (() => {
    if (!touchedEmail || !email.trim()) return undefined;
    if (!isValidEmailAddress(email)) return t.auth.invalidEmailError;
    if (!isCssdaEmail(email)) return t.auth.cssdaDomainError;
    return undefined;
  })();

  const emailSpecificError =
    !codeStep &&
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
    !codeStep && mode === 'signup' && errorMsg === t.auth.signupFirstNameError
      ? errorMsg
      : undefined;

  const fieldFirstNameError = inlineFirstNameError ?? firstNameSpecificError;

  const bannerError =
    errorMsg &&
    errorMsg !== fieldEmailError &&
    errorMsg !== fieldFirstNameError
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

  const renderPilotSection = () =>
    (mockMode || allowPilotSignIn) && (
      <>
        <FieldSeparator>{t.auth.pilotQuickLabel}</FieldSeparator>
        <Field className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="default"
            loading={pilotBusy}
            disabled={pilotAdminBusy}
            onClick={() => onPilotSignIn('student')}
            className="w-full"
          >
            <ShieldCheck
              className="h-4 w-4 text-brand"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {t.auth.pilotButton}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            loading={pilotAdminBusy}
            disabled={pilotBusy}
            onClick={() => onPilotSignIn('admin')}
            className="w-full"
          >
            <UserCheck
              className="h-4 w-4 text-ink-soft"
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
      {/* Centered brand header */}
      <div className="flex flex-col items-center gap-2.5 text-center">
        <RideMateLogo className="size-11 rounded-[var(--radius-container)]" />
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {mode === 'signin' ? t.auth.titleSignIn : t.auth.titleSignUp}
        </h1>
        <p className="max-w-md text-sm leading-relaxed text-ink-soft">
          {mode === 'signin' ? t.auth.subtitle : t.auth.signupSubtitle}
        </p>
      </div>

      {/* Mode Switcher — Direct In-App Sign In vs Sign Up */}
      <Tabs
        value={mode}
        onValueChange={(next) => {
          if (next === 'signin' || next === 'signup') {
            setTouchedEmail(false);
            setTouchedFirstName(false);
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

        {codeStep ? (
          <div className="mt-6">
            <motion.form
              key="shared-otp"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              onSubmit={onConfirmCode}
              noValidate
            >
              <FieldGroup className="gap-5">
                {previewCode ? (
                  <Alert className="rounded-[var(--radius-control)] border-border bg-surface-muted p-3.5 text-ink">
                    <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink">
                      <span>{t.auth.previewCodeNotice}</span>
                      <span className="rounded bg-surface px-2 py-0.5 font-mono text-sm font-bold tracking-widest text-brand">
                        {previewCode}
                      </span>
                    </AlertDescription>
                  </Alert>
                ) : (
                  <Alert className="rounded-[var(--radius-control)] border-border bg-surface-muted p-3.5 text-ink">
                    <AlertDescription className="text-xs leading-relaxed text-ink-soft">
                      {t.auth.codeSentHint}
                    </AlertDescription>
                  </Alert>
                )}

                <Field className="items-center">
                  <FieldLabel htmlFor="cssda-otp" className="w-full text-center">
                    {t.auth.codeLabel}
                  </FieldLabel>
                  <div className="flex justify-center pt-1">
                    <InputOTP
                      id="cssda-otp"
                      maxLength={6}
                      value={code}
                      onChange={onCodeChange}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    >
                      <InputOTPGroup>
                        <InputOTPSlot
                          index={0}
                          className="h-12 w-11 border-border bg-surface font-mono text-base font-semibold text-ink"
                        />
                        <InputOTPSlot
                          index={1}
                          className="h-12 w-11 border-border bg-surface font-mono text-base font-semibold text-ink"
                        />
                        <InputOTPSlot
                          index={2}
                          className="h-12 w-11 border-border bg-surface font-mono text-base font-semibold text-ink"
                        />
                      </InputOTPGroup>
                      <InputOTPSeparator />
                      <InputOTPGroup>
                        <InputOTPSlot
                          index={3}
                          className="h-12 w-11 border-border bg-surface font-mono text-base font-semibold text-ink"
                        />
                        <InputOTPSlot
                          index={4}
                          className="h-12 w-11 border-border bg-surface font-mono text-base font-semibold text-ink"
                        />
                        <InputOTPSlot
                          index={5}
                          className="h-12 w-11 border-border bg-surface font-mono text-base font-semibold text-ink"
                        />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                  <FieldDescription className="text-center font-mono text-xs text-ink-soft">
                    {email}
                  </FieldDescription>
                </Field>

                <Field className="gap-2.5">
                  <Button
                    type="submit"
                    variant="primary"
                    size="touch"
                    loading={formBusy}
                    disabled={code.trim().length < 6}
                    className="w-full"
                  >
                    {t.auth.verifyButton}
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={onBackFromCode}
                      className="w-full"
                    >
                      <ArrowLeft
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      {t.auth.backButton}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      loading={formBusy}
                      disabled={resendCooldownSec > 0}
                      onClick={(e) => onRequestCode(e)}
                      className="w-full"
                    >
                      {resendCooldownSec > 0
                        ? t.auth.resendCodeCooldown(resendCooldownSec)
                        : t.auth.resendCodeButton}
                    </Button>
                  </div>
                </Field>
              </FieldGroup>
            </motion.form>
          </div>
        ) : (
          <>
            {/* TAB 1: Sign In */}
            <TabsContent value="signin" className="mt-6">
              <AnimatePresence mode="wait" initial={false}>
                <motion.form
                  key="signin-email"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  onSubmit={onRequestCode}
                  noValidate
                >
                  <FieldGroup className="gap-5">
                    {renderEmailField('cssda-email')}

                    <Field>
                      <Button
                        type="submit"
                        variant="primary"
                        size="touch"
                        loading={formBusy}
                        className="w-full"
                      >
                        <Mail
                          className="h-4 w-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {t.auth.sendCodeButton}
                      </Button>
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

            {/* TAB 2: Direct In-App Sign Up (No Microsoft Teams required) */}
            <TabsContent value="signup" className="mt-6">
              <motion.form
                key="signup-direct"
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                onSubmit={onRequestCode}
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
          </>
        )}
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

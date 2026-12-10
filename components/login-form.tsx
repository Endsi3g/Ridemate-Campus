'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { MicrosoftTeamsLogo, RideMateLogo } from '@/components/BrandLogos';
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
import { Tooltip } from '@/components/Tooltip';
import {
  DEFAULT_CSSDA_TEAMS_SIGNUP_URL,
  isCssdaEmail,
  isValidEmailAddress,
} from '@/lib/ridemate-rules';

export interface CssdaLoginFormProps {
  mode: 'signin' | 'signup';
  onModeChange: (mode: 'signin' | 'signup') => void;
  email: string;
  onEmailChange: (value: string) => void;
  codeStep: boolean;
  onBackFromCode: () => void;
  code: string;
  onCodeChange: (value: string) => void;
  previewCode: string | null;
  resendCooldownSec?: number;
  formBusy: boolean;
  pilotBusy: boolean;
  mockMode: boolean;
  allowPilotSignIn?: boolean;
  errorMsg: string | null;
  onRequestCode: (e: React.FormEvent) => void;
  onConfirmCode: (e: React.FormEvent) => void;
  onPilotSignIn: () => void;
  className?: string;
}

/**
 * Official shadcn/ui login-05 block adapted for RideMate CSSDA:
 * - Zero Apple / Google OAuth
 * - Strict CSSDA email domain enforcement (@ele.cssda.gouv.qc.ca & @cssda.gouv.qc.ca)
 * - 6-digit shadcn InputOTP verification
 * - New registrations routed directly to Microsoft Teams (NEXT_PUBLIC_CSSDA_TEAMS_SIGNUP_URL)
 */
export function LoginForm({
  mode,
  onModeChange,
  email,
  onEmailChange,
  codeStep,
  onBackFromCode,
  code,
  onCodeChange,
  previewCode,
  resendCooldownSec = 0,
  formBusy,
  pilotBusy,
  mockMode,
  allowPilotSignIn = false,
  errorMsg,
  onRequestCode,
  onConfirmCode,
  onPilotSignIn,
  className,
}: CssdaLoginFormProps) {
  const { t } = useThemeLocale();
  const { pushToast } = useToast();
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [copiedTeams, setCopiedTeams] = useState(false);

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
  const bannerError = errorMsg && errorMsg !== fieldEmailError ? errorMsg : null;

  const handleCopyTeamsLink = async () => {
    try {
      await navigator.clipboard.writeText(DEFAULT_CSSDA_TEAMS_SIGNUP_URL);
      setCopiedTeams(true);
      pushToast({ message: t.auth.teamsLinkCopied, variant: 'success' });
      setTimeout(() => setCopiedTeams(false), 2000);
    } catch {
      pushToast({ message: DEFAULT_CSSDA_TEAMS_SIGNUP_URL, variant: 'info' });
    }
  };

  return (
    <div className={cn('flex flex-col gap-6', className)}>
      {/* Centered login-05 brand header */}
      <div className="flex flex-col items-center gap-2.5 text-center">
        <RideMateLogo className="size-11 rounded-[var(--radius-container)]" />
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {mode === 'signin' ? t.auth.titleSignIn : t.auth.titleSignUp}
        </h1>
        <p className="max-w-md text-sm leading-relaxed text-ink-soft">
          {t.auth.subtitle}
        </p>
      </div>

      {/* Mode Switcher — Sign In vs Sign Up via Microsoft Teams */}
      <Tabs
        value={mode}
        onValueChange={(next) => {
          if (next === 'signin' || next === 'signup') {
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

        {/* TAB 1: CSSDA Email + 6-Digit InputOTP */}
        <TabsContent value="signin" className="mt-6">
          <AnimatePresence mode="wait" initial={false}>
            {!codeStep ? (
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
                <Field data-invalid={Boolean(fieldEmailError) || undefined}>
                  <FieldLabel htmlFor="cssda-email">
                    {t.auth.emailLabel}
                  </FieldLabel>
                  <Input
                    id="cssda-email"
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

                <Field>
                  <Button
                    type="submit"
                    variant="primary"
                    size="touch"
                    loading={formBusy}
                    className="w-full"
                  >
                    <Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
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
                    {t.auth.goToTeamsLink}
                  </button>
                </FieldDescription>

                {(mockMode || allowPilotSignIn) && (
                  <>
                    <FieldSeparator>{t.auth.pilotQuickLabel}</FieldSeparator>
                    <Field className="gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="default"
                        loading={pilotBusy}
                        onClick={onPilotSignIn}
                        className="w-full"
                      >
                        <ShieldCheck
                          className="h-4 w-4 text-brand"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {t.auth.pilotButton}
                      </Button>
                      <FieldDescription className="text-center text-xs text-ink-soft">
                        {t.auth.pilotHelper}
                      </FieldDescription>
                    </Field>
                  </>
                )}
              </FieldGroup>
              </motion.form>
            ) : (
              <motion.form
                key="signin-otp"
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
                      <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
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
            )}
          </AnimatePresence>
        </TabsContent>

        {/* TAB 2: Sign Up via Microsoft Teams (CSSDA) */}
        <TabsContent value="signup" className="mt-6">
          <div className="space-y-5 rounded-[var(--radius-container)] border border-border bg-surface p-6">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface-muted">
                <MicrosoftTeamsLogo className="size-6" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-ink">
                  {t.auth.teamsTitle}
                </h2>
                <p className="text-sm leading-relaxed text-ink-soft">
                  {t.auth.teamsBody}
                </p>
              </div>
            </div>

            <ol className="space-y-2.5 text-sm text-ink">
              {t.auth.teamsSteps.map((step, index) => (
                <li key={index} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-muted font-mono text-xs font-semibold text-ink">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed text-ink-soft">{step}</span>
                </li>
              ))}
            </ol>

            <div className="space-y-2.5 pt-1">
              <a
                href={DEFAULT_CSSDA_TEAMS_SIGNUP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 min-h-[48px] w-full items-center justify-center gap-2.5 rounded-[var(--radius-control)] bg-brand px-5 text-sm font-semibold text-brand-fg transition-colors duration-150 hover:bg-brand-hover"
              >
                <MicrosoftTeamsLogo className="size-4" />
                <span>{t.auth.teamsButton}</span>
                <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </a>

              <Tooltip content={t.auth.teamsCopyLink}>
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  onClick={() => void handleCopyTeamsLink()}
                  className="w-full"
                >
                  <motion.span
                    key={copiedTeams ? 'copied' : 'copy'}
                    initial={{ scale: 0.72 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                    className="inline-flex"
                  >
                    {copiedTeams ? (
                      <Check
                        className="h-4 w-4 text-success"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy
                        className="h-4 w-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    )}
                  </motion.span>
                  <span>{t.auth.teamsCopyLink}</span>
                </Button>
              </Tooltip>
            </div>

            <p className="text-center text-xs text-ink-soft">
              {t.auth.teamsHelperNote}
            </p>
          </div>

          <p className="mt-5 text-center text-sm text-ink-soft">
            {t.auth.alreadyHaveAccountPrompt}{' '}
            <button
              type="button"
              onClick={() => onModeChange('signin')}
              className="font-medium text-brand underline-offset-4 hover:underline"
            >
              {t.auth.backToSignInLink}
            </button>
          </p>
        </TabsContent>
      </Tabs>

      {/* Bottom Legal Footer (login-05 pattern) */}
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

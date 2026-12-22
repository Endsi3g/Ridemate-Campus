'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MailCheck,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { UserProfile } from '@/components/types';
import { RideMateLogo } from '@/components/BrandLogos';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ProgressSteps } from '@/components/ui/progress-steps';
import { getApiClient, type ApiError } from '@/lib/api/client';
import {
  isAcceptedMemberEmail,
  isValidEmailAddress,
} from '@/lib/ridemate-rules';
import { cn } from '@/lib/utils';

type ResetStage = 'email' | 'verify_and_reset' | 'direct_reset' | 'done';
type VerifiedMode = 'code' | 'token' | 'admin_reset';

function evaluatePasswordStrength(password: string, confirmPassword: string) {
  const hasMinLength = password.length >= 8 && password.length <= 128;
  const hasMixedCase = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const hasNumberOrSymbol = /[\d\W_]/.test(password);
  const passwordsMatch =
    password.length > 0 && password === confirmPassword;

  let score = 0;
  if (hasMinLength) score += 1;
  if (hasMixedCase) score += 1;
  if (hasNumberOrSymbol) score += 1;
  if (password.length >= 12) score += 1;

  return {
    hasMinLength,
    hasMixedCase,
    hasNumberOrSymbol,
    passwordsMatch,
    score,
  };
}

export function ResetPasswordView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useThemeLocale();
  const { refreshAll } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const initialEmail = searchParams.get('email') || '';
  const tokenParam = searchParams.get('token') || '';
  const shouldInspectOnMount =
    Boolean(tokenParam) ||
    Boolean(initialEmail && isAcceptedMemberEmail(initialEmail));

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [stage, setStage] = useState<ResetStage>('email');
  const [verifiedMode, setVerifiedMode] = useState<VerifiedMode>('code');
  const [resetToken, setResetToken] = useState(tokenParam);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [signedInUser, setSignedInUser] = useState<UserProfile | null>(null);

  const [inspecting, setInspecting] = useState(shouldInspectOnMount);
  const [busy, setBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deliveryUnavailable, setDeliveryUnavailable] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!shouldInspectOnMount) return;
    let active = true;

    void api
      .inspectPasswordReset({
        email: initialEmail || undefined,
        token: tokenParam || undefined,
      })
      .then((res) => {
        if (!active) return;
        setErrorMsg(null);
        if (res.email) setEmail(res.email);
        if (tokenParam) {
          if (res.valid && res.mode === 'token') {
            setResetToken(tokenParam);
            setVerifiedMode('token');
            setStage('direct_reset');
          } else {
            setErrorMsg(t.auth.passwordReset.invalidTokenError);
            setStage('email');
          }
        } else if (res.valid && res.mode === 'admin_reset') {
          setVerifiedMode('admin_reset');
          setStage('direct_reset');
        }
      })
      .catch(() => {
        if (!active) return;
        if (tokenParam) {
          setErrorMsg(t.auth.passwordReset.invalidTokenError);
        }
      })
      .finally(() => {
        if (active) setInspecting(false);
      });

    return () => {
      active = false;
    };
  }, [
    api,
    initialEmail,
    shouldInspectOnMount,
    tokenParam,
    t.auth.passwordReset.invalidTokenError,
  ]);

  const strength = evaluatePasswordStrength(newPassword, confirmPassword);
  const strengthLabel =
    strength.score >= 3
      ? t.auth.passwordReset.strengthStrong
      : strength.score === 2
        ? t.auth.passwordReset.strengthMedium
        : t.auth.passwordReset.strengthWeak;

  const strengthBarClass =
    strength.score >= 3
      ? 'bg-success'
      : strength.score === 2
        ? 'bg-warning'
        : 'bg-danger';

  const currentStepIndex =
    stage === 'email'
      ? 0
      : stage === 'verify_and_reset'
        ? 1
        : 2;

  const mapResetError = (err: ApiError): string => {
    switch (err.code) {
      case 'invalid_email':
        return t.auth.invalidEmailError;
      case 'cssda_domain_required':
        return t.auth.cssdaDomainError;
      case 'invalid_password_format':
        return t.auth.passwordMinLengthError;
      case 'too_many_attempts':
        return err.retryAfterSeconds
          ? t.auth.otpCooldownError(err.retryAfterSeconds)
          : t.auth.tooManyAttemptsError;
      case 'invalid_reset_token':
        return t.auth.passwordReset.invalidTokenError;
      case 'reset_verification_required':
        return t.auth.passwordReset.verificationRequiredError;
      case 'invalid_code':
        return t.auth.invalidCodeError;
      case 'email_delivery_unavailable':
        return t.auth.passwordReset.deliveryUnavailableHint;
      default:
        return err.isOffline
          ? t.errors.offlineAction
          : err.message || t.errors.networkAction;
    }
  };

  const handleRequestStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDeliveryUnavailable(false);

    const trimmedEmail = email.trim();
    if (!isValidEmailAddress(trimmedEmail)) {
      setErrorMsg(t.auth.invalidEmailError);
      return;
    }
    if (!isAcceptedMemberEmail(trimmedEmail)) {
      setErrorMsg(t.auth.cssdaDomainError);
      return;
    }

    setBusy(true);
    try {
      const inspection = await api.inspectPasswordReset({ email: trimmedEmail });
      if (inspection.valid && inspection.mode === 'admin_reset') {
        setVerifiedMode('admin_reset');
        setStage('direct_reset');
        return;
      }

      const req = await api.requestPasswordReset({
        email: trimmedEmail,
        locale,
      });
      if (req.setupReady) {
        setVerifiedMode('admin_reset');
        setStage('direct_reset');
        return;
      }

      setVerifiedMode('code');
      setPreviewCode(req.previewCode ?? null);
      setCode('');
      setResendCooldown(45);
      setStage('verify_and_reset');
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'email_delivery_unavailable') {
        setDeliveryUnavailable(true);
      } else {
        setErrorMsg(mapResetError(apiErr));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || busy) return;
    setErrorMsg(null);
    setDeliveryUnavailable(false);
    setBusy(true);
    try {
      const req = await api.requestPasswordReset({
        email: email.trim(),
        locale,
      });
      if (req.setupReady) {
        setVerifiedMode('admin_reset');
        setStage('direct_reset');
        return;
      }
      setPreviewCode(req.previewCode ?? null);
      setResendCooldown(45);
      pushToast({ message: t.auth.codeSentHint, variant: 'info' });
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'email_delivery_unavailable') {
        setDeliveryUnavailable(true);
      } else {
        setErrorMsg(mapResetError(apiErr));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim();
    if (!isValidEmailAddress(trimmedEmail) || !isAcceptedMemberEmail(trimmedEmail)) {
      setErrorMsg(t.auth.cssdaDomainError);
      return;
    }

    if (verifiedMode === 'code' && code.trim().length < 4) {
      setErrorMsg(t.auth.invalidCodeError);
      return;
    }

    if (!strength.hasMinLength) {
      setErrorMsg(t.auth.passwordMinLengthError);
      return;
    }

    if (!strength.passwordsMatch) {
      setErrorMsg(t.auth.passwordMismatchError);
      return;
    }

    setBusy(true);
    try {
      const res = await api.confirmPasswordReset({
        email: trimmedEmail,
        password: newPassword,
        code: verifiedMode === 'code' ? code.trim() : undefined,
        token: verifiedMode === 'token' ? resetToken : undefined,
      });
      await refreshAll();
      setSignedInUser(res.user);
      setStage('done');
      pushToast({
        message: t.auth.passwordReset.successTitle,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(mapResetError(apiErr));
    } finally {
      setBusy(false);
    }
  };

  const renderStrengthAndChecklist = () => (
    <div className="space-y-2.5 rounded-[var(--radius-control)] border border-border bg-surface-muted/60 p-3.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-ink-soft">
          {t.auth.passwordReset.strengthLabel}
        </span>
        <span className="font-semibold text-ink">{strengthLabel}</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((bar) => (
          <span
            key={bar}
            className={cn(
              'h-1.5 rounded-full transition-colors',
              strength.score >= bar ? strengthBarClass : 'bg-border'
            )}
          />
        ))}
      </div>
      <ul className="grid gap-1.5 pt-1 text-xs sm:grid-cols-2">
        {[
          { ok: strength.hasMinLength, label: t.auth.passwordReset.ruleMinLength },
          { ok: strength.hasMixedCase, label: t.auth.passwordReset.ruleMixedCase },
          {
            ok: strength.hasNumberOrSymbol,
            label: t.auth.passwordReset.ruleNumberOrSymbol,
          },
          { ok: strength.passwordsMatch, label: t.auth.passwordReset.ruleMatch },
        ].map((rule) => (
          <li
            key={rule.label}
            className={cn(
              'flex items-center gap-1.5 transition-colors',
              rule.ok ? 'text-success font-medium' : 'text-ink-soft'
            )}
          >
            <Check
              className={cn(
                'h-3.5 w-3.5 shrink-0',
                rule.ok ? 'opacity-100' : 'opacity-30'
              )}
              strokeWidth={2.2}
              aria-hidden="true"
            />
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  const renderNewPasswordInputs = () => (
    <>
      <Field>
        <FieldLabel htmlFor="reset-new-password">
          {t.auth.passwordReset.newPasswordLabel}
        </FieldLabel>
        <div className="relative">
          <Input
            id="reset-new-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={t.auth.passwordPlaceholder}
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
      </Field>

      <Field>
        <FieldLabel htmlFor="reset-confirm-password">
          {t.auth.passwordReset.confirmNewPasswordLabel}
        </FieldLabel>
        <Input
          id="reset-confirm-password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder={t.auth.passwordConfirmPlaceholder}
          className="h-11 rounded-[var(--radius-control)] border-border bg-surface px-3.5 text-sm text-ink"
        />
      </Field>

      {renderStrengthAndChecklist()}
    </>
  );

  return (
    <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-xl flex-col justify-center px-4 py-10 sm:px-6">
      <div className="min-w-0 space-y-6 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-xs sm:p-8">
        <div className="space-y-4 text-center">
          <Link
            href="/auth?mode=signin"
            className="inline-flex flex-col items-center gap-2 focus-visible:outline-2 focus-visible:outline-brand"
          >
            <RideMateLogo className="size-10" />
          </Link>
          <div className="space-y-1">
            <div className="flex justify-center">
              <Badge variant="neutral" className="gap-1.5">
                <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.auth.passwordReset.pageTitle}</span>
              </Badge>
            </div>
            <h1 className="font-heading text-2xl font-bold tracking-tight text-ink">
              {t.auth.passwordReset.pageTitle}
            </h1>
            <p className="text-sm text-ink-soft">
              {t.auth.passwordReset.pageSubtitle}
            </p>
          </div>

          {stage !== 'done' && (
            <ProgressSteps
              steps={[
                t.auth.passwordReset.stepEmailLabel,
                t.auth.passwordReset.stepVerifyLabel,
                t.auth.passwordReset.stepNewPasswordLabel,
              ]}
              currentIndex={currentStepIndex}
              onSelectStep={(idx) => {
                if (idx === 0 && verifiedMode !== 'token') {
                  setStage('email');
                  setErrorMsg(null);
                  setDeliveryUnavailable(false);
                }
              }}
            />
          )}
        </div>

        {inspecting ? (
          <div className="flex items-center justify-center py-8 text-sm text-ink-soft">
            {t.common.loading}
          </div>
        ) : stage === 'done' ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
              <CheckCircle2 className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-heading text-lg font-semibold text-ink">
                {t.auth.passwordReset.successTitle}
              </h2>
              <p className="text-sm text-ink-soft">
                {t.auth.passwordReset.successBody}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button
                type="button"
                variant="primary"
                className="flex-1"
                onClick={() =>
                  router.push(signedInUser?.role === 'admin' ? '/admin' : '/')
                }
              >
                <span>{t.auth.passwordReset.continueToAppCta}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Button>
              <Link
                href="/auth?mode=signin"
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-[var(--radius-control)] border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
              >
                {t.auth.passwordReset.backToSignInCta}
              </Link>
            </div>
          </div>
        ) : stage === 'email' ? (
          <form onSubmit={handleRequestStep} className="space-y-4">
            <FieldGroup className="gap-4">
              <Field data-invalid={Boolean(errorMsg) || undefined}>
                <FieldLabel htmlFor="reset-email">
                  {t.auth.emailLabel}
                </FieldLabel>
                <Input
                  id="reset-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                    if (deliveryUnavailable) setDeliveryUnavailable(false);
                  }}
                  placeholder={t.auth.emailPlaceholder}
                  className="h-11 rounded-[var(--radius-control)] border-border bg-surface px-3.5 font-mono text-sm text-ink"
                />
                <FieldDescription className="text-xs text-ink-soft">
                  {t.auth.cssdaAllowedDomainsHint}
                </FieldDescription>
                {errorMsg && <FieldError>{errorMsg}</FieldError>}
              </Field>
            </FieldGroup>

            {deliveryUnavailable && (
              <Alert className="border-warning/40 bg-warning/10 text-ink">
                <MailCheck className="h-4 w-4 text-warning" strokeWidth={1.75} aria-hidden="true" />
                <AlertTitle>{t.auth.emailDeliveryUnavailableError}</AlertTitle>
                <AlertDescription>
                  {t.auth.passwordReset.deliveryUnavailableHint}
                </AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              variant="primary"
              loading={busy}
              className="w-full"
            >
              <span>{t.auth.passwordReset.continueButton}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Button>

            <div className="pt-1 text-center">
              <Link
                href="/auth?mode=signin"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.auth.passwordReset.backToSignInCta}</span>
              </Link>
            </div>
          </form>
        ) : stage === 'verify_and_reset' ? (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <Alert className="border-brand/30 bg-brand/5 text-ink">
              <MailCheck className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
              <AlertTitle>{email.trim()}</AlertTitle>
              <AlertDescription>
                {t.auth.passwordReset.codeSentNotice(email.trim())}
              </AlertDescription>
            </Alert>

            {previewCode && (
              <Alert className="border-warning/40 bg-warning/10 text-ink">
                <AlertTitle>{t.auth.previewCodeNotice}</AlertTitle>
                <AlertDescription className="font-mono text-base font-bold tracking-widest">
                  {previewCode}
                </AlertDescription>
              </Alert>
            )}

            <FieldGroup className="gap-4">
              <Field>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="reset-otp-code">
                    {t.auth.passwordReset.resetCodeLabel}
                  </FieldLabel>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || busy}
                    onClick={() => void handleResendCode()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {resendCooldown > 0
                        ? t.auth.resendCodeCooldown(resendCooldown)
                        : t.auth.resendCodeButton}
                    </span>
                  </button>
                </div>
                <Input
                  id="reset-otp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  required
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\s+/g, ''));
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={t.auth.passwordReset.resetCodePlaceholder}
                  className="h-11 rounded-[var(--radius-control)] border-border bg-surface px-3.5 font-mono text-base tracking-widest text-ink"
                />
              </Field>

              {renderNewPasswordInputs()}
            </FieldGroup>

            {errorMsg && (
              <Alert variant="destructive">
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              variant="primary"
              loading={busy}
              className="w-full"
            >
              <span>{t.auth.passwordReset.submitResetButton}</span>
            </Button>

            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setStage('email');
                  setErrorMsg(null);
                }}
                className="font-medium text-ink-soft hover:text-ink"
              >
                {t.auth.passwordReset.changeEmailCta}
              </button>
              <Link
                href="/auth?mode=signin"
                className="font-medium text-ink-soft hover:text-ink"
              >
                {t.auth.passwordReset.backToSignInCta}
              </Link>
            </div>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <Alert className="border-success/40 bg-success/10 text-ink">
              <ShieldCheck className="h-4 w-4 text-success" strokeWidth={1.75} aria-hidden="true" />
              <AlertTitle>{email.trim()}</AlertTitle>
              <AlertDescription>
                {verifiedMode === 'token'
                  ? t.auth.passwordReset.tokenVerifiedNotice
                  : t.auth.passwordReset.adminUnlockedNotice}
              </AlertDescription>
            </Alert>

            <FieldGroup className="gap-4">
              {renderNewPasswordInputs()}
            </FieldGroup>

            {errorMsg && (
              <Alert variant="destructive">
                <AlertDescription>{errorMsg}</AlertDescription>
              </Alert>
            )}

            <Button
              type="submit"
              variant="primary"
              loading={busy}
              className="w-full"
            >
              <span>{t.auth.passwordReset.submitResetButton}</span>
            </Button>

            <div className="pt-1 text-center">
              <Link
                href="/auth?mode=signin"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.auth.passwordReset.backToSignInCta}</span>
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

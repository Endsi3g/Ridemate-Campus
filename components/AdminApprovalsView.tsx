'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  MailCheck,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AccountApprovalStatus,
  AdminMemberItem,
  DriverApprovalStatus,
} from '@/components/types';
import { useThemeLocale } from '@/components/providers/ThemeLocaleProvider';
import { useRideMateStore } from '@/components/providers/RideMateStoreProvider';
import { useToast } from '@/components/providers/ToastProvider';
import { useAppRouter } from '@/components/layout/RouteTransitionProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LoadingStateCard } from '@/components/ui/loading-state-card';
import { getApiClient, type ApiError } from '@/lib/api/client';
import { formatRideDate } from '@/lib/i18n';
import {
  formatSafetyCaseReference,
  groupSchoolsByCategory,
  isAcceptedMemberEmail,
  isValidEmailAddress,
  localizeSchoolName,
  type ReportReason,
  type ReportTargetType,
} from '@/lib/ridemate-rules';
import { cn } from '@/lib/utils';

type MemberFilter = 'pending' | 'drivers' | 'approved' | 'rejected' | 'all';

function accountStatusVariant(
  status: AccountApprovalStatus
): 'warning' | 'success' | 'danger' {
  if (status === 'approved') return 'success';
  if (status === 'rejected') return 'danger';
  return 'warning';
}

function driverStatusVariant(
  status: DriverApprovalStatus
): 'neutral' | 'warning' | 'success' | 'danger' {
  if (status === 'approved') return 'success';
  if (status === 'pending') return 'warning';
  if (status === 'rejected') return 'danger';
  return 'neutral';
}

export function AdminApprovalsView() {
  const router = useAppRouter();
  const { t, locale } = useThemeLocale();
  const {
    currentUser,
    sessionReady,
    schools,
    adminMembers,
    adminReports,
    openReportsCount,
    refreshAdminMembers,
    refreshAll,
  } = useRideMateStore();
  const { pushToast } = useToast();
  const api = getApiClient();

  const [filter, setFilter] = useState<MemberFilter>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyMemberId, setBusyMemberId] = useState<number | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<AdminMemberItem | null>(null);
  const [memberToResetPassword, setMemberToResetPassword] =
    useState<AdminMemberItem | null>(null);
  const [resetPasswordResult, setResetPasswordResult] = useState<{
    email: string;
    resetLink?: string;
    emailDelivered: boolean;
  } | null>(null);
  const [copiedResetLink, setCopiedResetLink] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reportFilter, setReportFilter] = useState<
    'all' | 'open' | 'reviewed' | 'resolved'
  >('all');
  const [reportBusyId, setReportBusyId] = useState<number | null>(null);

  const [preauthorizeOpen, setPreauthorizeOpen] = useState(false);
  const [preEmail, setPreEmail] = useState('');
  const [preFirstName, setPreFirstName] = useState('');
  const [preLastName, setPreLastName] = useState('');
  const [preSchoolId, setPreSchoolId] = useState<number | null>(null);
  const [preRole, setPreRole] = useState<'passenger' | 'driver' | 'both'>('both');
  const [preNote, setPreNote] = useState('');
  const [preTouchedEmail, setPreTouchedEmail] = useState(false);
  const [preTouchedFirstName, setPreTouchedFirstName] = useState(false);
  const [preSubmitError, setPreSubmitError] = useState<string | null>(null);
  const [preBusy, setPreBusy] = useState(false);

  const effectiveSchoolId = preSchoolId ?? schools[0]?.id ?? null;
  const groupedSchools = useMemo(
    () => groupSchoolsByCategory(schools, locale),
    [schools, locale]
  );

  const preEmailError = (() => {
    if (preSubmitError === t.auth.invalidEmailError || preSubmitError === t.auth.cssdaDomainError) {
      return preSubmitError;
    }
    if (!preTouchedEmail || !preEmail.trim()) return undefined;
    if (!isValidEmailAddress(preEmail)) return t.auth.invalidEmailError;
    if (!isAcceptedMemberEmail(preEmail)) return t.auth.cssdaDomainError;
    return undefined;
  })();

  const preFirstNameError = (() => {
    if (preSubmitError === t.auth.signupFirstNameError) return preSubmitError;
    if (!preTouchedFirstName) return undefined;
    if (preFirstName.trim().length < 2) return t.auth.signupFirstNameError;
    return undefined;
  })();

  const preBannerError =
    preSubmitError &&
    preSubmitError !== preEmailError &&
    preSubmitError !== preFirstNameError
      ? preSubmitError
      : null;

  const stats = useMemo(() => {
    const pending = adminMembers.filter(
      (m) =>
        m.accountApprovalStatus === 'pending' ||
        m.driverApprovalStatus === 'pending'
    ).length;
    const approvedStudents = adminMembers.filter(
      (m) => m.accountApprovalStatus === 'approved'
    ).length;
    const approvedDrivers = adminMembers.filter(
      (m) => m.driverApprovalStatus === 'approved'
    ).length;
    return {
      pending,
      approvedStudents,
      approvedDrivers,
      total: adminMembers.length,
      openReports: openReportsCount,
    };
  }, [adminMembers, openReportsCount]);

  const filteredReports = useMemo(() => {
    const base =
      reportFilter === 'all'
        ? adminReports
        : adminReports.filter((r) => r.status === reportFilter);
    const statusOrder: Record<string, number> = {
      open: 0,
      reviewed: 1,
      resolved: 2,
    };
    return [...base].sort(
      (a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9)
    );
  }, [adminReports, reportFilter]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    return adminMembers.filter((member) => {
      if (filter === 'pending') {
        if (
          member.accountApprovalStatus !== 'pending' &&
          member.driverApprovalStatus !== 'pending'
        ) {
          return false;
        }
      } else if (filter === 'drivers') {
        if (
          member.commuteRole === 'passenger' &&
          member.driverApprovalStatus === 'none'
        ) {
          return false;
        }
      } else if (filter === 'approved') {
        if (member.accountApprovalStatus !== 'approved') return false;
      } else if (filter === 'rejected') {
        if (
          member.accountApprovalStatus !== 'rejected' &&
          member.driverApprovalStatus !== 'rejected'
        ) {
          return false;
        }
      }

      if (!q) return true;
      const haystack =
        `${member.firstName} ${member.lastName} ${member.schoolEmail} ${member.schoolName ?? ''}`
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
      return haystack.includes(q);
    });
  }, [adminMembers, filter, searchQuery]);

  if (!sessionReady) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <LoadingStateCard fullHeight={false} />
      </div>
    );
  }

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 sm:px-6">
        <EmptyState
          variant="no-permission"
          title={t.adminApprovals.noPermissionTitle}
          body={t.adminApprovals.noPermissionBody}
          actionLabel={t.adminApprovals.noPermissionCta}
          onAction={() => router.push('/')}
        />
      </div>
    );
  }

  const handleUpdateMember = async (
    member: AdminMemberItem,
    patch: {
      accountApprovalStatus?: AccountApprovalStatus;
      driverApprovalStatus?: DriverApprovalStatus;
      role?: 'student' | 'admin';
      resetPassword?: boolean;
      approvalNote?: string;
    }
  ) => {
    setBusyMemberId(member.id);
    setActionError(null);
    try {
      const res = await api.updateAdminMemberApproval(member.id, patch);
      await refreshAdminMembers();
      if (patch.resetPassword) {
        setMemberToResetPassword(null);
        setCopiedResetLink(false);
        setResetPasswordResult({
          email: member.schoolEmail,
          resetLink: res.resetLink,
          emailDelivered: Boolean(res.emailDelivered),
        });
      }
      pushToast({ message: t.adminApprovals.updatedToast, variant: 'success' });
    } catch (err) {
      const apiErr = err as ApiError;
      setActionError(
        apiErr.isOffline
          ? t.errors.offlineAction
          : apiErr.message || t.errors.networkAction
      );
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleRemoveMember = async (member: AdminMemberItem) => {
    setBusyMemberId(member.id);
    setActionError(null);
    try {
      await api.deleteAdminMember(member.id);
      await refreshAdminMembers();
      pushToast({ message: t.adminApprovals.removedToast, variant: 'success' });
    } catch (err) {
      const apiErr = err as ApiError;
      setActionError(
        apiErr.isOffline
          ? t.errors.offlineAction
          : apiErr.message || t.errors.networkAction
      );
    } finally {
      setBusyMemberId(null);
      setMemberToRemove(null);
    }
  };

  const handlePreauthorizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPreSubmitError(null);
    if (preFirstName.trim().length < 2) {
      setPreSubmitError(t.auth.signupFirstNameError);
      return;
    }
    if (!isValidEmailAddress(preEmail)) {
      setPreSubmitError(t.auth.invalidEmailError);
      return;
    }
    if (!isAcceptedMemberEmail(preEmail)) {
      setPreSubmitError(t.auth.cssdaDomainError);
      return;
    }
    setPreBusy(true);
    try {
      await api.preauthorizeAdminMember({
        email: preEmail.trim(),
        firstName: preFirstName.trim(),
        lastName: preLastName.trim() || undefined,
        schoolId: effectiveSchoolId,
        commuteRole: preRole,
        approvalNote: preNote.trim() || undefined,
      });
      setPreEmail('');
      setPreFirstName('');
      setPreLastName('');
      setPreNote('');
      setPreTouchedEmail(false);
      setPreTouchedFirstName(false);
      await refreshAll();
      pushToast({
        message: t.adminApprovals.preauthorizeSuccess,
        variant: 'success',
      });
    } catch (err) {
      const apiErr = err as ApiError;
      setPreSubmitError(
        apiErr.code === 'cssda_domain_required'
          ? t.auth.cssdaDomainError
          : apiErr.code === 'invalid_email'
            ? t.auth.invalidEmailError
            : apiErr.isOffline
              ? t.errors.offlineAction
              : apiErr.message || t.errors.networkAction
      );
    } finally {
      setPreBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-soft">
            <ShieldCheck className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            <span>{t.nav.admin}</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            {t.adminApprovals.heading}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-soft">
            {t.adminApprovals.subheading}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            onClick={() => setPreauthorizeOpen((prev) => !prev)}
          >
            {preauthorizeOpen ? (
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>
              {preauthorizeOpen
                ? t.adminApprovals.preauthorizeToggleClose
                : t.adminApprovals.preauthorizeToggleOpen}
            </span>
          </Button>
          <a
            href="#moderation-reports"
            onClick={() => {
              if (openReportsCount > 0) setReportFilter('open');
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
          >
            <ShieldAlert
              className={cn(
                'h-4 w-4',
                openReportsCount > 0 ? 'text-danger' : 'text-ink-soft'
              )}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{t.adminApprovals.openProfileModeration}</span>
            {openReportsCount > 0 && (
              <Badge variant="danger" className="font-mono text-[11px] tabular-nums">
                {openReportsCount}
              </Badge>
            )}
          </a>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
            <span>{t.adminApprovals.kpiPending}</span>
            <Clock className="h-4 w-4 text-warning" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {stats.pending}
          </p>
        </div>

        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
            <span>{t.adminApprovals.kpiApprovedStudents}</span>
            <UserCheck className="h-4 w-4 text-success" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {stats.approvedStudents}
          </p>
        </div>

        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
            <span>{t.adminApprovals.kpiApprovedDrivers}</span>
            <Car className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {stats.approvedDrivers}
          </p>
        </div>

        <div className="rounded-[var(--radius-container)] border border-border bg-surface p-4">
          <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
            <span>{t.adminApprovals.kpiTotalMembers}</span>
            <Users className="h-4 w-4 text-ink-soft" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
            {stats.total}
          </p>
        </div>

        <a
          href="#moderation-reports"
          onClick={() => {
            if (openReportsCount > 0) setReportFilter('open');
          }}
          className={cn(
            'rounded-[var(--radius-container)] border p-4 transition-colors hover:bg-surface-muted/60',
            stats.openReports > 0
              ? 'border-danger/40 bg-danger/5'
              : 'border-border bg-surface'
          )}
        >
          <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
            <span>{t.adminApprovals.kpiOpenReports}</span>
            <ShieldAlert
              className={cn(
                'h-4 w-4',
                stats.openReports > 0 ? 'text-danger' : 'text-ink-soft'
              )}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <p
            className={cn(
              'mt-2 font-mono text-2xl font-bold tabular-nums',
              stats.openReports > 0 ? 'text-danger' : 'text-ink'
            )}
          >
            {stats.openReports}
          </p>
        </a>
      </div>

      {/* Inline Pre-authorize Form */}
      {preauthorizeOpen && (
        <section className="rounded-[var(--radius-container)] border border-border bg-surface p-6">
          <div className="mb-5 space-y-1">
            <h2 className="font-display text-xl font-semibold text-ink">
              {t.adminApprovals.preauthorizeHeading}
            </h2>
            <p className="text-sm text-ink-soft">
              {t.adminApprovals.preauthorizeSubtitle}
            </p>
          </div>

          {preBannerError && (
            <ErrorBanner
              className="mb-4"
              whatHappened={t.errors.whatHappenedDefault}
              why={preBannerError}
              whatToDo={t.errors.networkAction}
            />
          )}

          <form
            onSubmit={handlePreauthorizeSubmit}
            noValidate
            className="max-w-[720px] space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field data-invalid={Boolean(preEmailError) || undefined}>
                <FieldLabel htmlFor="admin-pre-email">
                  {t.adminApprovals.preauthorizeEmailLabel}
                </FieldLabel>
                <Input
                  id="admin-pre-email"
                  type="email"
                  value={preEmail}
                  onChange={(e) => {
                    setPreTouchedEmail(false);
                    setPreSubmitError(null);
                    setPreEmail(e.target.value);
                  }}
                  onBlur={() => setPreTouchedEmail(true)}
                  placeholder={t.adminApprovals.preauthorizeEmailPlaceholder}
                  aria-invalid={Boolean(preEmailError) || undefined}
                  className="h-11 border-border bg-surface px-3.5 font-mono text-sm text-ink"
                />
                {preEmailError && <FieldError>{preEmailError}</FieldError>}
              </Field>

              <Field>
                <FieldLabel htmlFor="admin-pre-school">
                  {t.adminApprovals.preauthorizeSchoolLabel}
                </FieldLabel>
                <select
                  id="admin-pre-school"
                  value={effectiveSchoolId ?? ''}
                  onChange={(e) => setPreSchoolId(Number(e.target.value))}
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
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field data-invalid={Boolean(preFirstNameError) || undefined}>
                <FieldLabel htmlFor="admin-pre-firstname">
                  {t.adminApprovals.preauthorizeFirstNameLabel}
                </FieldLabel>
                <Input
                  id="admin-pre-firstname"
                  type="text"
                  maxLength={60}
                  value={preFirstName}
                  onChange={(e) => {
                    setPreTouchedFirstName(false);
                    setPreSubmitError(null);
                    setPreFirstName(e.target.value);
                  }}
                  onBlur={() => setPreTouchedFirstName(true)}
                  placeholder={t.adminApprovals.preauthorizeFirstNamePlaceholder}
                  aria-invalid={Boolean(preFirstNameError) || undefined}
                  className="h-11 border-border bg-surface px-3.5 text-sm text-ink"
                />
                {preFirstNameError && (
                  <FieldError>{preFirstNameError}</FieldError>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="admin-pre-lastname">
                  <span>{t.adminApprovals.preauthorizeLastNameLabel}</span>{' '}
                  <span className="font-normal text-ink-soft">
                    ({t.common.optionalTag})
                  </span>
                </FieldLabel>
                <Input
                  id="admin-pre-lastname"
                  type="text"
                  maxLength={60}
                  value={preLastName}
                  onChange={(e) => setPreLastName(e.target.value)}
                  placeholder={t.adminApprovals.preauthorizeLastNamePlaceholder}
                  className="h-11 border-border bg-surface px-3.5 text-sm text-ink"
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="admin-pre-role">
                  {t.adminApprovals.preauthorizeRoleLabel}
                </FieldLabel>
                <select
                  id="admin-pre-role"
                  value={preRole}
                  onChange={(e) =>
                    setPreRole(
                      e.target.value as 'passenger' | 'driver' | 'both'
                    )
                  }
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm text-ink focus:border-brand focus:outline-none"
                >
                  <option value="passenger">
                    {t.adminApprovals.roleLabels.passenger}
                  </option>
                  <option value="driver">
                    {t.adminApprovals.roleLabels.driver}
                  </option>
                  <option value="both">
                    {t.adminApprovals.roleLabels.both}
                  </option>
                </select>
              </Field>

              <Field>
                <FieldLabel htmlFor="admin-pre-note">
                  <span>{t.adminApprovals.preauthorizeNoteLabel}</span>{' '}
                  <span className="font-normal text-ink-soft">
                    ({t.common.optionalTag})
                  </span>
                </FieldLabel>
                <Input
                  id="admin-pre-note"
                  type="text"
                  maxLength={300}
                  value={preNote}
                  onChange={(e) => setPreNote(e.target.value)}
                  placeholder={t.adminApprovals.preauthorizeNotePlaceholder}
                  className="h-11 border-border bg-surface px-3.5 text-sm text-ink"
                />
              </Field>
            </div>

            <div className="pt-1">
              <Button type="submit" variant="primary" loading={preBusy}>
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.adminApprovals.preauthorizeSubmit}</span>
              </Button>
            </div>
          </form>
        </section>
      )}

      {actionError && (
        <ErrorBanner
          whatHappened={t.errors.whatHappenedDefault}
          why={actionError}
          whatToDo={t.errors.networkAction}
        />
      )}

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'pending', label: t.adminApprovals.filters.pending },
              { id: 'drivers', label: t.adminApprovals.filters.drivers },
              { id: 'approved', label: t.adminApprovals.filters.approved },
              { id: 'rejected', label: t.adminApprovals.filters.rejected },
              { id: 'all', label: t.adminApprovals.filters.all },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'min-h-[36px] rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150',
                filter === f.id
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-border bg-surface text-ink-soft hover:text-ink'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.adminApprovals.searchPlaceholder}
            aria-label={t.adminApprovals.searchPlaceholder}
            className="h-10 border-border bg-surface pl-9 pr-3 text-sm text-ink"
          />
        </div>
      </div>

      {/* Members List */}
      {filteredMembers.length === 0 ? (
        <EmptyState
          variant="no-results"
          title={t.adminApprovals.emptyTitle}
          body={t.adminApprovals.emptyBody}
        />
      ) : (
        <ul className="space-y-3">
          {filteredMembers.map((member) => {
            const isSelf = member.id === currentUser.id;
            const isBusy = busyMemberId === member.id;
            const fullName = `${member.firstName} ${member.lastName}`.trim();
            const isPendingAccount = member.accountApprovalStatus === 'pending';
            const isPendingDriver = member.driverApprovalStatus === 'pending';

            return (
              <li
                key={member.id}
                className="flex flex-col gap-4 rounded-[var(--radius-container)] border border-border bg-surface p-5"
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-ink">
                      {fullName}
                    </span>
                    <Badge variant={accountStatusVariant(member.accountApprovalStatus)}>
                      {t.adminApprovals.statusAccount[member.accountApprovalStatus]}
                    </Badge>
                    <Badge variant={driverStatusVariant(member.driverApprovalStatus)}>
                      {t.adminApprovals.statusDriver[member.driverApprovalStatus]}
                    </Badge>
                    <Badge variant="neutral">
                      {member.role === 'admin'
                        ? t.adminApprovals.roleLabels.admin
                        : t.adminApprovals.roleLabels[member.commuteRole]}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
                    <span className="font-mono text-ink">
                      {member.schoolEmail}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MailCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      {member.emailVerified
                        ? t.adminApprovals.emailVerifiedBadge
                        : t.adminApprovals.emailUnverifiedBadge}
                    </span>
                  </div>

                  <p className="text-xs text-ink-soft">
                    {member.schoolName ?? 'CSSDA'}
                    {member.vehicleModel && (
                      <span>
                        {' · '}
                        {t.adminApprovals.vehicleLabel} : {member.vehicleModel}
                        {member.vehicleColor ? ` (${member.vehicleColor})` : ''}
                      </span>
                    )}
                  </p>

                  {member.approvalNote && (
                    <p className="text-xs text-ink-soft">
                      <span className="font-medium text-ink">
                        {t.adminApprovals.noteLabel} :
                      </span>{' '}
                      {member.approvalNote}
                    </p>
                  )}
                </div>

                {!isSelf && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                    {member.role === 'admin' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="compact"
                        loading={isBusy}
                        onClick={() =>
                          void handleUpdateMember(member, {
                            role: 'student',
                          })
                        }
                      >
                        <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.adminApprovals.actions.revokeAdmin}</span>
                      </Button>
                    ) : (
                      <>
                    {isPendingAccount && isPendingDriver && (
                      <>
                        <Button
                          type="button"
                          variant="primary"
                          size="compact"
                          loading={isBusy}
                          onClick={() =>
                            void handleUpdateMember(member, {
                              accountApprovalStatus: 'approved',
                              driverApprovalStatus: 'approved',
                            })
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>{t.adminApprovals.actions.approveDriverAndStudent}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="compact"
                          loading={isBusy}
                          onClick={() =>
                            void handleUpdateMember(member, {
                              accountApprovalStatus: 'approved',
                              driverApprovalStatus: 'none',
                            })
                          }
                        >
                          <span>{t.adminApprovals.actions.approveStudent}</span>
                        </Button>
                      </>
                    )}

                    {isPendingAccount && !isPendingDriver && (
                      <Button
                        type="button"
                        variant="primary"
                        size="compact"
                        loading={isBusy}
                        onClick={() =>
                          void handleUpdateMember(member, {
                            accountApprovalStatus: 'approved',
                          })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.adminApprovals.actions.approveStudent}</span>
                      </Button>
                    )}

                    {!isPendingAccount && isPendingDriver && (
                      <Button
                        type="button"
                        variant="primary"
                        size="compact"
                        loading={isBusy}
                        onClick={() =>
                          void handleUpdateMember(member, {
                            accountApprovalStatus: 'approved',
                            driverApprovalStatus: 'approved',
                          })
                        }
                      >
                        <Car className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.adminApprovals.actions.approveDriver}</span>
                      </Button>
                    )}

                    {!isPendingAccount &&
                      !isPendingDriver &&
                      member.accountApprovalStatus === 'approved' &&
                      member.driverApprovalStatus !== 'approved' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="compact"
                          loading={isBusy}
                          onClick={() =>
                            void handleUpdateMember(member, {
                              driverApprovalStatus: 'approved',
                            })
                          }
                        >
                          <Car className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>{t.adminApprovals.actions.approveDriver}</span>
                        </Button>
                      )}

                    {member.driverApprovalStatus === 'approved' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="compact"
                        loading={isBusy}
                        onClick={() =>
                          void handleUpdateMember(member, {
                            driverApprovalStatus: 'none',
                          })
                        }
                      >
                        <span>{t.adminApprovals.actions.revokeDriver}</span>
                      </Button>
                    )}

                    {member.accountApprovalStatus === 'rejected' && (
                      <Button
                        type="button"
                        variant="primary"
                        size="compact"
                        loading={isBusy}
                        onClick={() =>
                          void handleUpdateMember(member, {
                            accountApprovalStatus: 'approved',
                            driverApprovalStatus:
                              member.commuteRole === 'passenger'
                                ? 'none'
                                : 'approved',
                          })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.adminApprovals.actions.reactivateStudent}</span>
                      </Button>
                    )}

                    {member.accountApprovalStatus === 'approved' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="compact"
                        loading={isBusy}
                        onClick={() =>
                          void handleUpdateMember(member, {
                            role: 'admin',
                          })
                        }
                      >
                        <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.adminApprovals.actions.grantAdmin}</span>
                      </Button>
                    )}

                    {member.accountApprovalStatus !== 'rejected' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="compact"
                        loading={isBusy}
                        onClick={() =>
                          void handleUpdateMember(member, {
                            accountApprovalStatus: 'rejected',
                            driverApprovalStatus:
                              member.driverApprovalStatus === 'pending'
                                ? 'rejected'
                                : member.driverApprovalStatus,
                          })
                        }
                        className="text-danger hover:bg-danger/10 hover:text-danger"
                      >
                        <Ban className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t.adminApprovals.actions.rejectAccess}</span>
                      </Button>
                    )}
                      </>
                    )}

                    <Button
                      type="button"
                      variant="outline"
                      size="compact"
                      loading={isBusy}
                      onClick={() => setMemberToResetPassword(member)}
                    >
                      <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.adminApprovals.actions.resetPassword}</span>
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="compact"
                      loading={isBusy}
                      onClick={() => setMemberToRemove(member)}
                      className="text-danger hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.adminApprovals.actions.removeMember}</span>
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Safety Reports Moderation Queue directly in /admin */}
      <section
        id="moderation-reports"
        className="scroll-mt-16 space-y-4 rounded-[var(--radius-container)] border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-ink">
              <ShieldAlert
                className={cn(
                  'h-5 w-5',
                  openReportsCount > 0 ? 'text-danger' : 'text-brand'
                )}
                aria-hidden="true"
              />
              <span>{t.adminApprovals.reportsSectionHeading}</span>
              {openReportsCount > 0 && (
                <Badge variant="danger" className="font-mono text-[11px] tabular-nums">
                  {openReportsCount}
                </Badge>
              )}
            </h2>
            <p className="text-sm text-ink-soft">{t.profile.moderationSubtitle}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: t.profile.filterAll },
                { id: 'open', label: t.profile.filterOpen },
                { id: 'reviewed', label: t.profile.filterReviewed },
                { id: 'resolved', label: t.profile.filterResolved },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={reportFilter === f.id}
                onClick={() => setReportFilter(f.id)}
                className={cn(
                  'min-h-[36px] rounded-[var(--radius-control)] border px-3 text-xs font-medium transition-colors duration-150',
                  reportFilter === f.id
                    ? 'border-brand bg-brand/10 text-brand'
                    : 'border-border bg-bg text-ink-soft hover:text-ink'
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredReports.length === 0 ? (
          <p className="text-sm text-ink-soft">{t.profile.moderationEmpty}</p>
        ) : (
          <ul className="space-y-3">
            {filteredReports.map((rep) => {
              const targetType = rep.targetType as ReportTargetType;
              const caseRef = formatSafetyCaseReference(targetType, rep.id);
              return (
                <li
                  key={rep.id}
                  className={cn(
                    'space-y-3 rounded-[var(--radius-control)] border bg-bg p-4',
                    rep.status === 'open' ? 'border-danger/35' : 'border-border'
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          rep.status === 'open'
                            ? 'danger'
                            : rep.status === 'reviewed'
                              ? 'warning'
                              : 'success'
                        }
                      >
                        {rep.status}
                      </Badge>
                      <Badge variant="neutral">
                        {t.adminApprovals.targetTypeLabels[targetType] ?? rep.targetType}
                      </Badge>
                      <span className="font-mono text-xs text-ink-soft">
                        {caseRef} · {formatRideDate(rep.createdAt, locale)}
                      </span>
                      <span className="text-xs text-ink-soft">
                        · {t.adminApprovals.reporterLabel(rep.reporterFirstName)}
                      </span>
                    </div>

                    {rep.targetType === 'offer' && rep.targetId > 0 && (
                      <Link
                        href={`/trajets/${rep.targetId}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                      >
                        <span>{t.myOffers.viewOffer}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    )}
                    {targetType === 'user' && rep.targetId > 0 && (
                      <Link
                        href={`/drivers/${rep.targetId}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                      >
                        <span>{t.messages.viewDriverLink}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    )}
                  </div>

                  <p className="text-sm font-semibold text-ink">
                    {t.report.reasons[rep.reason as ReportReason] ?? rep.reason}
                  </p>
                  {rep.details && (
                    <p className="text-sm text-ink-soft">{rep.details}</p>
                  )}

                  {rep.status !== 'resolved' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {rep.status === 'open' && (
                        <Button
                          variant="outline"
                          size="compact"
                          loading={reportBusyId === rep.id}
                          onClick={async () => {
                            setReportBusyId(rep.id);
                            try {
                              await api.updateReportStatus(rep.id, 'reviewed');
                              await refreshAll();
                            } finally {
                              setReportBusyId(null);
                            }
                          }}
                        >
                          {t.profile.markReviewed}
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="compact"
                        loading={reportBusyId === rep.id}
                        onClick={async () => {
                          setReportBusyId(rep.id);
                          try {
                            await api.updateReportStatus(rep.id, 'resolved');
                            await refreshAll();
                          } finally {
                            setReportBusyId(null);
                          }
                        }}
                      >
                        {t.profile.markResolved}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => {
          if (!open) setMemberToRemove(null);
        }}
        title={t.adminApprovals.removeConfirmTitle}
        description={
          memberToRemove
            ? t.adminApprovals.removeConfirmBody(memberToRemove.schoolEmail)
            : ''
        }
        confirmLabel={t.adminApprovals.removeConfirmCta}
        cancelLabel={t.common.cancel}
        destructive
        loading={
          memberToRemove !== null && busyMemberId === memberToRemove.id
        }
        onConfirm={() => {
          if (memberToRemove) {
            void handleRemoveMember(memberToRemove);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(memberToResetPassword)}
        onOpenChange={(open) => {
          if (!open) setMemberToResetPassword(null);
        }}
        title={t.adminApprovals.resetPasswordConfirmTitle}
        description={
          memberToResetPassword
            ? t.adminApprovals.resetPasswordConfirmBody(
                memberToResetPassword.schoolEmail
              )
            : ''
        }
        confirmLabel={t.adminApprovals.resetPasswordConfirmCta}
        cancelLabel={t.common.cancel}
        loading={
          memberToResetPassword !== null &&
          busyMemberId === memberToResetPassword.id
        }
        onConfirm={() => {
          if (memberToResetPassword) {
            void handleUpdateMember(memberToResetPassword, {
              resetPassword: true,
            });
          }
        }}
      />

      <Dialog
        open={Boolean(resetPasswordResult)}
        onOpenChange={(open) => {
          if (!open) {
            setResetPasswordResult(null);
            setCopiedResetLink(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t.adminApprovals.resetPasswordResultTitle}</DialogTitle>
            <DialogDescription>
              {resetPasswordResult
                ? resetPasswordResult.emailDelivered
                  ? t.adminApprovals.resetPasswordEmailSentBody(
                      resetPasswordResult.email
                    )
                  : t.adminApprovals.resetPasswordManualBody(
                      resetPasswordResult.email
                    )
                : ''}
            </DialogDescription>
          </DialogHeader>

          {resetPasswordResult?.resetLink && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-ink-soft">
                {t.adminApprovals.resetPasswordLinkLabel}
              </p>
              <Input
                readOnly
                value={resetPasswordResult.resetLink}
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 rounded-[var(--radius-control)] border-border bg-surface-muted px-3 font-mono text-xs text-ink"
              />
            </div>
          )}

          <DialogFooter className="gap-2 sm:justify-between">
            {resetPasswordResult?.resetLink ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="compact"
                  onClick={async () => {
                    if (!resetPasswordResult.resetLink) return;
                    try {
                      await navigator.clipboard.writeText(
                        resetPasswordResult.resetLink
                      );
                      setCopiedResetLink(true);
                    } catch {
                      // Clipboard blocked in non-HTTPS context; input remains selectable.
                    }
                  }}
                >
                  {copiedResetLink ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>
                    {copiedResetLink
                      ? t.adminApprovals.resetPasswordCopied
                      : t.adminApprovals.resetPasswordCopyLink}
                  </span>
                </Button>
                <Link
                  href={resetPasswordResult.resetLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.adminApprovals.resetPasswordOpenPage}</span>
                </Link>
              </div>
            ) : (
              <span />
            )}
            <Button
              type="button"
              variant="outline"
              size="compact"
              onClick={() => {
                setResetPasswordResult(null);
                setCopiedResetLink(false);
              }}
            >
              {t.common.close}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

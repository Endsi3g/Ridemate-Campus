import type {
  AccountApprovalStatus,
  AdminMemberItem,
  AdminReportItem,
  ChatMessage,
  ConversationSummary,
  CorridorAlertItem,
  DriverApprovalStatus,
  DriverDemandSignal,
  DriverFuelLedgerEntry,
  DriverLedgerSummary,
  DriverReadinessReport,
  DriverReview,
  DriverTrackRecord,
  GroundingCampusInfoResult,
  GroundingMeetingSpotsResult,
  NurturingStep,
  OfferSearchFilters,
  PassengerReview,
  PlannedRouteSummary,
  RegularRider,
  RideOffer,
  RideTemplate,
  SchoolItem,
  SeatBooking,
  UserProfile,
  VerifiedSchoolCandidate,
  WaitlistEntry,
} from '@/components/types';
import {
  ApiError,
  type BoardingMutationPayload,
  type BroadcastToOfferPayload,
  type CreateBookingPayload,
  type CreateOfferPayload,
  type PlanRoutePayload,
  type RideMateApiClient,
  type SaveRideTemplatePayload,
  type SeriesMutationPayload,
  type SessionPayload,
  type TransitionBookingOptions,
  type TripPhaseMutationPayload,
  type UpdateOfferPayload,
  type UpdateProfilePayload,
} from './types';
import {
  filterAndSortOffersAdvanced,
  formatSafetyCaseReference,
  type BookingTransitionAction,
  type Locale,
  type ReportReason,
  type ReportTargetType,
} from '@/lib/ridemate-rules';

const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Production-grade HTTP implementation of RideMateApiClient.
 * Uses HttpOnly SameSite cookies (`credentials: 'same-origin'`) with optional
 * Bearer fallback so authenticated sessions survive full page reloads.
 */
export class HttpApiClient implements RideMateApiClient {
  readonly mode = 'http' as const;
  private token: string | null = null;

  private headers(): HeadersInit {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.token) {
      h.Authorization = `Bearer ${this.token}`;
    }
    return h;
  }

  private async request<T>(url: string, init?: RequestInit): Promise<T> {
    let res: Response;
    const signal =
      init?.signal ??
      (typeof AbortSignal !== 'undefined' &&
      typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
        : undefined);

    try {
      res = await fetch(url, {
        ...init,
        credentials: 'same-origin',
        signal,
        headers: { ...this.headers(), ...(init?.headers ?? {}) },
      });
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      throw new ApiError(
        isAbort ? 'Request timed out' : 'Network request failed',
        {
          code: isAbort ? 'request_timeout' : 'network_error',
          status: 0,
          isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
        }
      );
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const retryHeader = res.headers.get('Retry-After');
      const retryAfterSeconds =
        typeof data?.retryAfterSeconds === 'number'
          ? data.retryAfterSeconds
          : retryHeader && /^\d+$/.test(retryHeader.trim())
            ? Number(retryHeader.trim())
            : undefined;
      throw new ApiError(
        data?.message || data?.error || `Request failed (${res.status})`,
        {
          code: typeof data?.error === 'string' ? data.error : 'request_failed',
          status: res.status,
          details: data?.errors,
          retryAfterSeconds,
        }
      );
    }
    return data as T;
  }

  async getSession(): Promise<SessionPayload> {
    const fetchMe = () =>
      this.request<{
        authenticated?: boolean;
        user: UserProfile | null;
        schools?: SchoolItem[];
        blockedUsers?: Array<{ id: number; firstName: string; schoolName: string }>;
      }>('/api/auth/me?optional=1');

    try {
      let me: Awaited<ReturnType<typeof fetchMe>>;
      try {
        me = await fetchMe();
      } catch (firstErr) {
        if (firstErr instanceof ApiError && firstErr.status >= 500) {
          await new Promise((resolve) => setTimeout(resolve, 300));
          me = await fetchMe();
        } else {
          throw firstErr;
        }
      }
      if (!me.user) {
        this.token = null;
      }
      let schools = me.schools ?? [];
      if (schools.length === 0) {
        const schoolsRes = await this.request<{ schools: SchoolItem[] }>(
          '/api/schools'
        ).catch(() => ({ schools: [] as SchoolItem[] }));
        schools = schoolsRes.schools ?? [];
      }
      return {
        token: me.user ? (this.token ?? 'cookie-session') : null,
        user: me.user ?? null,
        schools,
        blockedUsers: me.user ? (me.blockedUsers ?? []) : [],
      };
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        this.token = null;
        const schoolsRes = await this.request<{ schools: SchoolItem[] }>(
          '/api/schools'
        ).catch(() => ({ schools: [] as SchoolItem[] }));
        return {
          token: null,
          user: null,
          schools: schoolsRes.schools ?? [],
          blockedUsers: [],
        };
      }
      throw err;
    }
  }

  async signInPilot(
    role?: 'student' | 'admin'
  ): Promise<{ token: string; user: UserProfile }> {
    const data = await this.request<{ token: string; user: UserProfile }>(
      '/api/auth/school-verify',
      {
        method: 'POST',
        body: JSON.stringify({ action: 'pilot', ...(role ? { role } : {}) }),
      }
    );
    this.token = data.token;
    return data;
  }

  async authenticateWithPassword(params: {
    email: string;
    password: string;
    registrationMode: 'signin' | 'signup' | 'setup_password';
    firstName?: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
    locale?: Locale;
  }): Promise<{ token: string; user: UserProfile }> {
    const data = await this.request<{ token: string; user: UserProfile }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ provider: 'email', ...params }),
      }
    );
    this.token = data.token;
    return data;
  }

  async requestEmailVerification(params: {
    email: string;
    firstName?: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
    registrationMode?: 'signin' | 'signup';
    locale?: Locale;
  }) {
    return this.request<{
      ok: boolean;
      codeSent: boolean;
      isCampusDomain: boolean;
      previewCode?: string;
    }>('/api/auth/school-verify', {
      method: 'POST',
      body: JSON.stringify({ action: 'request', ...params }),
    });
  }

  async verifyEmailCode(params: { email: string; code: string }) {
    const data = await this.request<{ token: string; user: UserProfile }>(
      '/api/auth/school-verify',
      {
        method: 'POST',
        body: JSON.stringify({ action: 'confirm', ...params }),
      }
    );
    this.token = data.token;
    return data;
  }

  async inspectPasswordReset(params: { email?: string; token?: string }) {
    return this.request<{
      valid: boolean;
      mode: 'token' | 'admin_reset' | 'code';
      reason?: string;
      email?: string;
      setupRequired: boolean;
      emailProviderConfigured: boolean;
    }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ action: 'inspect', ...params }),
    });
  }

  async requestPasswordReset(params: { email: string; locale?: Locale }) {
    return this.request<{
      ok: boolean;
      setupReady: boolean;
      codeSent: boolean;
      delivered?: boolean;
      previewCode?: string;
      previewResetLink?: string;
    }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ action: 'request', ...params }),
    });
  }

  async confirmPasswordReset(params: {
    email: string;
    password: string;
    code?: string;
    token?: string;
  }) {
    const data = await this.request<{
      ok: true;
      token: string;
      user: UserProfile;
    }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ action: 'confirm', ...params }),
    });
    this.token = data.token;
    return data;
  }

  async signOut(): Promise<void> {
    try {
      await this.request<{ signedOut: true }>('/api/auth/logout', {
        method: 'POST',
      });
    } catch {
      // Proceed with local cleanup even if offline
    } finally {
      this.token = null;
    }
  }

  async updateProfile(payload: UpdateProfilePayload) {
    return this.request<{ user: UserProfile }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async exportPersonalData(): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>('/api/auth/me/export');
  }

  async deleteAccount(): Promise<{ deleted: true }> {
    const res = await this.request<{ deleted: true }>('/api/auth/me', {
      method: 'DELETE',
    });
    this.token = null;
    return res;
  }

  async listSchools(): Promise<SchoolItem[]> {
    const data = await this.request<{ schools: SchoolItem[] }>('/api/schools');
    return data.schools ?? [];
  }

  async searchSchools(params: {
    query: string;
    city?: string;
    locale?: Locale;
  }) {
    return this.request<{
      candidates: VerifiedSchoolCandidate[];
      existingMatches: SchoolItem[];
      usedGooglePlaces: boolean;
    }>('/api/schools/verify', {
      method: 'POST',
      body: JSON.stringify({ action: 'search', ...params }),
    });
  }

  async registerSchool(params: {
    name: string;
    formattedAddress?: string;
    placeId?: string;
    lat?: number;
    lng?: number;
    institutionType?: string;
    verifiedByGoogle?: boolean;
  }) {
    return this.request<{ school: SchoolItem; created: boolean }>(
      '/api/schools/verify',
      {
        method: 'POST',
        body: JSON.stringify({ action: 'register', ...params }),
      }
    );
  }

  async listPublicOffers(filters: OfferSearchFilters = {}): Promise<RideOffer[]> {
    const qs = new URLSearchParams();
    if (filters.departure) qs.set('departure', filters.departure);
    if (filters.destination) qs.set('destination', filters.destination);
    if (filters.date) qs.set('date', filters.date);
    if (filters.sameSchoolOnly) qs.set('sameSchool', '1');
    if (filters.nonSmoking) qs.set('nonSmoking', '1');
    const data = await this.request<{ offers: RideOffer[] }>(
      `/api/offers${qs.toString() ? `?${qs.toString()}` : ''}`
    );
    return filterAndSortOffersAdvanced(data.offers ?? [], filters);
  }

  async getOffer(id: number): Promise<RideOffer | null> {
    try {
      const data = await this.request<{ offer: RideOffer }>(`/api/offers/${id}`);
      return data.offer ?? null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  }

  async listMyOffers(): Promise<RideOffer[]> {
    const data = await this.request<{ offers: RideOffer[] }>('/api/offers?mine=1');
    return data.offers ?? [];
  }

  async createOffer(payload: CreateOfferPayload): Promise<{ offers: RideOffer[] }> {
    const data = await this.request<{ offers?: RideOffer[]; offer?: RideOffer }>(
      '/api/offers',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (Array.isArray(data.offers) && data.offers.length > 0) {
      return { offers: data.offers };
    }
    return { offers: data.offer ? [data.offer] : [] };
  }

  async updateOffer(payload: UpdateOfferPayload): Promise<{ offer: RideOffer }> {
    return this.request<{ offer: RideOffer }>(`/api/offers/${payload.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async adjustOfferSeats(
    offerId: number,
    delta: -1 | 1
  ): Promise<{ offer: RideOffer }> {
    return this.request<{ offer: RideOffer }>(`/api/offers/${offerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ seatDelta: delta }),
    });
  }

  async markOfferCompleted(offerId: number): Promise<{ offer: RideOffer }> {
    return this.request<{ offer: RideOffer }>(`/api/offers/${offerId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'complete' }),
    });
  }

  async deleteOffer(offerId: number): Promise<{ deleted: true }> {
    return this.request<{ deleted: true }>(`/api/offers/${offerId}`, {
      method: 'DELETE',
    });
  }

  async republishOffer(offerId: number): Promise<{ offer: RideOffer }> {
    const source = await this.getOffer(offerId);
    if (!source) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
    const res = await this.createOffer({
      departure: source.departure,
      destination: source.destination,
      departureLat: source.departureLat,
      departureLng: source.departureLng,
      destinationLat: source.destinationLat,
      destinationLng: source.destinationLng,
      departureTime: tomorrow,
      seats: Math.max(1, source.seats),
      description: source.description,
      vehicleModel: source.vehicleModel,
      vehicleColor: source.vehicleColor,
      ridePreferences: source.ridePreferences,
    });
    return { offer: res.offers[0] };
  }

  async listBookings(): Promise<SeatBooking[]> {
    const data = await this.request<{ bookings: SeatBooking[] }>('/api/bookings');
    return data.bookings ?? [];
  }

  async createBookingRequest(payload: CreateBookingPayload) {
    return this.request<{ booking: SeatBooking; conversationId: number }>(
      '/api/bookings',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  async transitionBooking(
    bookingId: number,
    action: BookingTransitionAction,
    options?: TransitionBookingOptions
  ) {
    return this.request<{ booking: SeatBooking; offer: RideOffer }>(
      `/api/bookings/${bookingId}`,
      { method: 'PATCH', body: JSON.stringify({ action, ...(options ?? {}) }) }
    );
  }

  // Driver Suite v4 HTTP endpoints
  async updateDriverReadiness(payload: UpdateProfilePayload) {
    return this.request<{ user: UserProfile; readiness: DriverReadinessReport }>(
      '/api/driver/readiness',
      { method: 'PATCH', body: JSON.stringify(payload) }
    );
  }

  async listRideTemplates(): Promise<RideTemplate[]> {
    const data = await this.request<{ templates: RideTemplate[] }>(
      '/api/driver/templates'
    );
    return data.templates ?? [];
  }

  async saveRideTemplate(payload: SaveRideTemplatePayload) {
    return this.request<{ template: RideTemplate }>('/api/driver/templates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteRideTemplate(templateId: string) {
    return this.request<{ deleted: true }>(
      `/api/driver/templates?id=${encodeURIComponent(templateId)}`,
      { method: 'DELETE' }
    );
  }

  async getCorridorDemand(params: {
    origin: string;
    destination: string;
  }): Promise<DriverDemandSignal> {
    const qs = new URLSearchParams({
      origin: params.origin,
      destination: params.destination,
    });
    return this.request<DriverDemandSignal>(
      `/api/driver/demand?${qs.toString()}`
    );
  }

  async mutateOfferSeries(payload: SeriesMutationPayload) {
    return this.request<{
      affectedOffers: RideOffer[];
      notifiedPassengersCount: number;
    }>(`/api/driver/series/${encodeURIComponent(payload.seriesId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async broadcastToOfferPassengers(payload: BroadcastToOfferPayload) {
    return this.request<{ sentCount: number; conversationIds: number[] }>(
      `/api/driver/offers/${payload.offerId}/broadcast`,
      { method: 'POST', body: JSON.stringify(payload) }
    );
  }

  async updateTripPhase(payload: TripPhaseMutationPayload) {
    return this.request<{
      offer: RideOffer;
      bookings: SeatBooking[];
      ledgerEntry?: DriverFuelLedgerEntry | null;
    }>(`/api/driver/offers/${payload.offerId}/trip-phase`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async updatePassengerBoarding(payload: BoardingMutationPayload) {
    return this.request<{ booking: SeatBooking }>(
      `/api/driver/offers/${payload.offerId}/boarding`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    );
  }

  async listOfferWaitlist(offerId: number): Promise<WaitlistEntry[]> {
    const data = await this.request<{ waitlist: WaitlistEntry[] }>(
      `/api/driver/offers/${offerId}/waitlist`
    );
    return data.waitlist ?? [];
  }

  async joinOfferWaitlist(params: {
    offerId: number;
    seatsRequested: number;
    meetingSpotLabel: string;
  }) {
    return this.request<{ entry: WaitlistEntry }>(
      `/api/driver/offers/${params.offerId}/waitlist`,
      { method: 'POST', body: JSON.stringify(params) }
    );
  }

  async leaveOfferWaitlist(offerId: number) {
    return this.request<{ left: true }>(
      `/api/driver/offers/${offerId}/waitlist`,
      { method: 'DELETE' }
    );
  }

  async promoteWaitlistEntry(offerId: number, entryId: string) {
    return this.request<{ booking: SeatBooking; offer: RideOffer }>(
      `/api/driver/offers/${offerId}/waitlist`,
      { method: 'PATCH', body: JSON.stringify({ entryId, action: 'promote' }) }
    );
  }

  async listDriverLedger(period: 'month' | 'term' | 'all' = 'all') {
    return this.request<{
      entries: DriverFuelLedgerEntry[];
      summary: DriverLedgerSummary;
    }>(`/api/driver/ledger?period=${period}`);
  }

  async setLedgerSettled(entryId: string, settledOffApp: boolean) {
    return this.request<{ entry: DriverFuelLedgerEntry }>('/api/driver/ledger', {
      method: 'PATCH',
      body: JSON.stringify({ entryId, settledOffApp }),
    });
  }

  async listRegularRiders(): Promise<RegularRider[]> {
    const data = await this.request<{ regulars: RegularRider[] }>(
      '/api/driver/regulars'
    );
    return data.regulars ?? [];
  }

  async upsertRegularRider(params: {
    passengerId: number;
    autoAccept?: boolean;
  }) {
    return this.request<{ regular: RegularRider }>('/api/driver/regulars', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async removeRegularRider(passengerId: number) {
    return this.request<{ removed: true }>(
      `/api/driver/regulars?passengerId=${passengerId}`,
      { method: 'DELETE' }
    );
  }

  async submitPassengerReview(params: {
    bookingId: number;
    rating: number;
    tags: Array<'punctual' | 'respectful' | 'clear_comms'>;
    comment: string;
  }) {
    return this.request<{ review: PassengerReview }>(
      '/api/driver/reviews/passenger',
      { method: 'POST', body: JSON.stringify(params) }
    );
  }

  async replyToDriverReview(params: { reviewId: string; reply: string }) {
    return this.request<{ review: DriverReview }>('/api/driver/reviews/reply', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async listFavorites() {
    return this.request<{ favoriteIds: number[]; offers: RideOffer[] }>(
      '/api/favorites'
    );
  }

  async addFavorite(offerId: number) {
    return this.request<{ saved: true; offerId: number }>('/api/favorites', {
      method: 'POST',
      body: JSON.stringify({ offerId }),
    });
  }

  async removeFavorite(offerId: number) {
    return this.request<{ saved: false; offerId: number }>(
      `/api/favorites?offerId=${offerId}`,
      { method: 'DELETE' }
    );
  }

  async listConversations(): Promise<ConversationSummary[]> {
    const data = await this.request<{ conversations: ConversationSummary[] }>(
      '/api/conversations'
    );
    return data.conversations ?? [];
  }

  async getMessages(conversationId: number) {
    return this.request<{ isBlocked: boolean; messages: ChatMessage[] }>(
      `/api/conversations/${conversationId}/messages`
    );
  }

  async startConversation(params: { offerId: number; initialMessage?: string }) {
    return this.request<{ conversationId: number }>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async sendMessage(conversationId: number, body: string) {
    return this.request<{ message: ChatMessage }>(
      `/api/conversations/${conversationId}/messages`,
      { method: 'POST', body: JSON.stringify({ body }) }
    );
  }

  async editMessage(conversationId: number, messageId: number, body: string) {
    return this.request<{ message: ChatMessage }>(
      `/api/conversations/${conversationId}/messages/${messageId}`,
      { method: 'PATCH', body: JSON.stringify({ body }) }
    );
  }

  async deleteMessage(conversationId: number, messageId: number) {
    return this.request<{ deleted: true; message: ChatMessage }>(
      `/api/conversations/${conversationId}/messages/${messageId}`,
      { method: 'DELETE' }
    );
  }

  async markConversationRead(conversationId: number): Promise<void> {
    await this.request<{ readAt: string }>(
      `/api/conversations/${conversationId}/read`,
      { method: 'POST' }
    );
  }

  async getRealtimeConversationSubscription(
    conversationId: number
  ): Promise<{ url: string; sealed: unknown } | null> {
    try {
      const data = await this.request<{
        ok: boolean;
        url?: string | null;
        sealed?: unknown;
      }>(`/api/realtime/conversations/${conversationId}`, {
        method: 'POST',
      });
      if (!data.ok || !data.url || !data.sealed) return null;
      return { url: data.url, sealed: data.sealed };
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 503 || err.status === 404 || err.status === 0)
      ) {
        return null;
      }
      return null;
    }
  }

  async getDriverProfile(driverId: number): Promise<DriverTrackRecord | null> {
    try {
      const data = await this.request<{ driver: DriverTrackRecord }>(
        `/api/drivers/${driverId}`
      );
      return data.driver ?? null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }
  }

  async submitDriverReview(params: {
    driverId: number;
    bookingId: number;
    rating: number;
    comment: string;
  }) {
    return this.request<{ review: DriverReview }>(
      `/api/drivers/${params.driverId}/reviews`,
      {
        method: 'POST',
        body: JSON.stringify({
          bookingId: params.bookingId,
          rating: params.rating,
          comment: params.comment,
        }),
      }
    );
  }

  async blockUser(blockedId: number) {
    return this.request<{ blocked: true; blockedId: number }>('/api/blocks', {
      method: 'POST',
      body: JSON.stringify({ blockedId }),
    });
  }

  async unblockUser(blockedId: number) {
    return this.request<{ unblocked: true; blockedId: number }>(
      `/api/blocks?blockedId=${blockedId}`,
      { method: 'DELETE' }
    );
  }

  async createReport(params: {
    targetType: ReportTargetType;
    targetId: number;
    reason: ReportReason;
    details?: string;
  }) {
    const data = await this.request<{
      report: AdminReportItem;
      caseRef?: string;
    }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return {
      report: data.report,
      caseRef:
        data.caseRef ??
        formatSafetyCaseReference(params.targetType, data.report.id),
    };
  }

  async listAdminReports(): Promise<AdminReportItem[]> {
    const data = await this.request<{ reports: AdminReportItem[] }>('/api/reports');
    return data.reports ?? [];
  }

  async updateReportStatus(id: number, status: 'reviewed' | 'resolved') {
    return this.request<{ report: AdminReportItem }>('/api/reports', {
      method: 'PATCH',
      body: JSON.stringify({ id, status }),
    });
  }

  async listAdminMembers(): Promise<AdminMemberItem[]> {
    const data = await this.request<{ members: AdminMemberItem[] }>(
      '/api/admin/members'
    );
    return data.members ?? [];
  }

  async preauthorizeAdminMember(params: {
    email: string;
    firstName: string;
    lastName?: string;
    schoolId?: number | null;
    commuteRole: 'passenger' | 'driver' | 'both';
    approvalNote?: string;
  }): Promise<{ member: AdminMemberItem; created: boolean }> {
    return this.request<{ member: AdminMemberItem; created: boolean }>(
      '/api/admin/members',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    );
  }

  async updateAdminMemberApproval(
    id: number,
    params: {
      accountApprovalStatus?: AccountApprovalStatus;
      driverApprovalStatus?: DriverApprovalStatus;
      role?: 'student' | 'admin';
      resetPassword?: boolean;
      approvalNote?: string;
    }
  ): Promise<{
    member: AdminMemberItem;
    resetLink?: string;
    emailDelivered?: boolean;
  }> {
    return this.request<{
      member: AdminMemberItem;
      resetLink?: string;
      emailDelivered?: boolean;
    }>(`/api/admin/members/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(params),
    });
  }

  async deleteAdminMember(
    id: number
  ): Promise<{ deleted: boolean; id: number }> {
    return this.request<{ deleted: boolean; id: number }>(
      `/api/admin/members/${id}`,
      {
        method: 'DELETE',
      }
    );
  }

  async planRoute(payload: PlanRoutePayload): Promise<PlannedRouteSummary> {
    const data = await this.request<{ route: PlannedRouteSummary }>(
      '/api/routes/plan',
      { method: 'POST', body: JSON.stringify(payload) }
    );
    return data.route;
  }

  async listNurturing(locale: Locale) {
    return this.request<{ enrolled: boolean; sequence: NurturingStep[] }>(
      `/api/nurturing?locale=${locale}`
    );
  }

  async subscribeNurturing(params: {
    email: string;
    firstName?: string;
    schoolName?: string;
    commuteRole?: 'driver' | 'passenger' | 'both';
    locale?: Locale;
  }) {
    return this.request<{ enrolled: boolean; sequence: NurturingStep[] }>(
      '/api/nurturing',
      { method: 'POST', body: JSON.stringify(params) }
    );
  }

  async listCorridorAlerts(): Promise<CorridorAlertItem[]> {
    const data = await this.request<{ alerts: CorridorAlertItem[] }>(
      '/api/corridor-alerts'
    );
    return data.alerts ?? [];
  }

  async createCorridorAlert(params: {
    origin: string;
    destination: string;
    campus?: string;
  }): Promise<CorridorAlertItem> {
    const data = await this.request<{ alert: CorridorAlertItem }>(
      '/api/corridor-alerts',
      { method: 'POST', body: JSON.stringify(params) }
    );
    return data.alert;
  }

  async getMeetingSpots(params: {
    location: string;
    destination?: string;
    lat?: number;
    lng?: number;
    locale?: Locale;
  }) {
    return this.request<GroundingMeetingSpotsResult>(
      '/api/grounding/meeting-spots',
      { method: 'POST', body: JSON.stringify(params) }
    );
  }

  async getCampusInfo(params: {
    mode: 'transit' | 'rules';
    departure?: string;
    destination?: string;
    locale?: Locale;
  }) {
    return this.request<GroundingCampusInfoResult>(
      '/api/grounding/campus-info',
      { method: 'POST', body: JSON.stringify(params) }
    );
  }
}

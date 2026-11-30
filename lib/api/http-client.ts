import type {
  AdminReportItem,
  ChatMessage,
  ConversationSummary,
  CorridorAlertItem,
  DriverReview,
  DriverTrackRecord,
  GroundingCampusInfoResult,
  GroundingMeetingSpotsResult,
  NurturingStep,
  OfferSearchFilters,
  PlannedRouteSummary,
  RideOffer,
  SchoolItem,
  SeatBooking,
  UserProfile,
  VerifiedSchoolCandidate,
} from '@/components/types';
import {
  ApiError,
  type CreateBookingPayload,
  type CreateOfferPayload,
  type PlanRoutePayload,
  type RideMateApiClient,
  type SessionPayload,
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

/**
 * Contract-compatible HTTP implementation for reconnecting the real backend
 * when NEXT_PUBLIC_USE_MOCK_DATA=false.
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
    try {
      res = await fetch(url, {
        ...init,
        headers: { ...this.headers(), ...(init?.headers ?? {}) },
      });
    } catch {
      throw new ApiError('Network request failed', {
        code: 'network_error',
        status: 0,
        isOffline: typeof navigator !== 'undefined' && !navigator.onLine,
      });
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(data?.error || `Request failed (${res.status})`, {
        code: typeof data?.error === 'string' ? data.error : 'request_failed',
        status: res.status,
        details: data?.errors,
      });
    }
    return data as T;
  }

  async getSession(): Promise<SessionPayload> {
    const schoolsRes = await this.request<{ schools: SchoolItem[] }>('/api/schools');
    if (!this.token) {
      return {
        token: null,
        user: null,
        schools: schoolsRes.schools ?? [],
        blockedUsers: [],
      };
    }
    try {
      const me = await this.request<{
        user: UserProfile;
        schools: SchoolItem[];
        blockedUsers: Array<{ id: number; firstName: string; schoolName: string }>;
      }>('/api/auth/me');
      return {
        token: this.token,
        user: me.user,
        schools: me.schools ?? schoolsRes.schools ?? [],
        blockedUsers: me.blockedUsers ?? [],
      };
    } catch {
      this.token = null;
      return {
        token: null,
        user: null,
        schools: schoolsRes.schools ?? [],
        blockedUsers: [],
      };
    }
  }

  async signInPilot(): Promise<{ token: string; user: UserProfile }> {
    const data = await this.request<{ token: string; user: UserProfile }>(
      '/api/auth/school-verify',
      { method: 'POST', body: JSON.stringify({ action: 'pilot' }) }
    );
    this.token = data.token;
    return data;
  }

  async signInOAuth(
    provider: 'google' | 'apple'
  ): Promise<{ token: string; user: UserProfile }> {
    const [{ signInWithPopup }, fb] = await Promise.all([
      import('firebase/auth'),
      import('@/src/lib/firebase'),
    ]);
    const auth = fb.getClientFirebaseAuth();
    if (!auth) {
      throw new ApiError('Firebase Auth not configured', {
        code: 'firebase_unavailable',
        status: 500,
      });
    }
    const authProvider =
      provider === 'google'
        ? fb.getGoogleAuthProvider()
        : fb.getAppleAuthProvider();
    const cred = await signInWithPopup(auth, authProvider);
    const idToken = await cred.user.getIdToken();
    this.token = idToken;
    const me = await this.request<{ user: UserProfile }>('/api/auth/me');
    return { token: idToken, user: me.user };
  }

  async requestEmailVerification(params: {
    email: string;
    firstName?: string;
    schoolId?: number | null;
    commuteRole?: 'driver' | 'passenger' | 'both';
    nurturingOptIn?: boolean;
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

  async signOut(): Promise<void> {
    this.token = null;
    try {
      const [{ signOut }, fb] = await Promise.all([
        import('firebase/auth'),
        import('@/src/lib/firebase'),
      ]);
      const auth = fb.getClientFirebaseAuth();
      if (auth) await signOut(auth);
    } catch {
      // Ignore client Firebase sign-out fallback
    }
  }

  async updateProfile(payload: UpdateProfilePayload) {
    return this.request<{ user: UserProfile }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async exportPersonalData(): Promise<Record<string, unknown>> {
    const me = await this.request<Record<string, unknown>>('/api/auth/me');
    return { exportedAt: new Date().toISOString(), ...me };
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
    const data = await this.request<{ offer: RideOffer }>('/api/offers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return { offers: [data.offer] };
  }

  async updateOffer(payload: UpdateOfferPayload): Promise<{ offer: RideOffer }> {
    return this.request<{ offer: RideOffer }>(`/api/offers/${payload.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async adjustOfferSeats(offerId: number, delta: -1 | 1): Promise<{ offer: RideOffer }> {
    const current = await this.getOffer(offerId);
    if (!current) {
      throw new ApiError('Offer not found', { code: 'not_found', status: 404 });
    }
    const nextSeats = Math.max(0, Math.min(6, current.seats + delta));
    return this.updateOffer({
      id: offerId,
      seats: nextSeats,
      status: nextSeats === 0 ? 'full' : 'open',
    });
  }

  async markOfferCompleted(offerId: number): Promise<{ offer: RideOffer }> {
    return this.updateOffer({ id: offerId, status: 'full' });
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
    try {
      const data = await this.request<{ bookings: SeatBooking[] }>('/api/bookings');
      return data.bookings ?? [];
    } catch {
      return [];
    }
  }

  async createBookingRequest(payload: CreateBookingPayload) {
    const conv = await this.startConversation({
      offerId: payload.offerId,
      initialMessage: payload.note,
    });
    return {
      conversationId: conv.conversationId,
      booking: {
        id: Date.now(),
        offerId: payload.offerId,
        conversationId: conv.conversationId,
        passengerId: 0,
        passenger: { id: 0, firstName: '', schoolName: '' },
        driverId: 0,
        seatsRequested: payload.seatsRequested,
        meetingSpotId: payload.meetingSpotId,
        meetingSpotLabel: payload.meetingSpotLabel,
        note: payload.note,
        status: 'pending' as const,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
  }

  async transitionBooking(bookingId: number, action: BookingTransitionAction) {
    return this.request<{ booking: SeatBooking; offer: RideOffer }>(
      `/api/bookings/${bookingId}`,
      { method: 'PATCH', body: JSON.stringify({ action }) }
    );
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

  async markConversationRead(): Promise<void> {
    // Supported natively once backend read_at column is added
  }

  async getDriverProfile(driverId: number): Promise<DriverTrackRecord | null> {
    try {
      const data = await this.request<{ driver: DriverTrackRecord }>(
        `/api/drivers/${driverId}`
      );
      return data.driver ?? null;
    } catch {
      return null;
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
      { method: 'POST', body: JSON.stringify(params) }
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
    const data = await this.request<{ report: AdminReportItem }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return {
      report: data.report,
      caseRef: formatSafetyCaseReference(params.targetType, data.report.id),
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
    const data = await this.request<{ sequence: NurturingStep[] }>(
      '/api/nurturing',
      { method: 'POST', body: JSON.stringify(params) }
    );
    return { enrolled: true, sequence: data.sequence ?? [] };
  }

  async listCorridorAlerts(): Promise<CorridorAlertItem[]> {
    return [];
  }

  async createCorridorAlert(params: {
    origin: string;
    destination: string;
    campus?: string;
  }): Promise<CorridorAlertItem> {
    return {
      id: `alert-${Date.now()}`,
      ...params,
      createdAt: new Date().toISOString(),
    };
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

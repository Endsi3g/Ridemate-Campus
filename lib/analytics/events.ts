export type AnalyticsEventName =
  | 'page_viewed'
  | 'search_performed'
  | 'search_zero_results'
  | 'offer_viewed'
  | 'booking_requested'
  | 'booking_accepted'
  | 'booking_declined'
  | 'booking_cancelled'
  | 'ride_completed'
  | 'review_published'
  | 'publish_step_viewed'
  | 'publish_completed'
  | 'favorite_toggled'
  | 'corridor_alert_created'
  | 'law25_export'
  | 'demo_persona_switched'
  | 'api_error';

export interface AnalyticsEvent {
  id: string;
  name: AnalyticsEventName;
  timestamp: string;
  props?: Record<string, string | number | boolean | null | undefined>;
}

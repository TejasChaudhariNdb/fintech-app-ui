import posthog from 'posthog-js';

export type AnalyticsEvent =
  // ── Existing events ────────────────────────────────────────────────────────
  | { name: 'landing_page_view'; properties?: { signup_source?: string; referral_code?: string } }
  | { name: 'signup_started'; properties?: { signup_source?: string; referral_code?: string } }
  | { name: 'signup_completed'; properties: { email?: string; signup_source?: string; referral_code?: string } }
  | { name: 'portfolio_created'; properties: { source: 'plaid' | 'manual' | 'demo' | 'cams' | 'csv' | 'stocks'; asset_count: number } }
  | { name: 'first_stock_added'; properties: { symbol: string; asset_class: string } }
  | { name: 'ai_insight_viewed'; properties: { insight_id: string; insight_type: string } }
  | { name: 'weekly_summary_clicked'; properties: { medium: 'email' | 'push'; cohort_week: string } }
  | { name: 'returned_next_day'; properties?: Record<string, any> }
  // ── Onboarding & Activation funnel events ──────────────────────────────────
  | { name: 'onboarding_step_shown'; properties: { step: number; step_name: string } }
  | { name: 'onboarding_step_skipped'; properties?: { from_step?: number } }
  | { name: 'onboarding_step_completed'; properties: { step: number; method: 'cams' | 'manual' | 'csv' | 'stocks' | 'demo' } }
  | { name: 'import_screen_viewed'; properties: { source: string } }
  | { name: 'cas_upload_started'; properties: { format: 'CAS' | 'CSV'; file_size?: number } }
  | { name: 'cas_upload_failed'; properties: { format: 'CAS' | 'CSV'; reason: string; error_code?: string; status_code?: number } }
  | { name: 'cas_upload_duplicate'; properties: { format: 'CAS' | 'CSV'; profile_id?: string } }
  | { name: 'cas_upload_succeeded'; properties: { format: 'CAS' | 'CSV'; schemes_count?: number; new_transactions?: number; pan_established?: boolean } }
  | { name: 'activation_completed'; properties: { activation_type: 'mf' | 'stock' | 'demo'; source: 'cams' | 'manual' | 'csv' | 'demo'; asset_count?: number } }
  // ── Auth page events ───────────────────────────────────────────────────────
  /** User landed on /auth */
  | { name: 'auth_page_viewed'; properties?: { referrer?: string } }
  /** User submitted email in Step 1 */
  | { name: 'auth_email_submitted'; properties: { email_domain: string } }
  /** Backend confirmed email exists → Login step shown */
  | { name: 'auth_existing_user_detected'; properties: { email_domain: string } }
  /** Backend confirmed email is new → Register step shown */
  | { name: 'auth_new_user_detected'; properties: { email_domain: string } }
  /** Email check failed (network / API error) */
  | { name: 'auth_email_check_failed'; properties: { reason: string } }
  /** User successfully signed in */
  | { name: 'auth_login_success'; properties: { method: 'email' | 'google' } }
  /** Login attempt failed */
  | { name: 'auth_login_failed'; properties: { method: 'email' | 'google'; reason: string } }
  /** User successfully reactivated their account */
  | { name: 'auth_reactivation_success'; properties: { method: 'email' | 'google' } }
  /** User successfully created a new account */
  | { name: 'auth_register_success'; properties: { method: 'email' | 'google' } }
  /** Registration attempt failed */
  | { name: 'auth_register_failed'; properties: { method: 'email' | 'google'; reason: string } }
  /** User clicked "Continue with Google" */
  | { name: 'auth_google_clicked'; properties?: { step?: 'email' } }
  /** User clicked "Use a different email or Google" — went back to Step 1 */
  | { name: 'auth_back_clicked'; properties: { from_step: 'login' | 'register' } }
  /** User clicked "Try Demo Account" */
  | { name: 'auth_demo_clicked'; properties?: Record<string, never> }
  | { name: 'play_rate_prompt'; properties: { action: 'shown' | 'rate' | 'later' } };

export function casFailureCode(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('already assigned')) return 'PAN_ASSIGNED_OTHER_PROFILE';
  if (m.includes('does not match') && m.includes('pan')) return 'PAN_PROFILE_MISMATCH';
  if (m.includes('nsdl / cdsl')) return 'DEMAT_CAS';
  if (m.includes('no folios')) return 'NO_FOLIOS_SUMMARY_CAS';
  if (m.includes('no pan')) return 'NO_PAN_IN_STATEMENT';
  if (m.includes('password')) return 'BAD_PDF_PASSWORD';
  if (m.includes('issuer') || m.includes('identify') || m.includes('not a cams or kfintech')) return 'UNKNOWN_CAS_ISSUER';
  if (m.includes('date')) return 'CSV_MISSING_DATE';
  if (m.includes('column') || m.includes('header')) return 'CSV_BAD_COLUMNS';
  if (m.includes('failed to fetch') || m.includes('network')) return 'NETWORK';
  if (m.includes('duplicate') || m.includes('already exist')) return 'DUPLICATE';
  if (m.includes('something went wrong')) return 'SERVER_ERROR';
  return 'OTHER';
}

class AnalyticsService {
  private isInitialized = false;

  init() {
    if (typeof window === 'undefined' || this.isInitialized) return;

    // Defensive polyfill for any webview/extension calling closeMobileMenu globally
    (window as any).closeMobileMenu = (window as any).closeMobileMenu || function () { };

    // Completely disable PostHog analytics and session recording on localhost / local environments
    const isLocalhost =
      window.location.hostname === 'localhost'
    if (isLocalhost) {
      return;
    }

    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://e.arthavi.com';
    const uiHost = process.env.NEXT_PUBLIC_POSTHOG_UI_HOST || 'https://us.posthog.com';

    if (!key) {
      console.warn('PostHog Key missing. Analytics disabled in this session.');
      return;
    }

    posthog.init(key, {
      api_host: host,
      ui_host: uiHost,
      persistence: 'cookie',
      cross_subdomain_cookie: true,
      disable_session_recording: false,
      session_recording: {
        maskAllInputs: true,
      },
      autocapture: false,
      before_send: (event) => {
        if (event && event.event === '$exception') {
          const props = event.properties || {};
          const excType = String(props['$exception_type'] || props['$exception_name'] || '');
          const excValue = String(
            props['$exception_message'] ||
            props['$exception_value'] ||
            props['$exception_list']?.[0]?.value ||
            ''
          );

          // 1. Filter out cross-origin "Script error." (CORS policy masked errors)
          if (excValue === 'Script error.' || excValue === 'Script error') {
            return null;
          }

          // 2. Filter out Chrome Extension / WebView IPC non-error promise rejections
          if (
            excValue.includes('Object Not Found Matching Id') ||
            excValue.includes('Object captured as exception')
          ) {
            return null;
          }

          // 3. Filter out closeMobileMenu reference errors from third-party scripts/webviews
          if (excType === 'ReferenceError' && excValue.includes('closeMobileMenu')) {
            return null;
          }

          // 4. Filter out Google Translate & browser extension DOM reconciliation issues (DOMException / insertBefore)
          if (
            excType === 'DOMException' ||
            excValue.includes('The object can not be found here') ||
            excValue.includes('insertBefore')
          ) {
            return null;
          }

          // 5. Filter out ChunkLoadError (handled via auto-reload on stale Next.js deployments)
          if (excType === 'ChunkLoadError' || excValue.includes('Failed to load chunk')) {
            return null;
          }

          // 6. Filter out Android WebView Java native bridge garbage collection errors
          if (excValue.includes('Error invoking postMessage: Java object is gone')) {
            return null;
          }

          // 7. Filter out ResizeObserver frame loop notifications
          if (excValue.includes('ResizeObserver loop completed')) {
            return null;
          }
        }
        return event;
      },
      loaded: (ph) => {
        if (process.env.NODE_ENV === 'development') {
          ph.debug();
        }
      },
    });

    this.isInitialized = true;
  }

  identifyUser(userId: string, email: string, traits?: Record<string, any>) {
    if (typeof window === 'undefined' || !this.isInitialized) return;
    posthog.identify(userId, {
      email,
      ...traits,
    });
  }

  reset() {
    if (typeof window === 'undefined' || !this.isInitialized) return;
    posthog.reset();
  }

  track(event: AnalyticsEvent) {
    if (typeof window === 'undefined' || !this.isInitialized) return;

    const deviceProperties = {
      $screen_width: window.innerWidth,
      $screen_height: window.innerHeight,
      userAgent: navigator.userAgent,
    };

    const properties: Record<string, any> = { ...event.properties };
    // Error messages can hold a PAN, family member names or SQL text: send a code, never the message.
    if (event.name === 'cas_upload_failed') {
      properties.error_code = casFailureCode(String(properties.reason ?? ''));
      properties.reason = properties.error_code;
    }

    posthog.capture(event.name, {
      ...deviceProperties,
      ...properties,
    });
  }
}

export const analytics = new AnalyticsService();

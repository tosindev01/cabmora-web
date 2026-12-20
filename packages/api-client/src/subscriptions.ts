import { apiFetch } from './client';

export type SubscriptionPlanCode = 'starter' | 'professional' | 'business' | 'studio';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled';
export type SubscriptionBillingCycle = 'monthly' | 'yearly';

export interface SubscriptionFeatureMetaDto {
  key: string;
  label: string;
  category: string;
}

export interface SubscriptionPlanDto {
  code: SubscriptionPlanCode;
  name: string;
  tagline: string;
  monthly_price_minor: number;
  yearly_price_minor: number;
  yearly_discount_percent: number;
  currency: string;
  storage_gb: number;
  included_staff_seats: number;
  extra_seat_price_minor: number;
  features: Record<string, boolean>;
  sort_order: number;
  is_active: boolean;
}

export interface SubscriptionPromoSettingsDto {
  trial_enabled: boolean;
  trial_days: number;
  trial_card_required: boolean;
  trial_feature_tier: SubscriptionPlanCode;
  trial_reminder_days: number[];
  founding_offer_enabled: boolean;
  founding_discount_percent: number;
  founding_duration_months: number;
  founding_max_customers: number;
  founding_claimed_count: number;
  founding_spots_remaining: number;
}

export interface PublicSubscriptionCatalogDto {
  billing_cycle: SubscriptionBillingCycle;
  yearly_discount_percent: number;
  currency: string;
  plans: SubscriptionPlanDto[];
  feature_catalog: SubscriptionFeatureMetaDto[];
  promo: SubscriptionPromoSettingsDto;
}

export interface SubscriptionUsageDto {
  storage_bytes: number;
  storage_gb_used: number;
  storage_limit_gb: number;
  storage_percent: number;
  staff_seats_used: number;
  included_staff_seats: number;
  extra_staff_seats: number;
  total_staff_seats: number;
  ai_requests_30d: number;
  calls_created_30d: number;
  gallery_views_30d: number;
  security_events_30d: number;
}

export interface SubscriptionBillingEventDto {
  id: string;
  event_type: string;
  description: string;
  amount_minor: number;
  discount_applied_minor: number;
  currency: string;
  status: string;
  created_at: string;
}

export interface DowngradeBlockerDto {
  kind: 'storage' | 'staff_seats';
  current: number;
  allowed: number;
  unit: string;
  message: string;
  needed_extra_seats?: number | null;
  extra_seat_price_minor?: number | null;
}

export interface CreatorSubscriptionDetailDto {
  id: string;
  user_id: string;
  plan_code: SubscriptionPlanCode;
  plan_name: string;
  effective_plan_code: SubscriptionPlanCode;
  effective_plan_name: string;
  status: SubscriptionStatus;
  billing_cycle: SubscriptionBillingCycle;
  yearly_discount_percent: number;
  currency: string;
  monthly_base_minor: number;
  extra_staff_seats: number;
  extra_seat_price_minor: number;
  monthly_total_minor: number;
  discounted_monthly_total_minor: number;
  founding_member: boolean;
  founding_months_remaining: number;
  founding_eligible_now: boolean;
  founding_discount_percent: number;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  trial_days_remaining?: number | null;
  trial_day_number?: number | null;
  trial_reminder_due?: number | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end: boolean;
  canceled_at?: string | null;
  payment_method_brand: string;
  payment_method_last4: string;
  payment_failed_at?: string | null;
  grace_period_ends_at?: string | null;
  in_grace_period: boolean;
  grace_days_remaining?: number | null;
  is_restricted: boolean;
  restriction_reason?: string | null;
  features: Record<string, boolean>;
  usage: SubscriptionUsageDto;
  plans: SubscriptionPlanDto[];
  feature_catalog: SubscriptionFeatureMetaDto[];
  promo: SubscriptionPromoSettingsDto;
  billing_history: SubscriptionBillingEventDto[];
}

export interface ChangePlanResponseDto {
  changed: boolean;
  message: string;
  downgrade_blockers: DowngradeBlockerDto[];
  subscription: CreatorSubscriptionDetailDto;
}

export interface SubscriptionCheckoutResponseDto {
  mode: 'stripe' | 'direct';
  checkout_url?: string | null;
  session_id?: string | null;
  message: string;
  downgrade_blockers: DowngradeBlockerDto[];
  subscription?: CreatorSubscriptionDetailDto | null;
}

export interface BillingPortalResponseDto {
  url: string;
}

export interface AdminSubscriberRowDto {
  subscription_id: string;
  user_id: string;
  full_name: string;
  email: string;
  plan_code: SubscriptionPlanCode;
  plan_name: string;
  status: SubscriptionStatus;
  extra_staff_seats: number;
  monthly_total_minor: number;
  founding_member: boolean;
  founding_months_remaining: number;
  storage_gb_used: number;
  storage_limit_gb: number;
  staff_seats_used: number;
  total_staff_seats: number;
  ai_requests_30d: number;
  calls_created_30d: number;
  trial_ends_at?: string | null;
  grace_period_ends_at?: string | null;
  payment_failed_at?: string | null;
  updated_at: string;
}

export interface AdminSubscriptionsOverviewDto {
  total_subscribers: number;
  active_paid_count: number;
  trialing_count: number;
  past_due_count: number;
  canceled_count: number;
  mrr_minor: number;
  currency: string;
  plans: SubscriptionPlanDto[];
  feature_catalog: SubscriptionFeatureMetaDto[];
  promo: SubscriptionPromoSettingsDto;
  subscribers: AdminSubscriberRowDto[];
}

// ── Public & Creator Endpoints ───────────────────────────────────────────────

export function getPublicSubscriptionCatalog() {
  return apiFetch<PublicSubscriptionCatalogDto>('/subscriptions/plans');
}

export function getMySubscription() {
  return apiFetch<CreatorSubscriptionDetailDto>('/subscriptions/me');
}

export function changeMyPlan(payload: {
  plan_code: SubscriptionPlanCode;
  billing_cycle?: SubscriptionBillingCycle;
  auto_purchase_extra_seats?: boolean;
  apply_founding_offer?: boolean;
}) {
  return apiFetch<ChangePlanResponseDto>('/subscriptions/me/change-plan', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createSubscriptionCheckout(payload: {
  plan_code: SubscriptionPlanCode;
  billing_cycle?: SubscriptionBillingCycle;
  auto_purchase_extra_seats?: boolean;
  apply_founding_offer?: boolean;
}) {
  return apiFetch<SubscriptionCheckoutResponseDto>('/subscriptions/me/checkout', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createBillingPortal() {
  return apiFetch<BillingPortalResponseDto>('/subscriptions/me/billing-portal', {
    method: 'POST',
  });
}

export function updateMyExtraSeats(extraStaffSeats: number) {
  return apiFetch<CreatorSubscriptionDetailDto>('/subscriptions/me/extra-seats', {
    method: 'POST',
    body: JSON.stringify({ extra_staff_seats: extraStaffSeats }),
  });
}

export function updateMyPaymentMethod(brand: string, last4: string) {
  return apiFetch<CreatorSubscriptionDetailDto>('/subscriptions/me/payment-method', {
    method: 'POST',
    body: JSON.stringify({ brand, last4 }),
  });
}

export function cancelOrReactivateSubscription(cancelAtPeriodEnd: boolean) {
  return apiFetch<CreatorSubscriptionDetailDto>('/subscriptions/me/cancel', {
    method: 'POST',
    body: JSON.stringify({ cancel_at_period_end: cancelAtPeriodEnd }),
  });
}

// ── Admin Endpoints ──────────────────────────────────────────────────────────

export function getAdminSubscriptionsOverview() {
  return apiFetch<AdminSubscriptionsOverviewDto>('/admin/subscriptions/overview');
}

export function adminUpdatePlan(
  planCode: string,
  payload: {
    name?: string;
    tagline?: string;
    monthly_price_minor?: number;
    storage_gb?: number;
    included_staff_seats?: number;
    extra_seat_price_minor?: number;
    features?: Record<string, boolean>;
    is_active?: boolean;
  },
) {
  return apiFetch<SubscriptionPlanDto>(`/admin/subscriptions/plans/${encodeURIComponent(planCode)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function adminUpdatePromo(payload: {
  trial_enabled?: boolean;
  trial_days?: number;
  trial_card_required?: boolean;
  trial_feature_tier?: SubscriptionPlanCode;
  trial_reminder_days?: number[];
  founding_offer_enabled?: boolean;
  founding_discount_percent?: number;
  founding_duration_months?: number;
  founding_max_customers?: number;
}) {
  return apiFetch<SubscriptionPromoSettingsDto>('/admin/subscriptions/promo', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function adminUpdateSubscriber(
  userId: string,
  payload: {
    plan_code?: SubscriptionPlanCode;
    status?: SubscriptionStatus;
    extra_staff_seats?: number;
    extend_trial_days?: number;
    trigger_payment_failure?: boolean;
    recover_payment?: boolean;
    grant_founding_offer?: boolean;
  },
) {
  return apiFetch<CreatorSubscriptionDetailDto>(
    `/admin/subscriptions/subscribers/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

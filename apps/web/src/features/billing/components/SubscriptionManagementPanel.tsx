import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Gift,
  HardDrive,
  Minus,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import {
  ApiError,
  subscriptionsApi,
  type CreatorSubscriptionDetailDto,
  type DowngradeBlockerDto,
  type SubscriptionBillingCycle,
  type SubscriptionPlanCode,
} from '@cabmora/api-client';
import { Modal } from '@cabmora/ui';
import { SubscriptionPlanBadgeIcon } from '@/shared/subscription/SubscriptionPlanBadgeIcon';

function fmtGbp(minor: number): string {
  return `£${(minor / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const STATUS_STYLE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  trialing: 'bg-sky-50 text-sky-800 border-sky-200',
  past_due: 'bg-red-50 text-red-800 border-red-200',
  canceled: 'bg-ink/5 text-ink/70 border-ink/15',
};

export function SubscriptionManagementPanel() {
  const [sub, setSub] = useState<CreatorSubscriptionDetailDto | null>(null);
  const [selectedCycle, setSelectedCycle] = useState<SubscriptionBillingCycle>('monthly');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Downgrade guard modal
  const [downgradeTarget, setDowngradeTarget] = useState<SubscriptionPlanCode | null>(null);
  const [downgradeBlockers, setDowngradeBlockers] = useState<DowngradeBlockerDto[]>([]);

  // Payment method modal
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [cardBrand, setCardBrand] = useState('Visa');
  const [cardLast4, setCardLast4] = useState('4242');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const loadSubscription = useCallback(async () => {
    try {
      const data = await subscriptionsApi.getMySubscription();
      setSub(data);
      if (data.billing_cycle === 'yearly' || data.billing_cycle === 'monthly') {
        setSelectedCycle(data.billing_cycle);
      }
      if (data.payment_method_brand) setCardBrand(data.payment_method_brand);
      if (data.payment_method_last4) setCardLast4(data.payment_method_last4);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load subscription details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubscription();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const statusParam = params.get('checkout');
      if (statusParam === 'success') {
        showToast('Stripe payment received — your Cabmora Flow subscription is now active!');
      } else if (statusParam === 'cancelled') {
        showToast('Checkout was cancelled — your existing subscription remains unchanged.');
      }
    }
  }, [loadSubscription]);

  const handleSelectPlan = async (
    planCode: SubscriptionPlanCode,
    autoPurchaseExtraSeats = false,
  ) => {
    setBusy(true);
    setError(null);
    try {
      const res = await subscriptionsApi.createSubscriptionCheckout({
        plan_code: planCode,
        billing_cycle: selectedCycle,
        auto_purchase_extra_seats: autoPurchaseExtraSeats,
        apply_founding_offer: true,
      });
      if (res.mode === 'stripe' && res.checkout_url) {
        window.location.assign(res.checkout_url);
        return;
      }
      if (res.subscription) {
        setSub(res.subscription);
      }
      if (res.downgrade_blockers.length > 0) {
        setDowngradeTarget(planCode);
        setDowngradeBlockers(res.downgrade_blockers);
      } else {
        setDowngradeTarget(null);
        setDowngradeBlockers([]);
        showToast(res.message);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not switch subscription plan.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenStripePortal = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await subscriptionsApi.createBillingPortal();
      if (res.url) {
        window.location.assign(res.url);
        return;
      }
      setCardModalOpen(true);
    } catch {
      // Fallback to in-app card updater when Stripe keys are not yet configured
      setCardModalOpen(true);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateExtraSeats = async (nextExtra: number) => {
    if (nextExtra < 0) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await subscriptionsApi.updateMyExtraSeats(nextExtra);
      setSub(updated);
      showToast(
        `Updated additional staff seats to ${updated.extra_staff_seats} (${updated.usage.total_staff_seats} total seats + owner).`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update extra staff seats.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCard = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(cardLast4.trim())) {
      setError('Enter the last 4 digits of your payment card.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await subscriptionsApi.updateMyPaymentMethod(
        cardBrand.trim(),
        cardLast4.trim(),
      );
      setSub(updated);
      setCardModalOpen(false);
      showToast(
        updated.status === 'active'
          ? 'Payment method saved and subscription is active.'
          : 'Payment method updated.',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update payment method.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCancel = async (cancelAtPeriodEnd: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const updated = await subscriptionsApi.cancelOrReactivateSubscription(cancelAtPeriodEnd);
      setSub(updated);
      showToast(
        cancelAtPeriodEnd
          ? 'Subscription scheduled to cancel at the end of the current monthly billing period.'
          : 'Subscription reactivated.',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update cancellation status.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-ink/10 rounded-2xl p-10 text-center text-ink/55 text-[14px]">
        Loading live Cabmora Flow subscription & usage…
      </div>
    );
  }

  if (!sub) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-800 px-5 py-4 rounded-xl text-[13.5px]">
        {error || 'Subscription information is temporarily unavailable.'}
      </div>
    );
  }

  const onlySeatBlocker =
    downgradeBlockers.length > 0 && downgradeBlockers.every((b) => b.kind === 'staff_seats');

  return (
    <div className="space-y-6">
      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-5 py-3 rounded-xl text-[13.5px] flex items-center gap-2">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 px-5 py-3 rounded-xl text-[13.5px]"
        >
          {error}
        </div>
      )}

      {/* 7-Day Payment Failure Recovery Banner */}
      {sub.status === 'past_due' && (
        <div className="bg-red-50 border border-red-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert size={22} className="text-red-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-red-900 text-[15px]">
                Payment failed — {sub.in_grace_period ? `${sub.grace_days_remaining} day(s) remaining in your 7-day recovery window` : 'Account restricted'}
              </h3>
              <p className="text-[13px] text-red-800/85 mt-0.5">
                {sub.in_grace_period
                  ? `Update your payment method before ${fmtDate(sub.grace_period_ends_at)} to avoid restrictions on Cabmora Flow features.`
                  : sub.restriction_reason || 'Update your payment method to immediately restore access.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCardModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-[12.5px] font-semibold hover:bg-red-700 shrink-0 cursor-pointer"
          >
            Update Payment Method
          </button>
        </div>
      )}

      {/* Trial Reminder Banner (Days 7, 21, 27) */}
      {sub.status === 'trialing' && (
        <div className="bg-forest text-canvas rounded-2xl p-5 border border-gold/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-gold">
              <Sparkles size={13} />
              <span>
                {sub.promo.trial_days}-Day Free Trial · {sub.effective_plan_name}-Level Access
              </span>
            </div>
            <div className="text-[15px] font-semibold text-white">
              {sub.trial_days_remaining !== null && sub.trial_days_remaining !== undefined
                ? `${sub.trial_days_remaining} day(s) remaining (ends ${fmtDate(sub.trial_ends_at)})`
                : 'Trial active — no payment card required'}
            </div>
            {sub.trial_reminder_due && (
              <p className="text-[12.5px] text-canvas/80">
                Day {sub.trial_reminder_due} reminder: Choose your monthly GBP plan before your
                trial ends to keep uninterrupted studio access.
              </p>
            )}
            {sub.founding_eligible_now && (
              <p className="text-[12.5px] text-gold font-medium flex items-center gap-1.5 pt-0.5">
                <Gift size={13} />
                <span>
                  Founding Members offer eligible: {sub.promo.founding_discount_percent}% off your
                  first {sub.promo.founding_duration_months} paid months (
                  {sub.promo.founding_spots_remaining} of {sub.promo.founding_max_customers} spots
                  left).
                </span>
              </p>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] uppercase tracking-wider text-canvas/60">
              Trial Billing
            </div>
            <div className="font-serif text-[26px] text-gold">£0.00</div>
          </div>
        </div>
      )}

      {/* Section 1: Current Active Subscription Summary Card */}
      <div className="bg-white border border-ink/10 rounded-2xl p-6 space-y-5">
        <div className="text-[11px] uppercase tracking-[0.16em] text-ink/50 font-semibold">
          Current Subscription
        </div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-ink/10">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <SubscriptionPlanBadgeIcon
                planCode={sub.plan_code}
                planName={sub.plan_name}
                status={sub.status}
                variant="icon"
                size="md"
              />
              <h2 className="font-serif text-[24px] text-ink">
                Cabmora Flow {sub.plan_name}
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                  STATUS_STYLE[sub.status] ?? STATUS_STYLE.active
                }`}
              >
                {sub.status.replace('_', ' ')}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-canvas border border-ink/15 text-ink/75 text-[11px] font-semibold uppercase tracking-wider">
                {sub.billing_cycle === 'yearly' ? 'Yearly Billing (20% Off)' : 'Monthly Billing'}
              </span>
              {sub.founding_member && sub.founding_months_remaining > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-semibold">
                  Founding Member ({sub.founding_discount_percent}% off ·{' '}
                  {sub.founding_months_remaining} mo left)
                </span>
              )}
              {sub.cancel_at_period_end && (
                <span className="px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold">
                  Cancels on {fmtDate(sub.current_period_end)}
                </span>
              )}
            </div>
            <p className="text-[13px] text-ink/60">
              {sub.billing_cycle === 'yearly' ? 'Annual' : 'Monthly'} recurring GBP subscription • Next renewal:{' '}
              <strong className="text-ink">{fmtDate(sub.current_period_end)}</strong>
              {sub.payment_method_last4 ? (
                <>
                  {' '}
                  • Card:{' '}
                  <strong className="text-ink">
                    {sub.payment_method_brand} •••• {sub.payment_method_last4}
                  </strong>
                </>
              ) : (
                ' • No payment card on file yet'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="text-right mr-2">
              <div className="text-[11px] uppercase tracking-wider text-ink/50">
                Monthly Total (GBP)
              </div>
              <div className="font-serif text-[26px] text-ink tabular-nums leading-tight">
                {fmtGbp(
                  sub.founding_member && sub.founding_months_remaining > 0
                    ? sub.discounted_monthly_total_minor
                    : sub.monthly_total_minor,
                )}
                <span className="text-[13px] font-sans text-ink/55">/mo</span>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleOpenStripePortal()}
              className="px-3.5 py-2 rounded-xl border border-ink/15 hover:border-gold text-[12.5px] font-semibold text-ink inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CreditCard size={14} />
              <span>{sub.payment_method_last4 ? 'Manage Card' : 'Add Card'}</span>
            </button>

            {sub.cancel_at_period_end || sub.status === 'canceled' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleCancel(false)}
                className="px-3.5 py-2 rounded-xl bg-forest text-white hover:bg-forest-dark text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={14} />
                <span>Reactivate</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleCancel(true)}
                className="px-3.5 py-2 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <XCircle size={14} />
                <span>Cancel Plan</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Usage Monitoring Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Storage Usage */}
          <div className="p-4 rounded-xl bg-canvas border border-ink/10 space-y-2">
            <div className="flex items-center justify-between text-[12px] font-semibold text-ink/65">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive size={14} className="text-gold-deep" /> Storage Vault
              </span>
              <span className="tabular-nums">{sub.usage.storage_percent}%</span>
            </div>
            <div className="font-serif text-[22px] text-ink tabular-nums">
              {sub.usage.storage_gb_used.toFixed(2)} GB{' '}
              <span className="text-[13px] font-sans text-ink/55">
                / {sub.usage.storage_limit_gb} GB
              </span>
            </div>
            <div className="h-2 rounded-full bg-ink/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  sub.usage.storage_percent > 90 ? 'bg-red-500' : 'bg-forest'
                }`}
                style={{ width: `${Math.min(100, sub.usage.storage_percent)}%` }}
              />
            </div>
          </div>

          {/* Staff Seats Usage + Add-on Stepper */}
          <div className="p-4 rounded-xl bg-canvas border border-ink/10 space-y-2">
            <div className="flex items-center justify-between text-[12px] font-semibold text-ink/65">
              <span className="inline-flex items-center gap-1.5">
                <Users size={14} className="text-gold-deep" /> Additional Staff Seats
              </span>
              <span className="text-[11px] text-ink/50">+ Owner</span>
            </div>
            <div className="font-serif text-[22px] text-ink tabular-nums">
              {sub.usage.staff_seats_used}{' '}
              <span className="text-[13px] font-sans text-ink/55">
                / {sub.usage.total_staff_seats} ({sub.usage.included_staff_seats} incl. +{' '}
                {sub.usage.extra_staff_seats} extra)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-ink/60">
                Extra: {fmtGbp(sub.extra_seat_price_minor)}/mo
              </span>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={busy || sub.extra_staff_seats <= 0}
                  onClick={() => void handleUpdateExtraSeats(sub.extra_staff_seats - 1)}
                  className="w-6 h-6 rounded-md border border-ink/15 bg-white hover:border-gold flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  title="Remove an extra staff seat"
                >
                  <Minus size={12} />
                </button>
                <span className="px-1.5 text-[12px] font-bold tabular-nums">
                  +{sub.extra_staff_seats}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleUpdateExtraSeats(sub.extra_staff_seats + 1)}
                  className="w-6 h-6 rounded-md bg-forest text-white hover:bg-gold hover:text-ink flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  title="Add an extra staff seat without upgrading plan"
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>
          </div>

          {/* AI Assistant Usage */}
          <div className="p-4 rounded-xl bg-canvas border border-ink/10 space-y-2">
            <div className="flex items-center justify-between text-[12px] font-semibold text-ink/65">
              <span className="inline-flex items-center gap-1.5">
                <Bot size={14} className="text-gold-deep" /> AI Usage (30d)
              </span>
              <span
                className={`text-[10.5px] font-bold uppercase ${
                  sub.features.ai_assistant ? 'text-emerald-700' : 'text-ink/45'
                }`}
              >
                {sub.features.ai_assistant ? 'Enabled' : 'Pro+'}
              </span>
            </div>
            <div className="font-serif text-[22px] text-ink tabular-nums">
              {sub.usage.ai_requests_30d}{' '}
              <span className="text-[13px] font-sans text-ink/55">requests</span>
            </div>
            <div className="text-[11px] text-ink/55">
              Project-scoped Claude AI assistant & invoice drafts
            </div>
          </div>

          {/* Calls & Gallery Activity */}
          <div className="p-4 rounded-xl bg-canvas border border-ink/10 space-y-2">
            <div className="flex items-center justify-between text-[12px] font-semibold text-ink/65">
              <span className="inline-flex items-center gap-1.5">
                <PhoneCall size={14} className="text-gold-deep" /> Calls & Gallery (30d)
              </span>
              <span
                className={`text-[10.5px] font-bold uppercase ${
                  sub.features.voice_and_video_calls ? 'text-emerald-700' : 'text-ink/45'
                }`}
              >
                {sub.features.voice_and_video_calls ? 'Enabled' : 'Pro+'}
              </span>
            </div>
            <div className="font-serif text-[22px] text-ink tabular-nums">
              {sub.usage.calls_created_30d}{' '}
              <span className="text-[13px] font-sans text-ink/55">
                calls • {sub.usage.gallery_views_30d} views
              </span>
            </div>
            <div className="text-[11px] text-ink/55">
              {sub.usage.security_events_30d} gallery security event(s) logged
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Available Subscription Plans (Monthly & Yearly with 20% Off) */}
      <div className="bg-white border border-ink/10 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ink/10">
          <div>
            <div className="text-[11px] uppercase tracking-[0.16em] text-ink/50 font-semibold">
              Available Subscription Plans
            </div>
            <h3 className="font-serif text-[22px] text-ink mt-0.5">
              Choose Monthly or Yearly GBP Billing
            </h3>
            <p className="text-[13px] text-ink/60">
              Upgrade, downgrade, or switch billing cycles anytime. Client accounts never count
              toward paid staff seats.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-canvas border border-ink/15 self-start sm:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setSelectedCycle('monthly')}
              className={`px-4 py-2 rounded-lg text-[12.5px] font-semibold transition-all cursor-pointer ${
                selectedCycle === 'monthly'
                  ? 'bg-ink text-canvas shadow-xs'
                  : 'text-ink/65 hover:text-ink'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setSelectedCycle('yearly')}
              className={`px-4 py-2 rounded-lg text-[12.5px] font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                selectedCycle === 'yearly'
                  ? 'bg-ink text-canvas shadow-xs'
                  : 'text-ink/65 hover:text-ink'
              }`}
            >
              <span>Yearly</span>
              <span className="px-1.5 py-0.5 rounded-full bg-gold text-ink text-[10px] font-bold">
                Save {sub.yearly_discount_percent || 20}%
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {sub.plans.map((plan) => {
            const isExactCurrent =
              sub.plan_code === plan.code &&
              sub.status === 'active' &&
              sub.billing_cycle === selectedCycle;
            const isCurrentTierDifferentCycle =
              sub.plan_code === plan.code &&
              sub.status === 'active' &&
              sub.billing_cycle !== selectedCycle;
            const isTrialEffective =
              sub.status === 'trialing' && sub.effective_plan_code === plan.code;
            const isUpgrade = plan.monthly_price_minor > sub.monthly_base_minor;
            const yearlyMinor =
              plan.yearly_price_minor || Math.round(plan.monthly_price_minor * 12 * 0.8);
            const yearlyMonthlyEquiv = Math.round(yearlyMinor / 12);
            const yearlySavings = plan.monthly_price_minor * 12 - yearlyMinor;

            return (
              <div
                key={plan.code}
                className={`rounded-2xl p-5 border flex flex-col justify-between transition-all ${
                  isExactCurrent
                    ? 'bg-forest text-white border-gold shadow-lg'
                    : 'bg-canvas/50 text-ink border-ink/10 hover:border-gold/60'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <SubscriptionPlanBadgeIcon
                        planCode={plan.code}
                        planName={plan.name}
                        variant="icon"
                        size="sm"
                      />
                      <h4 className="font-serif text-[21px] font-semibold">{plan.name}</h4>
                    </div>
                    {isExactCurrent && (
                      <span className="px-2 py-0.5 rounded-full bg-gold text-ink text-[10px] font-bold uppercase">
                        Current
                      </span>
                    )}
                    {isTrialEffective && !isExactCurrent && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold uppercase">
                        Trial Access
                      </span>
                    )}
                  </div>

                  {selectedCycle === 'yearly' ? (
                    <div>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-serif text-[30px] font-bold tabular-nums">
                          {fmtGbp(yearlyMinor)}
                        </span>
                        <span className="text-[12.5px] opacity-65"> / year</span>
                      </div>
                      <div
                        className={`text-[11.5px] font-semibold mt-0.5 ${
                          isExactCurrent ? 'text-gold' : 'text-emerald-700'
                        }`}
                      >
                        {fmtGbp(yearlyMonthlyEquiv)}/mo equiv · Save {fmtGbp(yearlySavings)}/yr
                      </div>
                    </div>
                  ) : (
                    <div>
                      <span className="font-serif text-[32px] font-bold tabular-nums">
                        {fmtGbp(plan.monthly_price_minor)}
                      </span>
                      <span className="text-[12.5px] opacity-65"> / month</span>
                    </div>
                  )}

                  <p className={`text-[12.5px] leading-relaxed ${isExactCurrent ? 'text-white/80' : 'text-ink/65'}`}>
                    {plan.tagline}
                  </p>

                  <div className="pt-2 border-t border-current/10 space-y-1.5 text-[12.5px]">
                    <div className="flex items-center gap-2 font-medium">
                      <Check size={14} className={isExactCurrent ? 'text-gold' : 'text-emerald-600'} />
                      <span>{plan.storage_gb}GB storage vault</span>
                    </div>
                    <div className="flex items-center gap-2 font-medium">
                      <Check size={14} className={isExactCurrent ? 'text-gold' : 'text-emerald-600'} />
                      <span>{plan.included_staff_seats} additional staff seat(s) (+ owner)</span>
                    </div>
                    <div className="text-[11.5px] opacity-65 pl-5">
                      Extra seats: {fmtGbp(plan.extra_seat_price_minor)}/seat/mo
                    </div>
                    {plan.features.ai_assistant && (
                      <div className="flex items-center gap-2">
                        <Check size={14} className={isExactCurrent ? 'text-gold' : 'text-emerald-600'} />
                        <span>AI assistant, website & calls</span>
                      </div>
                    )}
                    {plan.features.advanced_gallery_security && (
                      <div className="flex items-center gap-2">
                        <Check size={14} className={isExactCurrent ? 'text-gold' : 'text-emerald-600'} />
                        <span>Advanced gallery security & analytics</span>
                      </div>
                    )}
                    {plan.features.priority_support && (
                      <div className="flex items-center gap-2">
                        <Check size={14} className={isExactCurrent ? 'text-gold' : 'text-emerald-600'} />
                        <span>Advanced admin & priority support</span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy || isExactCurrent}
                  onClick={() => void handleSelectPlan(plan.code)}
                  className={`mt-5 w-full py-2.5 px-4 rounded-xl text-[12px] uppercase tracking-[0.12em] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                    isExactCurrent
                      ? 'bg-gold/25 text-gold cursor-default'
                      : 'bg-forest text-white hover:bg-gold hover:text-ink'
                  }`}
                >
                  {isExactCurrent
                    ? 'Active Plan'
                    : isCurrentTierDifferentCycle
                      ? `Switch to ${selectedCycle === 'yearly' ? 'Yearly' : 'Monthly'}`
                      : sub.status === 'trialing'
                        ? `Activate ${plan.name}`
                        : isUpgrade
                          ? `Upgrade to ${plan.name}`
                          : `Downgrade to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Subscription Payment & Billing History */}
      <div className="bg-white border border-ink/10 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-ink/10 flex items-center justify-between">
          <h3 className="font-serif text-[20px] text-ink">Subscription Billing History</h3>
          <span className="text-[12px] text-ink/55 inline-flex items-center gap-1.5">
            <Clock size={13} /> Monthly GBP ledger
          </span>
        </div>

        {sub.billing_history.length === 0 ? (
          <div className="p-8 text-center text-[13.5px] text-ink/55">
            No subscription billing events recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-ink/10">
            {sub.billing_history.map((ev) => (
              <div
                key={ev.id}
                className="px-6 py-3.5 flex items-center justify-between gap-4 text-[13.5px]"
              >
                <div className="min-w-0">
                  <div className="font-medium text-ink">{ev.description}</div>
                  <div className="text-[12px] text-ink/55 mt-0.5">
                    {fmtDate(ev.created_at)} • {ev.event_type.replace(/_/g, ' ')}
                    {ev.discount_applied_minor > 0 && (
                      <span className="text-emerald-700 font-medium">
                        {' '}
                        • Saved {fmtGbp(ev.discount_applied_minor)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-semibold tabular-nums text-ink">
                    {fmtGbp(ev.amount_minor)}
                  </div>
                  <span
                    className={`inline-block text-[10.5px] font-bold uppercase ${
                      ev.status === 'failed' ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {ev.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Downgrade Allowance Guard Modal */}
      {downgradeTarget && downgradeBlockers.length > 0 && (
        <Modal
          open
          onOpenChange={(open) => {
            if (!open) {
              setDowngradeTarget(null);
              setDowngradeBlockers([]);
            }
          }}
          size="md"
          title="Usage Exceeds Selected Plan Allowance"
        >
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[13px] flex items-start gap-2.5">
              <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-700" />
              <span>
                Your studio currently uses more capacity than the{' '}
                <strong className="capitalize">{downgradeTarget}</strong> plan includes. Reduce
                usage or purchase extra staff capacity to complete this downgrade.
              </span>
            </div>

            <div className="space-y-2.5">
              {downgradeBlockers.map((b, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-ink/10 bg-canvas text-[13px] text-ink/85"
                >
                  {b.message}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDowngradeTarget(null);
                  setDowngradeBlockers([]);
                }}
                className="px-4 py-2 rounded-xl border border-ink/15 text-[12.5px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              {onlySeatBlocker && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSelectPlan(downgradeTarget, true)}
                  className="px-4 py-2 rounded-xl bg-forest text-white hover:bg-gold hover:text-ink text-[12.5px] font-semibold cursor-pointer"
                >
                  Add Required Extra Seats & Switch
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Update Payment Method Modal */}
      {cardModalOpen && (
        <Modal
          open
          onOpenChange={(open) => !open && setCardModalOpen(false)}
          size="sm"
          title="Update Monthly Billing Card (GBP)"
        >
          <form onSubmit={(e) => void handleSaveCard(e)} className="space-y-4">
            <p className="text-[13px] text-ink/65">
              Save your monthly GBP billing card. If your subscription is past due, updating your
              card automatically recovers your account.
            </p>
            <div>
              <label className="block text-[11.5px] uppercase tracking-wider font-semibold text-ink/60 mb-1">
                Card Brand
              </label>
              <select
                value={cardBrand}
                onChange={(e) => setCardBrand(e.target.value)}
                className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] bg-white outline-none focus:border-gold"
              >
                <option value="Visa">Visa</option>
                <option value="Mastercard">Mastercard</option>
                <option value="American Express">American Express</option>
              </select>
            </div>
            <div>
              <label className="block text-[11.5px] uppercase tracking-wider font-semibold text-ink/60 mb-1">
                Last 4 Digits
              </label>
              <input
                type="text"
                maxLength={4}
                pattern="\d{4}"
                required
                value={cardLast4}
                onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4242"
                className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] font-mono outline-none focus:border-gold"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCardModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-ink/15 text-[12.5px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-forest text-white hover:bg-gold hover:text-ink text-[12.5px] font-semibold cursor-pointer"
              >
                {busy ? 'Saving…' : 'Save Payment Method'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Gift,
  Layers,
  RefreshCw,
  Save,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ApiError,
  subscriptionsApi,
  type AdminSubscriberRowDto,
  type AdminSubscriptionsOverviewDto,
  type SubscriptionPlanCode,
  type SubscriptionPlanDto,
} from '@cabmora/api-client';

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

const STATUS_BADGE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  trialing: 'bg-sky-50 text-sky-800 border-sky-200',
  past_due: 'bg-red-50 text-red-800 border-red-200',
  canceled: 'bg-ink/5 text-ink/70 border-ink/15',
};

export default function AdminSubscriptionsPage() {
  const [tab, setTab] = useState<'subscribers' | 'plans' | 'promo'>('subscribers');
  const [overview, setOverview] = useState<AdminSubscriptionsOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Editable Plan Drafts
  const [planDrafts, setPlanDrafts] = useState<Record<string, SubscriptionPlanDto>>({});

  // Editable Promo Draft
  const [trialEnabled, setTrialEnabled] = useState(true);
  const [trialDays, setTrialDays] = useState(30);
  const [trialCardRequired, setTrialCardRequired] = useState(false);
  const [trialTier, setTrialTier] = useState<SubscriptionPlanCode>('business');
  const [reminderDaysText, setReminderDaysText] = useState('7, 21, 27');
  const [foundingEnabled, setFoundingEnabled] = useState(true);
  const [foundingPct, setFoundingPct] = useState(30);
  const [foundingMonths, setFoundingMonths] = useState(3);
  const [foundingMax, setFoundingMax] = useState(100);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3600);
  };

  const load = useCallback(async () => {
    try {
      const data = await subscriptionsApi.getAdminSubscriptionsOverview();
      setOverview(data);
      const drafts: Record<string, SubscriptionPlanDto> = {};
      for (const p of data.plans) {
        drafts[p.code] = { ...p, features: { ...p.features } };
      }
      setPlanDrafts(drafts);

      setTrialEnabled(data.promo.trial_enabled);
      setTrialDays(data.promo.trial_days);
      setTrialCardRequired(data.promo.trial_card_required);
      setTrialTier(data.promo.trial_feature_tier);
      setReminderDaysText((data.promo.trial_reminder_days || [7, 21, 27]).join(', '));
      setFoundingEnabled(data.promo.founding_offer_enabled);
      setFoundingPct(data.promo.founding_discount_percent);
      setFoundingMonths(data.promo.founding_duration_months);
      setFoundingMax(data.promo.founding_max_customers);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load subscriptions overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSavePlan = async (planCode: string) => {
    const draft = planDrafts[planCode];
    if (!draft) return;
    setBusyId(`plan-${planCode}`);
    setError(null);
    try {
      await subscriptionsApi.adminUpdatePlan(planCode, {
        name: draft.name,
        tagline: draft.tagline,
        monthly_price_minor: draft.monthly_price_minor,
        storage_gb: draft.storage_gb,
        included_staff_seats: draft.included_staff_seats,
        extra_seat_price_minor: draft.extra_seat_price_minor,
        features: draft.features,
        is_active: draft.is_active,
      });
      await load();
      showToast(`Saved central configuration for ${draft.name} plan.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update plan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePromo = async (e: FormEvent) => {
    e.preventDefault();
    setBusyId('promo');
    setError(null);
    try {
      const reminderDays = reminderDaysText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      await subscriptionsApi.adminUpdatePromo({
        trial_enabled: trialEnabled,
        trial_days: trialDays,
        trial_card_required: trialCardRequired,
        trial_feature_tier: trialTier,
        trial_reminder_days: reminderDays.length > 0 ? reminderDays : [7, 21, 27],
        founding_offer_enabled: foundingEnabled,
        founding_discount_percent: foundingPct,
        founding_duration_months: foundingMonths,
        founding_max_customers: foundingMax,
      });
      await load();
      showToast('Saved trial and Founding Members launch offer settings.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update promo settings.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubscriberAction = async (
    row: AdminSubscriberRowDto,
    payload: Parameters<typeof subscriptionsApi.adminUpdateSubscriber>[1],
    successMsg: string,
  ) => {
    setBusyId(`sub-${row.user_id}`);
    setError(null);
    try {
      await subscriptionsApi.adminUpdateSubscriber(row.user_id, payload);
      await load();
      showToast(successMsg);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update subscriber.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-[30px] text-ink">Cabmora Flow Subscriptions</h1>
          <p className="text-[14px] text-ink/60">
            Central GBP monthly plan configuration, subscriber usage monitoring, 30-day trials,
            Founding Members offer, and 7-day payment failure recovery.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="px-4 py-2 rounded-xl border border-ink/15 bg-white hover:border-gold text-[12.5px] font-semibold inline-flex items-center gap-2 cursor-pointer self-start"
        >
          <RefreshCw size={14} />
          <span>Refresh Live Data</span>
        </button>
      </div>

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

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white border border-ink/10 rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">Monthly MRR</div>
          <div className="font-serif text-[28px] text-ink mt-1 tabular-nums">
            {loading ? '—' : fmtGbp(overview?.mrr_minor ?? 0)}
          </div>
          <div className="text-[12px] text-ink/55 mt-0.5">Active paid GBP recurring</div>
        </div>

        <div className="bg-white border border-ink/10 rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">Active Paid</div>
          <div className="font-serif text-[28px] text-emerald-700 mt-1 tabular-nums">
            {loading ? '—' : overview?.active_paid_count ?? 0}
          </div>
          <div className="text-[12px] text-ink/55 mt-0.5">
            of {overview?.total_subscribers ?? 0} total creators
          </div>
        </div>

        <div className="bg-white border border-ink/10 rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">In 30-Day Trial</div>
          <div className="font-serif text-[28px] text-sky-700 mt-1 tabular-nums">
            {loading ? '—' : overview?.trialing_count ?? 0}
          </div>
          <div className="text-[12px] text-ink/55 mt-0.5">Business-level access</div>
        </div>

        <div className="bg-white border border-ink/10 rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">Past Due (7d Grace)</div>
          <div className="font-serif text-[28px] text-red-600 mt-1 tabular-nums">
            {loading ? '—' : overview?.past_due_count ?? 0}
          </div>
          <div className="text-[12px] text-ink/55 mt-0.5">Payment recovery active</div>
        </div>

        <div className="bg-white border border-ink/10 rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">Founding Offer</div>
          <div className="font-serif text-[28px] text-gold-deep mt-1 tabular-nums">
            {loading
              ? '—'
              : `${overview?.promo.founding_claimed_count ?? 0}/${overview?.promo.founding_max_customers ?? 100}`}
          </div>
          <div className="text-[12px] text-ink/55 mt-0.5">
            {overview?.promo.founding_discount_percent ?? 30}% off first{' '}
            {overview?.promo.founding_duration_months ?? 3} mo
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="bg-white border border-ink/10 rounded-2xl overflow-hidden">
        <div className="border-b border-ink/10 px-6 flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('subscribers')}
            className={`py-4 text-[13.5px] font-semibold border-b-2 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              tab === 'subscribers'
                ? 'border-gold text-ink'
                : 'border-transparent text-ink/55 hover:text-ink'
            }`}
          >
            <Users size={15} />
            <span>Subscribers &amp; Usage ({overview?.subscribers.length ?? 0})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('plans')}
            className={`py-4 text-[13.5px] font-semibold border-b-2 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              tab === 'plans'
                ? 'border-gold text-ink'
                : 'border-transparent text-ink/55 hover:text-ink'
            }`}
          >
            <Layers size={15} />
            <span>Central Plans &amp; Entitlements</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('promo')}
            className={`py-4 text-[13.5px] font-semibold border-b-2 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              tab === 'promo'
                ? 'border-gold text-ink'
                : 'border-transparent text-ink/55 hover:text-ink'
            }`}
          >
            <Gift size={15} />
            <span>Trial &amp; Founding Members Offer</span>
          </button>
        </div>

        {/* TAB 1: SUBSCRIBERS */}
        {tab === 'subscribers' && (
          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-10 text-center text-ink/55 text-[14px]">Loading subscribers…</div>
            ) : !overview || overview.subscribers.length === 0 ? (
              <div className="p-10 text-center text-ink/55 text-[14px]">
                No creator subscribers found yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse min-w-[980px]">
                <thead>
                  <tr className="bg-canvas/70 border-b border-ink/10 text-[11px] uppercase tracking-[0.14em] text-ink/55">
                    <th className="py-3.5 px-5">Creator</th>
                    <th className="py-3.5 px-4">Plan &amp; Status</th>
                    <th className="py-3.5 px-4">Storage</th>
                    <th className="py-3.5 px-4">Staff Seats</th>
                    <th className="py-3.5 px-4">AI / Calls (30d)</th>
                    <th className="py-3.5 px-4">Monthly GBP</th>
                    <th className="py-3.5 px-5 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/10 text-[13.5px]">
                  {overview.subscribers.map((row) => {
                    const isBusy = busyId === `sub-${row.user_id}`;
                    return (
                      <tr key={row.subscription_id} className="hover:bg-canvas/40">
                        <td className="py-4 px-5">
                          <div className="font-semibold text-ink">{row.full_name}</div>
                          <div className="text-[12px] text-ink/55">{row.email}</div>
                          {row.founding_member && (
                            <span className="mt-1 inline-block px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-bold">
                              Founding ({row.founding_months_remaining}m left)
                            </span>
                          )}
                        </td>

                        <td className="py-4 px-4 space-y-1">
                          <div className="flex items-center gap-2">
                            <select
                              disabled={isBusy}
                              value={row.plan_code}
                              onChange={(e) =>
                                void handleSubscriberAction(
                                  row,
                                  { plan_code: e.target.value as SubscriptionPlanCode },
                                  `Updated ${row.full_name} to ${e.target.value} plan.`,
                                )
                              }
                              className="border border-ink/15 rounded-lg px-2 py-1 text-[12.5px] bg-white font-semibold"
                            >
                              {overview.plans.map((p) => (
                                <option key={p.code} value={p.code}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase border ${
                                STATUS_BADGE[row.status] ?? STATUS_BADGE.active
                              }`}
                            >
                              {row.status.replace('_', ' ')}
                            </span>
                          </div>
                          {row.status === 'trialing' && row.trial_ends_at && (
                            <div className="text-[11px] text-sky-700">
                              Trial ends {fmtDate(row.trial_ends_at)}
                            </div>
                          )}
                          {row.status === 'past_due' && row.grace_period_ends_at && (
                            <div className="text-[11px] text-red-700 font-medium">
                              7d grace ends {fmtDate(row.grace_period_ends_at)}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 tabular-nums">
                          <strong>{row.storage_gb_used.toFixed(2)} GB</strong> /{' '}
                          {row.storage_limit_gb} GB
                        </td>

                        <td className="py-4 px-4 tabular-nums">
                          <strong>{row.staff_seats_used}</strong> / {row.total_staff_seats}
                          {row.extra_staff_seats > 0 && (
                            <span className="text-[11.5px] text-ink/55">
                              {' '}
                              (+{row.extra_staff_seats} add-on)
                            </span>
                          )}
                        </td>

                        <td className="py-4 px-4 tabular-nums text-ink/75">
                          {row.ai_requests_30d} AI • {row.calls_created_30d} calls
                        </td>

                        <td className="py-4 px-4 font-semibold tabular-nums">
                          {fmtGbp(row.monthly_total_minor)}
                        </td>

                        <td className="py-4 px-5">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleSubscriberAction(
                                  row,
                                  { extend_trial_days: 14 },
                                  `Extended ${row.full_name}'s trial by 14 days.`,
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100 text-[11.5px] font-semibold cursor-pointer"
                            >
                              +14d Trial
                            </button>

                            {row.status === 'past_due' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleSubscriberAction(
                                    row,
                                    { recover_payment: true },
                                    `Marked ${row.full_name}'s payment as recovered.`,
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-[11.5px] font-semibold cursor-pointer inline-flex items-center gap-1"
                              >
                                <CreditCard size={12} />
                                <span>Recover</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleSubscriberAction(
                                    row,
                                    { trigger_payment_failure: true },
                                    `Triggered 7-day payment failure recovery for ${row.full_name}.`,
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-[11.5px] font-semibold cursor-pointer inline-flex items-center gap-1"
                              >
                                <ShieldAlert size={12} />
                                <span>Fail Payment</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 2: CENTRAL PLAN & ENTITLEMENT EDITOR */}
        {tab === 'plans' && overview && (
          <div className="p-6 space-y-6">
            <div className="p-4 rounded-xl bg-canvas border border-ink/10 text-[13px] text-ink/75 flex items-start gap-2.5">
              <Sparkles size={16} className="text-gold-deep shrink-0 mt-0.5" />
              <span>
                Changes saved here take effect immediately across the public Pricing page, Creator
                Billing portal, and backend API enforcement without code rebuilds. Monthly GBP
                billing only.
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {overview.plans.map((p) => {
                const draft = planDrafts[p.code] ?? p;
                const isBusy = busyId === `plan-${p.code}`;
                return (
                  <div
                    key={p.code}
                    className="rounded-2xl border border-ink/15 p-5 space-y-4 bg-white"
                  >
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-ink/10">
                      <div>
                        <span className="text-[11px] font-mono uppercase tracking-wider text-ink/50">
                          code: {draft.code}
                        </span>
                        <h3 className="font-serif text-[22px] text-ink">{draft.name}</h3>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSavePlan(p.code)}
                        className="px-4 py-2 rounded-xl bg-forest text-white hover:bg-gold hover:text-ink text-[12px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Save size={13} />
                        <span>{isBusy ? 'Saving…' : 'Save Plan'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-[13px]">
                      <div>
                        <label className="block text-[11px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                          Monthly Price (GBP pence)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={draft.monthly_price_minor}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [p.code]: {
                                ...draft,
                                monthly_price_minor: Math.max(0, Number(e.target.value)),
                              },
                            }))
                          }
                          className="w-full border border-ink/15 rounded-lg px-3 py-2 font-mono"
                        />
                        <span className="text-[11px] text-ink/50">
                          = {fmtGbp(draft.monthly_price_minor)}/month
                        </span>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                          Extra Seat Price (GBP pence)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={draft.extra_seat_price_minor}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [p.code]: {
                                ...draft,
                                extra_seat_price_minor: Math.max(0, Number(e.target.value)),
                              },
                            }))
                          }
                          className="w-full border border-ink/15 rounded-lg px-3 py-2 font-mono"
                        />
                        <span className="text-[11px] text-ink/50">
                          = {fmtGbp(draft.extra_seat_price_minor)}/seat/mo
                        </span>
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                          Storage Allowance (GB)
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={draft.storage_gb}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [p.code]: {
                                ...draft,
                                storage_gb: Math.max(1, Number(e.target.value)),
                              },
                            }))
                          }
                          className="w-full border border-ink/15 rounded-lg px-3 py-2 font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                          Included Staff Seats (+ owner)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={draft.included_staff_seats}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [p.code]: {
                                ...draft,
                                included_staff_seats: Math.max(0, Number(e.target.value)),
                              },
                            }))
                          }
                          className="w-full border border-ink/15 rounded-lg px-3 py-2 font-mono"
                        />
                      </div>
                    </div>

                    {/* Feature Entitlement Checkboxes */}
                    <div>
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-ink/55 mb-2">
                        Enabled Feature Entitlements
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-64 overflow-y-auto pr-1 border border-ink/10 rounded-xl p-3 bg-canvas/50">
                        {overview.feature_catalog.map((feat) => (
                          <label
                            key={feat.key}
                            className="flex items-center gap-2 text-[12.5px] text-ink/85 cursor-pointer py-0.5"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(draft.features[feat.key])}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [p.code]: {
                                    ...draft,
                                    features: {
                                      ...draft.features,
                                      [feat.key]: e.target.checked,
                                    },
                                  },
                                }))
                              }
                              className="rounded border-ink/25 accent-forest"
                            />
                            <span className="truncate">{feat.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: TRIAL & LAUNCH PROMO */}
        {tab === 'promo' && (
          <form onSubmit={(e) => void handleSavePromo(e)} className="p-6 space-y-6 max-w-3xl">
            <div className="space-y-4">
              <h3 className="font-serif text-[20px] text-ink">Free Trial Configuration</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex items-center gap-2.5 text-[13.5px] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trialEnabled}
                    onChange={(e) => setTrialEnabled(e.target.checked)}
                    className="accent-forest w-4 h-4"
                  />
                  <span>Enable Free Trial for new creators</span>
                </label>

                <label className="flex items-center gap-2.5 text-[13.5px] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={trialCardRequired}
                    onChange={(e) => setTrialCardRequired(e.target.checked)}
                    className="accent-forest w-4 h-4"
                  />
                  <span>Require payment card at registration</span>
                </label>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                    Trial Duration (days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={trialDays}
                    onChange={(e) => setTrialDays(Number(e.target.value))}
                    className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px]"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                    Trial Feature Access Level
                  </label>
                  <select
                    value={trialTier}
                    onChange={(e) => setTrialTier(e.target.value as SubscriptionPlanCode)}
                    className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] bg-white"
                  >
                    <option value="starter">Starter</option>
                    <option value="professional">Professional</option>
                    <option value="business">Business (Spec Default)</option>
                    <option value="studio">Studio</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11.5px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                    Trial Reminder Days (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={reminderDaysText}
                    onChange={(e) => setReminderDaysText(e.target.value)}
                    placeholder="7, 21, 27"
                    className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px]"
                  />
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-ink/10 space-y-4">
              <h3 className="font-serif text-[20px] text-ink">Founding Members Launch Offer</h3>
              <label className="flex items-center gap-2.5 text-[13.5px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={foundingEnabled}
                  onChange={(e) => setFoundingEnabled(e.target.checked)}
                  className="accent-forest w-4 h-4"
                />
                <span>Enable Founding Members offer for early paying subscribers</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11.5px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                    Discount (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={foundingPct}
                    onChange={(e) => setFoundingPct(Number(e.target.value))}
                    className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px]"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                    Duration (paid months)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={foundingMonths}
                    onChange={(e) => setFoundingMonths(Number(e.target.value))}
                    className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px]"
                  />
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-wider font-semibold text-ink/55 mb-1">
                    Customer Cap
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={foundingMax}
                    onChange={(e) => setFoundingMax(Number(e.target.value))}
                    className="w-full border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px]"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-[12.5px] text-amber-900 flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>
                  Current claim count: <strong>{overview?.promo.founding_claimed_count ?? 0}</strong>{' '}
                  claimed, <strong>{overview?.promo.founding_spots_remaining ?? 0}</strong> spots
                  remaining.
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={busyId === 'promo'}
              className="px-6 py-2.5 rounded-xl bg-forest text-white hover:bg-gold hover:text-ink text-[12.5px] font-bold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save size={14} />
              <span>{busyId === 'promo' ? 'Saving…' : 'Save Trial & Promo Settings'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

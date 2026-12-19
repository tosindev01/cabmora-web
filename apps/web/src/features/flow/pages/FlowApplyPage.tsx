import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  HardDrive,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  ApiError,
  subscriptionsApi,
  type SubscriptionBillingCycle,
  type SubscriptionPlanCode,
  type SubscriptionPlanDto,
} from '@cabmora/api-client';
import LogoWhite from '@/assets/cabmora_white_logo.svg';
import { CrossEcosystemBanner } from '@/shared/site';
import { useAuth } from '@/shared/auth';
import { SubscriptionPlanBadgeIcon } from '@/shared/subscription/SubscriptionPlanBadgeIcon';

const DEFAULT_SIGNUP_PLANS: {
  code: SubscriptionPlanCode;
  name: string;
  monthly_price_minor: number;
  yearly_price_minor: number;
  storage_gb: number;
  included_staff_seats: number;
  tagline: string;
}[] = [
  {
    code: 'starter',
    name: 'Starter',
    monthly_price_minor: 999,
    yearly_price_minor: 9590,
    storage_gb: 10,
    included_staff_seats: 1,
    tagline: 'Essential workspace, client galleries & invoicing.',
  },
  {
    code: 'professional',
    name: 'Professional',
    monthly_price_minor: 1499,
    yearly_price_minor: 14390,
    storage_gb: 50,
    included_staff_seats: 2,
    tagline: 'AI assistant, custom studio website & voice/video calls.',
  },
  {
    code: 'business',
    name: 'Business',
    monthly_price_minor: 1999,
    yearly_price_minor: 19190,
    storage_gb: 200,
    included_staff_seats: 5,
    tagline: 'Advanced gallery security, analytics & staff permissions.',
  },
  {
    code: 'studio',
    name: 'Studio',
    monthly_price_minor: 2499,
    yearly_price_minor: 23990,
    storage_gb: 500,
    included_staff_seats: 10,
    tagline: 'Maximum 500GB vault, 10 staff seats & priority support.',
  },
];

function normalisePlanParam(raw: string | null): SubscriptionPlanCode {
  const val = (raw || '').toLowerCase().trim();
  if (val === 'starter') return 'starter';
  if (val === 'professional' || val === 'pro') return 'professional';
  if (val === 'business') return 'business';
  if (val === 'studio' || val === 'agency') return 'studio';
  return 'professional';
}

function fmtGbp(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export default function FlowApplyPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { register } = useAuth();

  const [plans, setPlans] = useState(DEFAULT_SIGNUP_PLANS);
  const [trialDays, setTrialDays] = useState(30);
  const [yearlyDiscountPercent, setYearlyDiscountPercent] = useState(20);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanCode>(() =>
    normalisePlanParam(searchParams.get('plan')),
  );
  const [billingCycle, setBillingCycle] = useState<SubscriptionBillingCycle>(() =>
    searchParams.get('cycle') === 'yearly' ? 'yearly' : 'monthly',
  );

  const [studioName, setStudioName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    subscriptionsApi
      .getPublicSubscriptionCatalog()
      .then((catalog) => {
        if (catalog.plans?.length) {
          setPlans(
            catalog.plans.map((p: SubscriptionPlanDto) => ({
              code: p.code,
              name: p.name,
              monthly_price_minor: p.monthly_price_minor,
              yearly_price_minor:
                p.yearly_price_minor || Math.round(p.monthly_price_minor * 12 * 0.8),
              storage_gb: p.storage_gb,
              included_staff_seats: p.included_staff_seats,
              tagline: p.tagline,
            })),
          );
        }
        if (catalog.promo?.trial_days) setTrialDays(catalog.promo.trial_days);
        if (catalog.yearly_discount_percent) {
          setYearlyDiscountPercent(catalog.yearly_discount_percent);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register(email.trim(), firstName.trim(), lastName.trim(), password, 'creator', {
        plan_code: selectedPlan,
        billing_cycle: billingCycle,
        studio_name: studioName.trim() || undefined,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not create your creator account. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activePlanMeta = plans.find((p) => p.code === selectedPlan) ?? plans[1]!;

  return (
    <div className="min-h-screen bg-flow-900 text-canvas font-sans overflow-x-hidden selection:bg-gold selection:text-ink">
      {/* Top Bar */}
      <header className="border-b border-canvas/10 bg-flow-900/90 backdrop-blur-md sticky top-0 z-40">
        <CrossEcosystemBanner target="media" />

        <div className="max-w-[1200px] mx-auto px-6 h-20 flex items-center justify-between">
          <Link to="/flow" className="flex items-center gap-2.5">
            <img src={LogoWhite} alt="Cabmora Logo" className="h-8 w-auto object-contain" />
            <div className="flex items-center gap-1.5 pl-2 border-l border-canvas/20">
              <span className="text-[13px] tracking-[0.25em] font-semibold text-gold uppercase font-mono">
                FLOW
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-4 text-xs tracking-wider uppercase">
            <span className="hidden sm:inline text-white/40">Already have a studio account?</span>
            <Link to="/flow/login" className="text-gold font-semibold hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="py-12 sm:py-14 px-5 sm:px-6 max-w-[1040px] mx-auto">
        {/* Header copy */}
        <div className="text-center max-w-[700px] mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gold/10 border border-gold/30 text-[12px] tracking-[0.22em] uppercase text-gold font-semibold mb-4">
            <Sparkles size={14} className="text-gold" />
            <span>Instant Studio Access · {trialDays}-Day Free Trial</span>
          </div>
          <h1 className="font-serif text-[clamp(30px,4vw,44px)] font-normal text-white leading-tight mb-3">
            Create Your Cabmora Flow Studio
          </h1>
          <p className="text-[15px] text-white/70 leading-relaxed">
            Choose your subscription plan below to launch your fresh creator workspace immediately —
            no waiting for admin approval and no credit card required during your {trialDays}-day
            free trial.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-flow-900 border border-white/10 rounded-2xl p-6 sm:p-10 shadow-2xl space-y-8"
        >
          {/* Step 1: Subscription Plan & Billing Cycle */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <label className="block text-[12.5px] tracking-[0.2em] uppercase font-semibold text-gold">
                  Step 1: Choose Your Subscription Plan
                </label>
                <p className="text-[13px] text-white/60 mt-0.5">
                  Includes a {trialDays}-day free trial. Upgrade, downgrade, or cancel anytime.
                </p>
              </div>

              <div className="inline-flex p-1 rounded-full bg-white/5 border border-white/15 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-4 py-1.5 rounded-full text-[12px] font-semibold transition-all cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-gold text-ink'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('yearly')}
                  className={`px-4 py-1.5 rounded-full text-[12px] font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    billingCycle === 'yearly'
                      ? 'bg-gold text-ink'
                      : 'text-white/70 hover:text-white'
                  }`}
                >
                  <span>Yearly</span>
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                    -{yearlyDiscountPercent}%
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {plans.map((tier) => {
                const selected = selectedPlan === tier.code;
                const isPopular = tier.code === 'professional';
                const displayMinor =
                  billingCycle === 'yearly' ? tier.yearly_price_minor : tier.monthly_price_minor;

                return (
                  <button
                    key={tier.code}
                    type="button"
                    onClick={() => setSelectedPlan(tier.code)}
                    className={`cursor-pointer p-4 rounded-xl border transition-all text-left relative flex flex-col justify-between ${
                      selected
                        ? 'border-gold bg-gold/12 text-white shadow-lg ring-1 ring-gold/40'
                        : 'border-white/10 bg-white/5 text-white/75 hover:border-white/25'
                    }`}
                  >
                    {isPopular && (
                      <span className="absolute -top-2.5 right-3 px-2 py-0.5 bg-gold text-flow-900 font-bold text-[10px] uppercase tracking-wider rounded">
                        Popular
                      </span>
                    )}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <SubscriptionPlanBadgeIcon
                          planCode={tier.code}
                          planName={tier.name}
                          variant="icon"
                          size="sm"
                        />
                        <p className="font-serif text-[18px] text-white font-semibold">
                          {tier.name}
                        </p>
                      </div>
                      <p className="text-[18px] text-gold font-mono font-bold">
                        {fmtGbp(displayMinor)}
                        <span className="text-[11.5px] font-sans text-white/60 font-normal">
                          /{billingCycle === 'yearly' ? 'yr' : 'mo'}
                        </span>
                      </p>
                      <p className="text-[12px] text-white/65 leading-snug">{tier.tagline}</p>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-white/10 space-y-1 text-[11.5px] text-white/75">
                      <div className="flex items-center gap-1.5">
                        <HardDrive size={12} className="text-gold shrink-0" />
                        <span>{tier.storage_gb}GB vault</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users size={12} className="text-gold shrink-0" />
                        <span>
                          {tier.included_staff_seats} staff seat
                          {tier.included_staff_seats === 1 ? '' : 's'} (+ owner)
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Account & Studio Details */}
          <div className="space-y-5 pt-4 border-t border-white/10">
            <label className="block text-[12.5px] tracking-[0.2em] uppercase font-semibold text-gold">
              Step 2: Create Your Creator Account
            </label>

            <div>
              <label className="block text-[12px] uppercase tracking-wider text-white/70 mb-1.5 font-medium">
                Studio or Brand Name *
              </label>
              <input
                type="text"
                required
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                placeholder="e.g. Luminary Wedding Films"
                className="w-full px-4 py-3 bg-flow-950 border border-white/15 rounded-lg text-[15px] text-white focus:outline-none focus:border-gold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] uppercase tracking-wider text-white/70 mb-1.5 font-medium">
                  First Name *
                </label>
                <input
                  type="text"
                  required
                  autoComplete="given-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Oliver"
                  className="w-full px-4 py-3 bg-flow-950 border border-white/15 rounded-lg text-[15px] text-white focus:outline-none focus:border-gold"
                />
              </div>

              <div>
                <label className="block text-[12px] uppercase tracking-wider text-white/70 mb-1.5 font-medium">
                  Last Name *
                </label>
                <input
                  type="text"
                  required
                  autoComplete="family-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Sinclair"
                  className="w-full px-4 py-3 bg-flow-950 border border-white/15 rounded-lg text-[15px] text-white focus:outline-none focus:border-gold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] uppercase tracking-wider text-white/70 mb-1.5 font-medium">
                Business Email Address *
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourstudio.com"
                className="w-full px-4 py-3 bg-flow-950 border border-white/15 rounded-lg text-[15px] text-white focus:outline-none focus:border-gold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] uppercase tracking-wider text-white/70 mb-1.5 font-medium">
                  Create Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full px-4 pr-11 py-3 bg-flow-950 border border-white/15 rounded-lg text-[15px] text-white focus:outline-none focus:border-gold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/45 hover:text-gold cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[12px] uppercase tracking-wider text-white/70 mb-1.5 font-medium">
                  Confirm Password *
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full px-4 py-3 bg-flow-950 border border-white/15 rounded-lg text-[15px] text-white focus:outline-none focus:border-gold"
                />
              </div>
            </div>
          </div>

          {/* Summary & Terms */}
          <div className="p-4 rounded-xl bg-white/5 border border-gold/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
            <div className="flex items-center gap-2.5 text-white/85">
              <ShieldCheck size={18} className="text-gold shrink-0" />
              <span>
                Selected plan: <strong className="text-white">Cabmora Flow {activePlanMeta.name}</strong> (
                {billingCycle === 'yearly' ? 'Yearly · 20% Off' : 'Monthly'}) — starts with{' '}
                <strong className="text-gold">{trialDays} days free (£0.00 today)</strong>.
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold text-[12px] shrink-0">
              <Check size={14} /> Instant Access
            </span>
          </div>

          <div className="flex items-start gap-3">
            <input
              type="checkbox"
              id="terms"
              checked={agreedTerms}
              onChange={(e) => setAgreedTerms(e.target.checked)}
              required
              className="mt-1 accent-gold w-4 h-4"
            />
            <label htmlFor="terms" className="text-[13px] text-white/70 leading-relaxed cursor-pointer">
              I agree to the{' '}
              <Link to="/terms" className="text-gold hover:underline">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link to="/privacy" className="text-gold hover:underline">
                Privacy Policy
              </Link>
              . No payment card is required to start my {trialDays}-day free trial.
            </label>
          </div>

          {/* Submit CTA */}
          <div>
            {error && (
              <p
                role="alert"
                className="mb-4 text-center text-[13px] text-danger bg-danger/10 border border-danger/30 rounded-lg py-3 px-4"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="w-full py-4 bg-gold text-flow-900 font-bold text-[13.5px] tracking-[0.18em] uppercase hover:bg-gold-dark transition-all duration-300 shadow-xl flex items-center justify-center gap-2.5 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer rounded-lg"
            >
              <span>
                {submitting
                  ? 'Creating Your Studio…'
                  : `Start ${trialDays}-Day Free Trial & Enter Dashboard`}
              </span>
              {!submitting && <ArrowRight size={17} />}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

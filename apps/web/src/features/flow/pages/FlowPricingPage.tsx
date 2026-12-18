import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  HardDrive,
  ChevronRight,
  Shield,
  Sparkles,
  Sun,
  Moon,
  Users,
  Video,
  Globe,
  Gift,
  Minus,
} from 'lucide-react';
import {
  subscriptionsApi,
  type PublicSubscriptionCatalogDto,
  type SubscriptionBillingCycle,
  type SubscriptionPlanDto,
} from '@cabmora/api-client';
import LogoWhite from '@/assets/cabmora_white_logo.svg';
import { CrossEcosystemBanner } from '@/shared/site';

const FALLBACK_CATALOG: PublicSubscriptionCatalogDto = {
  billing_cycle: 'monthly',
  yearly_discount_percent: 20,
  currency: 'GBP',
  promo: {
    trial_enabled: true,
    trial_days: 30,
    trial_card_required: false,
    trial_feature_tier: 'business',
    trial_reminder_days: [7, 21, 27],
    founding_offer_enabled: true,
    founding_discount_percent: 30,
    founding_duration_months: 3,
    founding_max_customers: 100,
    founding_claimed_count: 0,
    founding_spots_remaining: 100,
  },
  feature_catalog: [
    { key: 'business_dashboard', label: 'Business dashboard', category: 'Core Workspace' },
    { key: 'client_management', label: 'Client management', category: 'Core Workspace' },
    { key: 'booking_management', label: 'Booking management', category: 'Core Workspace' },
    { key: 'payment_management', label: 'Payment management', category: 'Billing & Finance' },
    { key: 'invoice_generation', label: 'Invoice generation', category: 'Billing & Finance' },
    { key: 'project_management', label: 'Project management', category: 'Projects & Delivery' },
    { key: 'work_progress_tracking', label: 'Work progress tracking', category: 'Projects & Delivery' },
    { key: 'active_projects', label: 'Active projects', category: 'Projects & Delivery' },
    { key: 'client_messaging', label: 'Client messaging', category: 'Cabmora Connect' },
    { key: 'client_photo_galleries', label: 'Client photo galleries', category: 'Cabmora Secure Gallery' },
    { key: 'watermark_protection', label: 'Watermark protection', category: 'Cabmora Secure Gallery' },
    { key: 'screenshot_prevention', label: 'Screenshot prevention', category: 'Cabmora Secure Gallery' },
    { key: 'advanced_gallery_security', label: 'Advanced gallery security', category: 'Cabmora Secure Gallery' },
    { key: 'ai_assistant', label: 'AI assistant', category: 'Intelligence & Automation' },
    { key: 'customisable_business_website', label: 'Customisable business website', category: 'Website & Bookings' },
    { key: 'website_booking_integration', label: 'Website booking integration', category: 'Website & Bookings' },
    { key: 'voice_and_video_calls', label: 'Voice and video calls', category: 'Cabmora Connect' },
    { key: 'client_meeting_rooms', label: 'Client meeting rooms', category: 'Cabmora Connect' },
    { key: 'staff_management', label: 'Staff management', category: 'Team & Operations' },
    { key: 'advanced_staff_permissions', label: 'Advanced staff permissions', category: 'Team & Operations' },
    { key: 'business_analytics', label: 'Business analytics', category: 'Intelligence & Automation' },
    { key: 'customised_business_workflows', label: 'Customised business workflows', category: 'Team & Operations' },
    { key: 'advanced_administration', label: 'Advanced administration', category: 'Enterprise & Support' },
    { key: 'priority_support', label: 'Priority support', category: 'Enterprise & Support' },
    { key: 'cabmora_community', label: 'Cabmora Community', category: 'Network & Growth' },
  ],
  plans: [
    {
      code: 'starter',
      name: 'Starter',
      tagline: 'Essential tools for solo creatives launching their Cabmora Flow studio.',
      monthly_price_minor: 999,
      yearly_price_minor: 9590,
      yearly_discount_percent: 20,
      currency: 'GBP',
      storage_gb: 10,
      included_staff_seats: 1,
      extra_seat_price_minor: 499,
      sort_order: 1,
      is_active: true,
      features: {
        business_dashboard: true,
        client_management: true,
        booking_management: true,
        payment_management: true,
        invoice_generation: true,
        project_management: true,
        work_progress_tracking: true,
        active_projects: true,
        client_messaging: true,
        client_photo_galleries: true,
        watermark_protection: true,
        screenshot_prevention: false,
        advanced_gallery_security: false,
        ai_assistant: false,
        customisable_business_website: false,
        website_booking_integration: false,
        voice_and_video_calls: false,
        client_meeting_rooms: false,
        staff_management: true,
        advanced_staff_permissions: false,
        business_analytics: false,
        customised_business_workflows: false,
        advanced_administration: false,
        priority_support: false,
        cabmora_community: true,
      },
    },
    {
      code: 'professional',
      name: 'Professional',
      tagline: 'AI assistant, customisable studio website, calls, and screenshot prevention.',
      monthly_price_minor: 1499,
      yearly_price_minor: 14390,
      yearly_discount_percent: 20,
      currency: 'GBP',
      storage_gb: 50,
      included_staff_seats: 2,
      extra_seat_price_minor: 499,
      sort_order: 2,
      is_active: true,
      features: {
        business_dashboard: true,
        client_management: true,
        booking_management: true,
        payment_management: true,
        invoice_generation: true,
        project_management: true,
        work_progress_tracking: true,
        active_projects: true,
        client_messaging: true,
        client_photo_galleries: true,
        watermark_protection: true,
        screenshot_prevention: true,
        advanced_gallery_security: false,
        ai_assistant: true,
        customisable_business_website: true,
        website_booking_integration: true,
        voice_and_video_calls: true,
        client_meeting_rooms: true,
        staff_management: true,
        advanced_staff_permissions: false,
        business_analytics: false,
        customised_business_workflows: false,
        advanced_administration: false,
        priority_support: false,
        cabmora_community: true,
      },
    },
    {
      code: 'business',
      name: 'Business',
      tagline: 'Advanced gallery security, analytics, staff permissions, and custom workflows.',
      monthly_price_minor: 1999,
      yearly_price_minor: 19190,
      yearly_discount_percent: 20,
      currency: 'GBP',
      storage_gb: 200,
      included_staff_seats: 5,
      extra_seat_price_minor: 599,
      sort_order: 3,
      is_active: true,
      features: {
        business_dashboard: true,
        client_management: true,
        booking_management: true,
        payment_management: true,
        invoice_generation: true,
        project_management: true,
        work_progress_tracking: true,
        active_projects: true,
        client_messaging: true,
        client_photo_galleries: true,
        watermark_protection: true,
        screenshot_prevention: true,
        advanced_gallery_security: true,
        ai_assistant: true,
        customisable_business_website: true,
        website_booking_integration: true,
        voice_and_video_calls: true,
        client_meeting_rooms: true,
        staff_management: true,
        advanced_staff_permissions: true,
        business_analytics: true,
        customised_business_workflows: true,
        advanced_administration: false,
        priority_support: false,
        cabmora_community: true,
      },
    },
    {
      code: 'studio',
      name: 'Studio',
      tagline: 'Maximum 500GB vault, 10 included staff seats, advanced administration & priority support.',
      monthly_price_minor: 2499,
      yearly_price_minor: 23990,
      yearly_discount_percent: 20,
      currency: 'GBP',
      storage_gb: 500,
      included_staff_seats: 10,
      extra_seat_price_minor: 699,
      sort_order: 4,
      is_active: true,
      features: {
        business_dashboard: true,
        client_management: true,
        booking_management: true,
        payment_management: true,
        invoice_generation: true,
        project_management: true,
        work_progress_tracking: true,
        active_projects: true,
        client_messaging: true,
        client_photo_galleries: true,
        watermark_protection: true,
        screenshot_prevention: true,
        advanced_gallery_security: true,
        ai_assistant: true,
        customisable_business_website: true,
        website_booking_integration: true,
        voice_and_video_calls: true,
        client_meeting_rooms: true,
        staff_management: true,
        advanced_staff_permissions: true,
        business_analytics: true,
        customised_business_workflows: true,
        advanced_administration: true,
        priority_support: true,
        cabmora_community: true,
      },
    },
  ],
};

function fmtGbp(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

const PLAN_HIGHLIGHTS: Record<string, string[]> = {
  starter: [
    'Business dashboard, clients, bookings & projects',
    'Payment management & invoice generation',
    'Client messaging & Cabmora Community',
    'Client photo galleries with watermark protection',
    'Staff management (owner + 1 additional staff seat)',
  ],
  professional: [
    'Everything in Starter, plus 50GB vault',
    'AI assistant & automated workflows',
    'Customisable business website & booking integration',
    'Voice & video calls + client meeting rooms',
    'Screenshot prevention (where supported)',
  ],
  business: [
    'Everything in Professional, plus 200GB vault',
    'Advanced gallery security & capture detection',
    'Advanced staff permissions (5 additional seats)',
    'Business analytics & customised workflows',
    'Owner + 5 additional internal staff seats',
  ],
  studio: [
    'Everything in Business, plus 500GB vault',
    '10 additional internal staff seats included',
    'Advanced administration controls',
    'Priority studio support',
    'Built for high-volume creative teams',
  ],
};

export default function FlowPricingPage() {
  const [themeMode, setThemeMode] = useState<'light' | 'softDark'>('light');
  const [catalog, setCatalog] = useState<PublicSubscriptionCatalogDto>(FALLBACK_CATALOG);

  useEffect(() => {
    window.scrollTo(0, 0);
    subscriptionsApi
      .getPublicSubscriptionCatalog()
      .then((live) => {
        if (live && live.plans.length > 0) setCatalog(live);
      })
      .catch(() => {
        // Keep exact specification defaults if API is unreachable
      });
  }, []);

  const isLight = themeMode === 'light';
  const [billingCycle, setBillingCycle] = useState<SubscriptionBillingCycle>('monthly');
  const { plans, feature_catalog, promo } = catalog;

  return (
    <div
      className={`min-h-screen font-sans transition-colors duration-300 selection:bg-gold selection:text-ink ${
        isLight ? 'bg-canvas text-gray-900' : 'bg-flow-800 text-canvas'
      }`}
    >
      {/* Header */}
      <header
        className={`sticky top-0 z-50 backdrop-blur-md border-b transition-colors ${
          isLight ? 'bg-white/95 border-gray-200/80' : 'bg-flow-800/95 border-white/10'
        }`}
      >
        <CrossEcosystemBanner target="media" />

        <div className="max-w-[1320px] mx-auto px-6 lg:px-12 h-20 flex items-center justify-between">
          <Link to="/flow" className="flex items-center gap-2.5 group">
            <img
              src={LogoWhite}
              alt="Cabmora Logo"
              className={`h-7 w-auto object-contain transition-opacity group-hover:opacity-100 ${
                isLight ? 'invert brightness-0 opacity-90' : 'opacity-95'
              }`}
            />
            <div
              className={`flex items-center gap-2 pl-2.5 border-l ${
                isLight ? 'border-gray-300' : 'border-white/20'
              }`}
            >
              <span
                className={`text-[13px] tracking-[0.24em] font-semibold uppercase font-mono ${
                  isLight ? 'text-gold-deep' : 'text-gold'
                }`}
              >
                FLOW
              </span>
              <span className={isLight ? 'text-gray-300 font-light' : 'text-white/20 font-light'}>
                /
              </span>
              <span
                className={`text-[12.5px] tracking-[0.2em] font-medium uppercase font-mono ${
                  isLight ? 'text-gray-500' : 'text-white/50'
                }`}
              >
                PLANS
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-6 sm:gap-8">
            <nav className="hidden sm:flex items-center gap-6 sm:gap-8">
              <Link
                to="/flow#features"
                className={`text-[14px] font-semibold tracking-wider uppercase transition-colors ${
                  isLight ? 'text-gray-600 hover:text-gray-950' : 'text-white/70 hover:text-white'
                }`}
              >
                Features
              </Link>
              <Link
                to="/flow/pricing"
                className={`text-[14px] font-semibold tracking-wider uppercase border-b-2 pb-0.5 ${
                  isLight ? 'text-gold-deep border-gold-deep' : 'text-gold border-gold'
                }`}
              >
                Plans
              </Link>
            </nav>

            <div className="flex items-center gap-4 sm:gap-6">
              <Link
                to="/flow/login"
                className={`text-[13.5px] tracking-[0.14em] uppercase font-semibold transition-colors duration-300 ${
                  isLight ? 'text-gray-700 hover:text-gold-deep' : 'text-white/80 hover:text-gold'
                }`}
              >
                Sign in
              </Link>
              <Link
                to="/flow/apply"
                className="text-[13.5px] tracking-[0.16em] uppercase font-semibold bg-gold text-ink px-6 py-[12px] hover:bg-canvas hover:text-ink transition-colors duration-300 inline-block shadow-sm"
              >
                Start {promo.trial_days}-Day Trial
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="py-14 sm:py-20 px-6 max-w-[1280px] mx-auto space-y-16">
        {/* Hero */}
        <div className="text-center max-w-[780px] mx-auto">
          <div
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border mb-4 text-[12.5px] font-semibold tracking-[0.18em] uppercase"
            style={{
              backgroundColor: isLight ? 'var(--color-white)' : 'rgba(255, 255, 255, 0.05)',
              borderColor: isLight ? 'var(--color-mist)' : 'rgba(255, 255, 255, 0.12)',
              color: isLight ? 'var(--color-gold-deep)' : 'var(--color-gold)',
            }}
          >
            <Sparkles size={14} className="text-gold" />
            <span>Monthly &amp; Yearly Subscriptions · GBP (£)</span>
          </div>

          <h1
            className={`font-serif text-[clamp(32px,4.4vw,54px)] font-normal leading-[1.1] mb-4 tracking-tight ${
              isLight ? 'text-gray-950' : 'text-white'
            }`}
          >
            One account. One platform. <br />
            <span className={isLight ? 'italic text-gold-deep' : 'italic text-gold'}>
              One place to manage your entire creative business.
            </span>
          </h1>

          <p
            className={`text-base sm:text-lg leading-relaxed font-light max-w-[660px] mx-auto ${
              isLight ? 'text-gray-600' : 'text-white/70'
            }`}
          >
            Manage clients, bookings, payments, projects, communication, and creative delivery from
            one consistent Cabmora Flow experience. Flexible monthly billing or save{' '}
            {catalog.yearly_discount_percent || 20}% with yearly plans.
          </p>

          {/* Monthly / Yearly Switcher */}
          <div className="mt-7 flex justify-center">
            <div
              className={`inline-flex p-1 rounded-full border ${
                isLight ? 'bg-white border-gray-200' : 'bg-white/5 border-white/15'
              }`}
            >
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-5 py-2 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-gold text-ink shadow-xs'
                    : isLight
                      ? 'text-gray-600 hover:text-gray-950'
                      : 'text-white/75 hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`px-5 py-2 rounded-full text-[13px] font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  billingCycle === 'yearly'
                    ? 'bg-gold text-ink shadow-xs'
                    : isLight
                      ? 'text-gray-600 hover:text-gray-950'
                      : 'text-white/75 hover:text-white'
                }`}
              >
                <span>Yearly</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10.5px] font-bold">
                  Save {catalog.yearly_discount_percent || 20}%
                </span>
              </button>
            </div>
          </div>

          {/* Trial & Founding Members Launch Banner */}
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 flex-wrap">
            {promo.trial_enabled && (
              <div
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold border ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                }`}
              >
                <Check size={15} />
                <span>
                  {promo.trial_days}-day free trial ({promo.trial_feature_tier} features ·{' '}
                  {promo.trial_card_required ? 'card required' : 'no payment card required'})
                </span>
              </div>
            )}

            {promo.founding_offer_enabled && promo.founding_spots_remaining > 0 && (
              <div
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold border ${
                  isLight
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-gold/15 border-gold/40 text-gold'
                }`}
              >
                <Gift size={15} />
                <span>
                  Founding Members: {promo.founding_discount_percent}% off first{' '}
                  {promo.founding_duration_months} paid months ({promo.founding_spots_remaining} of{' '}
                  {promo.founding_max_customers} spots left)
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setThemeMode(isLight ? 'softDark' : 'light')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-[12px] font-semibold cursor-pointer transition-colors ${
                isLight
                  ? 'bg-white border-gray-200 text-gray-700 hover:border-gray-400'
                  : 'bg-white/5 border-white/15 text-white/80 hover:border-gold'
              }`}
            >
              {isLight ? <Moon size={14} /> : <Sun size={14} />}
              <span>{isLight ? 'Dark view' : 'Light view'}</span>
            </button>
          </div>
        </div>

        {/* 4 Monthly GBP Subscription Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
          {plans.map((plan: SubscriptionPlanDto) => {
            const isPopular = plan.code === 'professional';
            const foundingMinor =
              promo.founding_offer_enabled && promo.founding_spots_remaining > 0
                ? Math.round(
                    (plan.monthly_price_minor * (100 - promo.founding_discount_percent)) / 100,
                  )
                : null;
            const highlights = PLAN_HIGHLIGHTS[plan.code] ?? [];

            return (
              <div
                key={plan.code}
                className={`relative rounded-3xl p-7 flex flex-col justify-between transition-all border ${
                  isPopular
                    ? isLight
                      ? 'bg-forest text-white border-gold shadow-2xl ring-2 ring-gold/40'
                      : 'bg-flow-700 text-white border-gold shadow-2xl ring-2 ring-gold/40'
                    : isLight
                      ? 'bg-white text-gray-900 border-gray-200 shadow-sm hover:border-gold/60'
                      : 'bg-flow-700/60 text-white border-white/10 hover:border-gold/40'
                }`}
              >
                {isPopular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-gold text-ink text-[11px] font-bold uppercase tracking-[0.14em] shadow-md whitespace-nowrap">
                    Most Popular
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-serif text-[26px] font-semibold">{plan.name}</h2>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                        isPopular
                          ? 'bg-gold/20 text-gold border border-gold/30'
                          : isLight
                            ? 'bg-canvas text-ink/70 border border-ink/10'
                            : 'bg-white/10 text-white/80'
                      }`}
                    >
                      {plan.storage_gb}GB
                    </span>
                  </div>

                  <p
                    className={`mt-2 text-[13.5px] leading-relaxed min-h-[44px] ${
                      isPopular
                        ? 'text-white/80'
                        : isLight
                          ? 'text-gray-600'
                          : 'text-white/70'
                    }`}
                  >
                    {plan.tagline}
                  </p>

                  {/* Price */}
                  <div className="mt-6 pb-5 border-b border-current/10">
                    {billingCycle === 'yearly' ? (
                      <>
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-serif text-[38px] font-bold tabular-nums leading-none">
                            {fmtGbp(
                              plan.yearly_price_minor ||
                                Math.round(plan.monthly_price_minor * 12 * 0.8),
                            )}
                          </span>
                          <span className="text-[13px] opacity-70">/ year</span>
                        </div>
                        <div
                          className={`mt-2 text-[12px] font-semibold ${
                            isPopular ? 'text-gold' : isLight ? 'text-emerald-700' : 'text-gold'
                          }`}
                        >
                          {fmtGbp(
                            Math.round(
                              (plan.yearly_price_minor ||
                                Math.round(plan.monthly_price_minor * 12 * 0.8)) / 12,
                            ),
                          )}
                          /mo equivalent · Save {catalog.yearly_discount_percent || 20}% annually
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-serif text-[40px] font-bold tabular-nums leading-none">
                            {fmtGbp(plan.monthly_price_minor)}
                          </span>
                          <span className="text-[13px] opacity-70">/ month</span>
                        </div>
                        {foundingMinor !== null && (
                          <div
                            className={`mt-2 text-[12px] font-semibold ${
                              isPopular ? 'text-gold' : isLight ? 'text-emerald-700' : 'text-gold'
                            }`}
                          >
                            Founding Members: {fmtGbp(foundingMinor)}/mo for first{' '}
                            {promo.founding_duration_months} months
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Key Allowances */}
                  <div className="mt-5 space-y-2.5 text-[13px]">
                    <div className="flex items-center gap-2.5 font-semibold">
                      <HardDrive
                        size={15}
                        className={isPopular ? 'text-gold' : 'text-gold-deep'}
                      />
                      <span>{plan.storage_gb}GB secure media storage</span>
                    </div>
                    <div className="flex items-center gap-2.5 font-semibold">
                      <Users size={15} className={isPopular ? 'text-gold' : 'text-gold-deep'} />
                      <span>
                        {plan.included_staff_seats} additional staff{' '}
                        {plan.included_staff_seats === 1 ? 'member' : 'members'} (+ owner)
                      </span>
                    </div>
                    <div className="text-[12px] opacity-70 pl-6">
                      Extra staff seats: {fmtGbp(plan.extra_seat_price_minor)}/seat/mo
                    </div>
                  </div>

                  {/* Feature Bullets */}
                  <ul className="mt-6 space-y-2.5 text-[13px]">
                    {highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check
                          size={15}
                          className={`shrink-0 mt-0.5 ${
                            isPopular ? 'text-gold' : 'text-emerald-600'
                          }`}
                        />
                        <span className="opacity-90">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to="/flow/apply"
                  className={`mt-8 w-full py-3.5 px-4 rounded-xl text-[12.5px] uppercase tracking-[0.14em] font-bold flex items-center justify-center gap-2 transition-colors ${
                    isPopular
                      ? 'bg-gold text-ink hover:bg-white'
                      : isLight
                        ? 'bg-forest text-white hover:bg-gold hover:text-ink'
                        : 'bg-white text-ink hover:bg-gold'
                  }`}
                >
                  <span>Start {promo.trial_days}-Day Free Trial</span>
                  <ChevronRight size={15} />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Staff Allowance & Additional Seat Pricing Clarification */}
        <section
          className={`rounded-3xl border p-6 sm:p-8 ${
            isLight ? 'bg-white border-gray-200 shadow-sm' : 'bg-flow-700/60 border-white/10'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-[540px] space-y-2">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.16em] text-gold-deep">
                Additional Staff Seats
              </div>
              <h2 className="font-serif text-[26px] font-semibold">
                Add team seats anytime without upgrading your plan
              </h2>
              <p className={`text-[14px] leading-relaxed ${isLight ? 'text-gray-600' : 'text-white/75'}`}>
                Included staff seats are always <strong>additional to the business owner&apos;s account</strong>{' '}
                (for example, Starter includes the owner plus 1 additional staff member). Client
                accounts, gallery viewers, and booking customers <strong>never count</strong> as paid
                staff seats.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
              {plans.map((p) => (
                <div
                  key={p.code}
                  className={`rounded-2xl p-4 text-center border ${
                    isLight ? 'bg-canvas border-ink/10' : 'bg-flow-800/80 border-white/10'
                  }`}
                >
                  <div className="text-[12px] font-semibold opacity-70">{p.name}</div>
                  <div className="font-serif text-[22px] font-bold mt-1 tabular-nums">
                    {fmtGbp(p.extra_seat_price_minor)}
                  </div>
                  <div className="text-[11px] opacity-60">per seat / month</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Full 25-Feature Comparison Matrix */}
        <section
          className={`rounded-3xl border overflow-hidden ${
            isLight ? 'bg-white border-gray-200 shadow-sm' : 'bg-flow-700/60 border-white/10'
          }`}
        >
          <div className="px-6 sm:px-8 py-6 border-b border-current/10">
            <h2 className="font-serif text-[28px] font-semibold">Full Feature Comparison</h2>
            <p className={`text-[14px] mt-1 ${isLight ? 'text-gray-600' : 'text-white/70'}`}>
              Every Cabmora Flow capability across Starter, Professional, Business, and Studio.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className={isLight ? 'bg-forest text-white' : 'bg-flow-800 text-white'}>
                  <th className="py-4 px-6 text-[12px] font-bold uppercase tracking-[0.14em]">
                    Feature
                  </th>
                  {plans.map((plan) => (
                    <th
                      key={plan.code}
                      className="py-4 px-4 text-center text-[12px] font-bold uppercase tracking-[0.14em]"
                    >
                      <div>{plan.name}</div>
                      <div className="text-gold text-[11px] font-normal mt-0.5">
                        {fmtGbp(plan.monthly_price_minor)}/mo
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-current/10 text-[13.5px]">
                {/* Allowance rows */}
                <tr className={isLight ? 'bg-canvas/70 font-semibold' : 'bg-white/5 font-semibold'}>
                  <td className="py-3.5 px-6">Storage allowance</td>
                  {plans.map((p) => (
                    <td key={p.code} className="py-3.5 px-4 text-center tabular-nums">
                      {p.storage_gb}GB
                    </td>
                  ))}
                </tr>
                <tr className={isLight ? 'bg-canvas/70 font-semibold' : 'bg-white/5 font-semibold'}>
                  <td className="py-3.5 px-6">Included additional staff seats (+ owner)</td>
                  {plans.map((p) => (
                    <td key={p.code} className="py-3.5 px-4 text-center tabular-nums">
                      {p.included_staff_seats}
                    </td>
                  ))}
                </tr>

                {feature_catalog.map((feat) => (
                  <tr
                    key={feat.key}
                    className={isLight ? 'hover:bg-canvas/40' : 'hover:bg-white/5'}
                  >
                    <td className="py-3 px-6 font-medium">{feat.label}</td>
                    {plans.map((plan) => {
                      const enabled = Boolean(plan.features[feat.key]);
                      return (
                        <td key={plan.code} className="py-3 px-4 text-center">
                          {enabled ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-600">
                              <Check size={14} strokeWidth={2.5} />
                            </span>
                          ) : (
                            <Minus size={15} className="mx-auto opacity-30" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Product Pillars: Website, Secure Gallery, Connect */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div
            className={`rounded-2xl border p-6 space-y-2.5 ${
              isLight ? 'bg-white border-gray-200' : 'bg-flow-700/60 border-white/10'
            }`}
          >
            <Globe size={22} className="text-gold-deep" />
            <h3 className="font-serif text-[20px] font-semibold">Customisable Studio Website</h3>
            <p className={`text-[13.5px] leading-relaxed ${isLight ? 'text-gray-600' : 'text-white/75'}`}>
              Ready-made self-customisable template (Professional and above) with your logo, colours,
              portfolio, packages, preview, publish controls, and direct booking enquiries into your
              Cabmora Flow dashboard.
            </p>
          </div>

          <div
            className={`rounded-2xl border p-6 space-y-2.5 ${
              isLight ? 'bg-white border-gray-200' : 'bg-flow-700/60 border-white/10'
            }`}
          >
            <Shield size={22} className="text-gold-deep" />
            <h3 className="font-serif text-[20px] font-semibold">Cabmora Secure Gallery</h3>
            <p className={`text-[13.5px] leading-relaxed ${isLight ? 'text-gray-600' : 'text-white/75'}`}>
              Non-destructive preview watermarks on all plans, screenshot prevention from
              Professional upwards (subject to device/browser support), and capture-attempt detection
              with session controls on Business and Studio.
            </p>
          </div>

          <div
            className={`rounded-2xl border p-6 space-y-2.5 ${
              isLight ? 'bg-white border-gray-200' : 'bg-flow-700/60 border-white/10'
            }`}
          >
            <Video size={22} className="text-gold-deep" />
            <h3 className="font-serif text-[20px] font-semibold">Cabmora Connect</h3>
            <p className={`text-[13.5px] leading-relaxed ${isLight ? 'text-gray-600' : 'text-white/75'}`}>
              In-app client messaging is included on all four plans. Voice calls, video calls, call
              requests, scheduled meetings, and client meeting rooms unlock from Professional
              upwards.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

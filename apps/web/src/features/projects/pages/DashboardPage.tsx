import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CalendarCheck,
  Camera,
  CheckCircle2,
  Clock,
  CloudSun,
  Compass,
  Folder,
  HardDrive,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  PhoneIncoming,
  Plus,
  Quote,
  Sparkles,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  Wind,
} from 'lucide-react';
import {
  collaborationApi,
  creatorEnquiriesApi,
  creatorProjectsApi,
  reportsApi,
  subscriptionsApi,
  type CreatorBriefingDto,
  type CreatorEnquiry,
  type CreatorReportDto,
  type CreatorSubscriptionDetailDto,
  type DirectMessageThreadDto,
  type Project,
  type ProjectCallDto,
} from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useAuth } from '@/shared/auth';
import { CreatorWelcomeModal } from '@/features/projects/components/CreatorWelcomeModal';
import { ensureRichBriefing } from '@/shared/collaboration/studioWorkspaceStore';
import { SubscriptionPlanBadgeIcon } from '@/shared/subscription/SubscriptionPlanBadgeIcon';

const CREATOR_BRIEFING_SEEN_KEY = 'cabmora_creator_briefing_seen_v2';

function formatMoney(minor: number, currency = 'GBP'): string {
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '£';
  const amount = Math.abs(minor) / 100;
  const formatted = amount.toLocaleString('en-GB', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return minor < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CM';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return 'Date TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function stageBadgeClasses(stage: string): string {
  switch (stage) {
    case 'delivered':
    case 'closed':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    case 'in_review':
      return 'bg-sky-50 text-sky-700 border border-sky-200';
    case 'shooting':
    case 'editing':
      return 'bg-amber-50 text-amber-800 border border-amber-200';
    case 'booked':
      return 'bg-gold/15 text-gold-deep border border-gold/35';
    default:
      return 'bg-[#F0F2F5] text-ink/70 border border-ink/10';
  }
}

function enquiryBadgeClasses(status: string): string {
  switch (status) {
    case 'new':
      return 'bg-amber-50 text-amber-800 border border-amber-200';
    case 'converted':
    case 'consultation_booked':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    case 'contacted':
      return 'bg-sky-50 text-sky-700 border border-sky-200';
    default:
      return 'bg-[#F0F2F5] text-ink/70 border border-ink/10';
  }
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [enquiries, setEnquiries] = useState<CreatorEnquiry[]>([]);
  const [threads, setThreads] = useState<DirectMessageThreadDto[]>([]);
  const [calls, setCalls] = useState<ProjectCallDto[]>([]);
  const [teamCount, setTeamCount] = useState(0);
  const [report, setReport] = useState<CreatorReportDto | null>(null);
  const [subscription, setSubscription] = useState<CreatorSubscriptionDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [briefing, setBriefing] = useState<CreatorBriefingDto | null>(null);
  const [briefOpen, setBriefOpen] = useState(false);

  const loadLive = useCallback(async () => {
    try {
      const [projPage, enqPage, msgThreads, myCalls, team, briefDto, monthlyReport, subDetail] =
        await Promise.all([
          creatorProjectsApi
            .listProjects({ limit: 50, offset: 0 })
            .catch(() => ({ items: [], total: 0 })),
          creatorEnquiriesApi
            .listEnquiries({ limit: 50, offset: 0 })
            .catch(() => ({ items: [], total: 0 })),
          collaborationApi.listMessageThreads().catch(() => []),
          collaborationApi.listMyCalls().catch(() => []),
          collaborationApi.listCreatorTeamMembers().catch(() => []),
          collaborationApi.getCreatorBriefing().catch(() => null),
          reportsApi.getCreatorReport('monthly').catch(() => null),
          subscriptionsApi.getMySubscription().catch(() => null),
        ]);
      setProjects(projPage.items);
      setEnquiries(enqPage.items);
      setThreads(msgThreads);
      setCalls(myCalls);
      setTeamCount(team.length);
      setReport(monthlyReport);
      setSubscription(subDetail);
      const resolvedBrief = ensureRichBriefing(briefDto, user?.first_name);
      setBriefing(resolvedBrief);
      if (
        typeof window !== 'undefined' &&
        !window.sessionStorage.getItem(CREATOR_BRIEFING_SEEN_KEY)
      ) {
        setBriefOpen(true);
        window.sessionStorage.setItem(CREATOR_BRIEFING_SEEN_KEY, '1');
      }
    } finally {
      setLoading(false);
    }
  }, [user?.first_name]);

  useEffect(() => {
    window.scrollTo(0, 0);
    void loadLive();
    const timer = window.setInterval(() => {
      void loadLive();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [loadLive]);

  const unreadThreads = useMemo(
    () => threads.filter((t) => t.unread_count > 0),
    [threads],
  );
  const unreadMessages = useMemo(
    () => unreadThreads.reduce((sum, t) => sum + t.unread_count, 0),
    [unreadThreads],
  );
  const newEnquiries = useMemo(
    () => enquiries.filter((e) => e.status === 'new').length,
    [enquiries],
  );
  const activeProjects = useMemo(
    () => projects.filter((p) => p.stage !== 'closed'),
    [projects],
  );
  const deliveredProjectsCount = useMemo(
    () => projects.filter((p) => p.stage === 'delivered' || p.stage === 'closed').length,
    [projects],
  );
  const avgProgress = useMemo(() => {
    if (activeProjects.length === 0) return 0;
    const sum = activeProjects.reduce((acc, p) => acc + (p.progress || 0), 0);
    return Math.round(sum / activeProjects.length);
  }, [activeProjects]);

  const pendingCalls = useMemo(
    () => calls.filter((c) => c.status === 'pending').length,
    [calls],
  );

  const nextUpcomingProject = useMemo(() => {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const upcoming = projects
      .filter((p) => {
        if (p.stage === 'closed' || p.stage === 'delivered' || !p.event_date) return false;
        const parsed = new Date(p.event_date);
        if (Number.isNaN(parsed.getTime())) return false;
        const dayStart = new Date(
          parsed.getFullYear(),
          parsed.getMonth(),
          parsed.getDate(),
        ).getTime();
        return dayStart >= todayStart;
      })
      .sort((a, b) => new Date(a.event_date!).getTime() - new Date(b.event_date!).getTime());
    return upcoming[0] ?? null;
  }, [projects]);

  const cashFlowBuckets = useMemo(() => {
    const series = report?.cash_flow_series ?? [];
    if (series.length === 0) return [];
    const maxVal = Math.max(
      1,
      ...series.map((b) => Math.max(b.inflow_minor, b.outflow_minor)),
    );
    return series.map((b) => ({
      ...b,
      inPct: Math.max(b.inflow_minor > 0 ? 12 : 4, Math.round((b.inflow_minor / maxVal) * 100)),
      outPct: Math.max(b.outflow_minor > 0 ? 12 : 4, Math.round((b.outflow_minor / maxVal) * 100)),
    }));
  }, [report?.cash_flow_series]);

  const hasCashFlowActivity = useMemo(
    () =>
      Boolean(
        report &&
          (report.total_income_minor > 0 ||
            report.total_expenses_minor > 0 ||
            report.outstanding_minor > 0),
      ),
    [report],
  );

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    [],
  );

  const dailyQuote = useMemo(() => {
    const quotes: Array<{ text: string; author: string }> = [
      {
        text: 'Every frame tells a story—show up today ready to capture moments people will treasure for a lifetime.',
        author: 'Cabmora Daily',
      },
      {
        text: 'Great photography is about depth of feeling, not depth of field.',
        author: 'Peter Adams',
      },
      {
        text: 'Creativity takes courage. Trust your eye, refine your craft, and deliver beyond expectations.',
        author: 'Henri Matisse',
      },
      {
        text: 'Light makes photography. Embrace light, admire it, and let it guide every frame you shoot today.',
        author: 'George Eastman',
      },
      {
        text: 'Consistency turns talent into a thriving studio. Small focused steps today build your legacy.',
        author: 'Cabmora Daily',
      },
      {
        text: 'The best camera is the vision behind it—your perspective is what clients book you for.',
        author: 'Cabmora Daily',
      },
      {
        text: 'When you shoot with heart and deliver with excellence, your work becomes your loudest marketing.',
        author: 'Cabmora Daily',
      },
      {
        text: 'Do not wait for inspiration—create momentum, and inspiration will meet you behind the lens.',
        author: 'Cabmora Daily',
      },
      {
        text: 'You do not take a photograph; you make it.',
        author: 'Ansel Adams',
      },
      {
        text: 'Every client trusts you with an unrepeatable day. Honour it with preparation, presence, and artistry.',
        author: 'Cabmora Daily',
      },
      {
        text: 'Stay curious, keep experimenting, and let every project push your visual storytelling a level higher.',
        author: 'Cabmora Daily',
      },
      {
        text: 'Success in creative business comes from pairing timeless craft with effortless client care.',
        author: 'Cabmora Daily',
      },
      {
        text: 'In photography there is a reality so subtle that it becomes more real than reality itself.',
        author: 'Alfred Stieglitz',
      },
      {
        text: 'Big studios are built one delivered gallery, one happy client, and one bold creative choice at a time.',
        author: 'Cabmora Daily',
      },
      {
        text: 'Protect your creative energy today—focus on the work that moves your artistry and business forward.',
        author: 'Cabmora Daily',
      },
      {
        text: 'Your unique style is your superpower. Create boldly and let your portfolio speak with confidence.',
        author: 'Cabmora Daily',
      },
    ];
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 0).getTime();
    const dayOfYear = Math.floor((now.getTime() - startOfYear) / 86_400_000);
    return quotes[Math.abs(dayOfYear) % quotes.length]!;
  }, []);

  const currency = report?.currency || 'GBP';
  const rawWeather = briefing?.next_project_weather ?? null;
  const weather =
    rawWeather && rawWeather.days_until_shoot >= 0 ? rawWeather : null;

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Dashboard"
            icon={LayoutDashboard}
            onToggleSidebar={toggleSidebar}
          >
            <button
              type="button"
              onClick={() => {
                setBriefOpen(true);
                void loadLive();
              }}
              className="px-3.5 py-2 rounded-xl border border-gold/45 bg-gold/12 text-ink text-[12.5px] font-semibold hover:bg-gold hover:text-ink transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles size={14} className="text-gold-deep" />
              <span>AI Brief</span>
            </button>
            <Link
              to="/projects"
              className="px-4 py-2 rounded-xl bg-forest text-white text-[12.5px] font-semibold hover:bg-forest-dark transition-colors inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus size={14} className="text-gold" />
              <span>New Project</span>
            </Link>
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 min-h-0 px-3 sm:px-5 lg:px-6 py-4 sm:py-5 overflow-y-auto bg-canvas">
            <div className="w-full space-y-5 pb-8">
              {/* ── 1. SLEEK STUDIO HERO BANNER (Light-First, Theme-Aware) ── */}
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className="bg-white rounded-2xl border border-ink/10 shadow-sm overflow-hidden"
              >
                <div className="h-1 w-full bg-gradient-to-r from-forest via-gold to-forest" />

                <div className="px-5 sm:px-6 lg:px-7 pt-5 pb-5 space-y-5">
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F0F2F5] text-ink/70 text-[11px] font-bold uppercase tracking-[0.16em]">
                          <Calendar size={11} className="text-gold-deep" />
                          <span>{todayFormatted}</span>
                        </span>
                        {subscription && (
                          <SubscriptionPlanBadgeIcon
                            planCode={subscription.effective_plan_code || subscription.plan_code}
                            planName={subscription.effective_plan_name || subscription.plan_name}
                            status={subscription.status}
                            variant="pill"
                            size="sm"
                          />
                        )}
                      </div>

                      <h1 className="text-[26px] sm:text-[32px] font-bold text-ink leading-tight tracking-tight">
                        {getGreeting()}
                        {user?.first_name ? `, ${user.first_name}` : ''}.
                      </h1>

                      <div className="flex items-start gap-2 max-w-2xl pt-0.5">
                        <Quote size={15} className="text-gold-deep shrink-0 mt-0.5" />
                        <p className="text-[14px] text-ink/70 font-medium leading-relaxed">
                          <span className="italic">&ldquo;{dailyQuote.text}&rdquo;</span>{' '}
                          <span className="not-italic text-[12px] font-semibold text-gold-deep whitespace-nowrap">
                            — {dailyQuote.author}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Quick Navigation Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-ink/10">
                    {[
                      {
                        label: 'Projects Workspace',
                        meta: `${projects.length} total shoots`,
                        to: '/projects',
                        icon: Folder,
                      },
                      {
                        label: 'Client Bookings',
                        meta: `${newEnquiries} awaiting triage`,
                        to: '/bookings',
                        icon: CalendarCheck,
                      },
                      {
                        label: 'Reports & Cash Flow',
                        meta: report ? report.period_label : 'Monthly summary',
                        to: '/reports',
                        icon: BarChart3,
                      },
                      {
                        label: 'Community Wall',
                        meta: 'Showcase completed jobs',
                        to: '/community',
                        icon: Compass,
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          className="group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] border border-transparent hover:border-gold/40 transition-all"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-white border border-ink/10 flex items-center justify-center text-forest shrink-0 group-hover:border-gold/50 transition-colors">
                              <Icon size={15} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[12.5px] font-bold text-ink truncate">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-ink/55 truncate">{item.meta}</div>
                            </div>
                          </div>
                          <ArrowRight
                            size={14}
                            className="text-ink/40 group-hover:text-ink group-hover:translate-x-0.5 transition-all shrink-0"
                          />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </motion.section>

              {/* ── 2. EXECUTIVE 4-CARD LIVE STUDIO KPI GRID ── */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* KPI 1: Monthly Income */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Link
                    to="/reports"
                    className="group block h-full bg-white rounded-2xl border border-ink/10 hover:border-gold/60 p-5 shadow-sm hover:shadow-md transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-ink/55">
                        Monthly Income
                      </span>
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Wallet size={17} />
                      </div>
                    </div>
                    <div className="text-[30px] font-bold text-ink mt-3 tabular-nums tracking-tight">
                      {loading
                        ? '—'
                        : formatMoney(report?.total_income_minor ?? 0, currency)}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
                      <span className="text-ink/60 font-medium truncate">
                        {report && report.outstanding_minor > 0
                          ? `${formatMoney(report.outstanding_minor, currency)} unpaid`
                          : 'No unpaid balances'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-emerald-700 shrink-0">
                        <TrendingUp size={12} />
                        <span>Reports</span>
                      </span>
                    </div>
                  </Link>
                </motion.div>

                {/* KPI 2: Active Projects */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Link
                    to="/projects"
                    className="group block h-full bg-white rounded-2xl border border-ink/10 hover:border-gold/60 p-5 shadow-sm hover:shadow-md transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-ink/55">
                        Active Projects
                      </span>
                      <div className="w-9 h-9 rounded-xl bg-gold/15 border border-gold/35 text-gold-deep flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Folder size={17} />
                      </div>
                    </div>
                    <div className="flex items-baseline gap-2.5 mt-3">
                      <span className="text-[30px] font-bold text-ink tabular-nums tracking-tight">
                        {loading ? '—' : activeProjects.length}
                      </span>
                      <span className="text-[12px] font-semibold text-ink/55">
                        / {projects.length} total
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-1.5">
                      <div className="h-1.5 w-full rounded-full bg-[#F0F2F5] overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${avgProgress}%` }}
                          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                          className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-gold"
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11.5px] text-ink/60 font-medium">
                        <span>{avgProgress}% avg progress</span>
                        <span>{deliveredProjectsCount} delivered</span>
                      </div>
                    </div>
                  </Link>
                </motion.div>

                {/* KPI 3: Client Bookings */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Link
                    to="/bookings"
                    className="group block h-full bg-white rounded-2xl border border-ink/10 hover:border-gold/60 p-5 shadow-sm hover:shadow-md transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-ink/55">
                        Client Bookings
                      </span>
                      <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <CalendarCheck size={17} />
                      </div>
                    </div>
                    <div className="text-[30px] font-bold text-ink mt-3 tabular-nums tracking-tight">
                      {loading ? '—' : enquiries.length}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
                      {newEnquiries > 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[11px]">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                          {newEnquiries} new to review
                        </span>
                      ) : (
                        <span className="text-ink/60 font-medium">All enquiries reviewed</span>
                      )}
                      <ArrowUpRight
                        size={14}
                        className="text-ink/40 group-hover:text-ink transition-colors shrink-0"
                      />
                    </div>
                  </Link>
                </motion.div>

                {/* KPI 4: Messages & Calls */}
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.32, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Link
                    to="/messages"
                    className="group block h-full bg-white rounded-2xl border border-ink/10 hover:border-gold/60 p-5 shadow-sm hover:shadow-md transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-ink/55">
                        Messages & Calls
                      </span>
                      <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <MessageSquare size={17} />
                      </div>
                    </div>
                    <div className="flex items-baseline gap-2.5 mt-3">
                      <span className="text-[30px] font-bold text-ink tabular-nums tracking-tight">
                        {loading ? '—' : unreadMessages}
                      </span>
                      <span className="text-[12px] font-semibold text-ink/55">
                        unread ({threads.length} {threads.length === 1 ? 'thread' : 'threads'})
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[12px] text-ink/60 font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <PhoneIncoming size={12} className="text-gold-deep" />
                        <span>
                          {pendingCalls} pending {pendingCalls === 1 ? 'call' : 'calls'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users size={12} />
                        <span>{teamCount} team</span>
                      </span>
                    </div>
                  </Link>
                </motion.div>
              </div>

              {/* ── 3. MAIN 12-COLUMN STUDIO WORKSPACE ── */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* LEFT PRIMARY COLUMN (8 cols) */}
                <div className="xl:col-span-8 space-y-5 min-w-0">
                  {/* Live Monthly Cash Flow Visualizer */}
                  <motion.section
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-white rounded-2xl border border-ink/10 p-5 sm:p-6 shadow-sm space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-[18px] font-bold text-ink">
                            Studio Cash Flow
                          </h2>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#F0F2F5] text-ink/65 text-[11px] font-bold uppercase tracking-wider">
                            {report?.period_label || 'This Month'}
                          </span>
                        </div>
                        <p className="text-[12.5px] text-ink/55 mt-0.5">
                          Live paid invoices vs recorded studio expenses from PostgreSQL
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap">
                        <div className="flex items-center gap-3 text-[12px] font-semibold">
                          <span className="inline-flex items-center gap-1.5 text-ink/75">
                            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                            Inflow:{' '}
                            <strong className="text-ink tabular-nums">
                              {formatMoney(report?.total_income_minor ?? 0, currency)}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-ink/75">
                            <span className="w-2.5 h-2.5 rounded-sm bg-gold" />
                            Outflow:{' '}
                            <strong className="text-ink tabular-nums">
                              {formatMoney(report?.total_expenses_minor ?? 0, currency)}
                            </strong>
                          </span>
                        </div>
                        <Link
                          to="/reports"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[12px] font-semibold transition-colors"
                        >
                          <span>Full Report</span>
                          <ArrowUpRight size={13} />
                        </Link>
                      </div>
                    </div>

                    {cashFlowBuckets.length > 0 && hasCashFlowActivity ? (
                      <div className="pt-2">
                        <div className="h-44 flex items-end gap-2 sm:gap-3 px-2 pb-2 border-b border-ink/10">
                          {cashFlowBuckets.map((bucket, idx) => (
                            <div
                              key={bucket.label}
                              className="flex-1 flex flex-col items-center justify-end h-full group min-w-0"
                            >
                              <div className="w-full flex-1 flex items-end justify-center gap-1 sm:gap-1.5">
                                <motion.div
                                  initial={{ height: 0 }}
                                  animate={{ height: `${bucket.inPct}%` }}
                                  transition={{
                                    duration: 0.55,
                                    delay: idx * 0.04,
                                    ease: [0.16, 1, 0.3, 1],
                                  }}
                                  title={`${bucket.label} Inflow: ${formatMoney(bucket.inflow_minor, currency)}`}
                                  className="w-full max-w-[22px] rounded-t-md bg-emerald-600 group-hover:bg-emerald-500 transition-colors"
                                />
                                <motion.div
                                  initial={{ height: 0 }}
                                  animate={{ height: `${bucket.outPct}%` }}
                                  transition={{
                                    duration: 0.55,
                                    delay: idx * 0.04 + 0.05,
                                    ease: [0.16, 1, 0.3, 1],
                                  }}
                                  title={`${bucket.label} Outflow: ${formatMoney(bucket.outflow_minor, currency)}`}
                                  className="w-full max-w-[22px] rounded-t-md bg-gold/80 group-hover:bg-gold transition-colors"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 sm:gap-3 px-2 pt-2">
                          {cashFlowBuckets.map((bucket) => (
                            <div
                              key={`${bucket.label}-lbl`}
                              className="flex-1 text-center text-[11px] font-semibold text-ink/55 truncate"
                            >
                              {bucket.label}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[#F0F2F5] border border-ink/5 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <div className="w-11 h-11 rounded-xl bg-white border border-ink/10 flex items-center justify-center text-gold-deep shrink-0">
                            <BarChart3 size={20} />
                          </div>
                          <div>
                            <div className="text-[14px] font-bold text-ink">
                              No cash flow recorded for this period yet
                            </div>
                            <p className="text-[12.5px] text-ink/60 mt-0.5">
                              Create a client invoice or log a studio expense in Reports to see live
                              cash flow bars here.
                            </p>
                          </div>
                        </div>
                        <Link
                          to="/reports"
                          className="px-4 py-2 rounded-xl bg-forest text-white text-[12.5px] font-semibold hover:bg-forest-dark transition-colors shrink-0"
                        >
                          Open Reports
                        </Link>
                      </div>
                    )}
                  </motion.section>

                  {/* Active Projects Pipeline */}
                  <motion.section
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.36, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-white rounded-2xl border border-ink/10 p-5 sm:p-6 shadow-sm space-y-4"
                  >
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-ink/10">
                      <div>
                        <h2 className="text-[18px] font-bold text-ink">Live Projects Pipeline</h2>
                        <p className="text-[12.5px] text-ink/55 mt-0.5">
                          Track deliverables, proofing galleries, and client milestones
                        </p>
                      </div>
                      <Link
                        to="/projects"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[12px] font-semibold transition-colors shrink-0"
                      >
                        <span>View all</span>
                        <ArrowUpRight size={13} />
                      </Link>
                    </div>

                    {projects.length === 0 ? (
                      <div className="py-10 text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-[#F0F2F5] text-ink/40 flex items-center justify-center mx-auto">
                          <Camera size={22} />
                        </div>
                        <div className="text-[15px] font-bold text-ink">No projects yet</div>
                        <p className="text-[13px] text-ink/60 max-w-sm mx-auto">
                          Convert an incoming client booking or create a new studio project to
                          manage galleries, invoices, and messaging.
                        </p>
                        <Link
                          to="/projects"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-forest text-white text-[12.5px] font-semibold hover:bg-forest-dark transition-colors"
                        >
                          <Plus size={14} className="text-gold" />
                          <span>Create First Project</span>
                        </Link>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {projects.slice(0, 5).map((p) => (
                          <Link
                            key={p.id}
                            to={`/projects/${p.id}`}
                            className="group block p-4 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB]/80 border border-transparent hover:border-gold/45 transition-all"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-forest ring-1 ring-gold/40 text-gold font-bold text-[13px] flex items-center justify-center shrink-0 mt-0.5">
                                  {getInitials(p.title)}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[15px] font-bold text-ink group-hover:text-forest truncate">
                                      {p.title}
                                    </span>
                                    <span
                                      className={`text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${stageBadgeClasses(
                                        p.stage,
                                      )}`}
                                    >
                                      {p.stage.replace(/_/g, ' ')}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2 text-[12px] text-ink/60 mt-1 flex-wrap">
                                    <span className="font-semibold text-ink/75">
                                      {p.customer_name || 'Unassigned Client'}
                                    </span>
                                    <span>•</span>
                                    <span>{p.event_type}</span>
                                    {p.location && (
                                      <>
                                        <span>•</span>
                                        <span className="inline-flex items-center gap-1">
                                          <MapPin size={11} className="text-gold-deep" />
                                          {p.location}
                                        </span>
                                      </>
                                    )}
                                    {(p.event_date || p.deadline) && (
                                      <>
                                        <span>•</span>
                                        <span className="inline-flex items-center gap-1">
                                          <Clock size={11} />
                                          {formatShortDate(p.event_date || p.deadline)}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0 sm:pl-2">
                                {p.summary && (
                                  <div className="text-right">
                                    <div className="text-[12px] font-bold text-ink tabular-nums">
                                      {p.summary.photos} media
                                    </div>
                                    {p.summary.outstanding_minor > 0 ? (
                                      <div className="text-[11px] font-semibold text-amber-800 tabular-nums">
                                        {formatMoney(p.summary.outstanding_minor, p.currency)} due
                                      </div>
                                    ) : p.summary.paid_minor > 0 ? (
                                      <div className="text-[11px] font-semibold text-emerald-700">
                                        Paid in full
                                      </div>
                                    ) : null}
                                  </div>
                                )}
                                <ArrowRight
                                  size={16}
                                  className="text-ink/40 group-hover:text-ink group-hover:translate-x-0.5 transition-all"
                                />
                              </div>
                            </div>

                            {/* Progress Bar */}
                            <div className="mt-3 flex items-center gap-3">
                              <div className="flex-1 h-1.5 rounded-full bg-white overflow-hidden">
                                <div
                                  style={{ width: `${Math.min(100, Math.max(4, p.progress || 0))}%` }}
                                  className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-gold transition-all duration-500"
                                />
                              </div>
                              <span className="text-[11.5px] font-bold text-ink/70 tabular-nums w-9 text-right">
                                {p.progress || 0}%
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </motion.section>

                  {/* Latest Client Bookings */}
                  <motion.section
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.38, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-white rounded-2xl border border-ink/10 p-5 sm:p-6 shadow-sm space-y-4"
                  >
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-ink/10">
                      <div>
                        <h2 className="text-[18px] font-bold text-ink">Latest Client Bookings</h2>
                        <p className="text-[12.5px] text-ink/55 mt-0.5">
                          Incoming inquiries submitted from your Cabmora profile & booking page
                        </p>
                      </div>
                      <Link
                        to="/bookings"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink text-[12px] font-semibold transition-colors shrink-0"
                      >
                        <span>View all</span>
                        <ArrowUpRight size={13} />
                      </Link>
                    </div>

                    {enquiries.length === 0 ? (
                      <div className="py-8 text-center space-y-1.5">
                        <p className="text-[14px] font-semibold text-ink/75">
                          No client bookings yet
                        </p>
                        <p className="text-[12.5px] text-ink/55 max-w-md mx-auto">
                          Inquiries submitted on your landing page appear here automatically in real
                          time.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-ink/10">
                        {enquiries.slice(0, 5).map((e) => (
                          <Link
                            key={e.id}
                            to={`/bookings/${e.id}`}
                            className="group py-3.5 flex items-center justify-between gap-3 hover:bg-[#F0F2F5] px-3 -mx-3 rounded-xl transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-full bg-forest ring-1 ring-gold/40 text-gold font-bold text-[12.5px] flex items-center justify-center shrink-0">
                                {getInitials(e.full_name)}
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-[14.5px] text-ink truncate">
                                  {e.full_name}
                                </div>
                                <div className="text-[12px] text-ink/55 truncate">
                                  {e.event_type} • {e.email}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shrink-0 ${enquiryBadgeClasses(
                                e.status,
                              )}`}
                            >
                              {e.status.replace(/_/g, ' ')}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </motion.section>
                </div>

                {/* RIGHT STICKY STUDIO RAIL (4 cols) */}
                <aside className="xl:col-span-4 space-y-5 xl:sticky xl:top-4">
                  {/* Card 1: Next Shoot & Live Weather Spotlight */}
                  <motion.section
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center gap-2">
                        <CloudSun size={17} className="text-gold-deep" />
                        <h2 className="text-[16.5px] font-bold text-ink">Next Shoot Spotlight</h2>
                      </div>
                      {weather && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-bold">
                          {weather.days_until_shoot <= 0
                            ? 'Today'
                            : `In ${weather.days_until_shoot}d`}
                        </span>
                      )}
                    </div>

                    {weather ? (
                      <div className="space-y-3.5">
                        <Link
                          to={`/projects/${weather.project_id}`}
                          className="block p-4 rounded-xl bg-gradient-to-br from-forest via-forest to-forest-dark text-canvas border border-gold/30 hover:border-gold transition-colors shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10.5px] uppercase tracking-wider text-gold font-bold">
                                {weather.shoot_date || 'Upcoming Shoot'}
                              </div>
                              <div className="text-[16px] font-bold text-white truncate mt-0.5">
                                {weather.project_title}
                              </div>
                              <div className="text-[12px] text-canvas/75 flex items-center gap-1 mt-1 truncate">
                                <MapPin size={12} className="text-gold shrink-0" />
                                <span className="truncate">{weather.location}</span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-[26px] font-bold text-white leading-none tabular-nums">
                                {Math.round(weather.temp_c)}°C
                              </div>
                              <div className="text-[11px] text-gold font-semibold mt-1">
                                {weather.condition}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3.5 pt-3 border-t border-canvas/15 grid grid-cols-2 gap-2 text-[11.5px] text-canvas/80">
                            <div className="inline-flex items-center gap-1.5">
                              <Sun size={13} className="text-gold shrink-0" />
                              <span className="truncate">Golden: {weather.golden_hour}</span>
                            </div>
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <Wind size={13} className="text-gold shrink-0" />
                              <span>{weather.wind_kmh} km/h</span>
                            </div>
                          </div>
                        </Link>
                      </div>
                    ) : nextUpcomingProject ? (
                      <Link
                        to={`/projects/${nextUpcomingProject.id}`}
                        className="block p-4 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] border border-ink/5 transition-colors space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-gold-deep">
                            {nextUpcomingProject.event_type}
                          </span>
                          <span className="text-[11.5px] font-semibold text-ink/60">
                            {formatShortDate(
                              nextUpcomingProject.event_date || nextUpcomingProject.deadline,
                            )}
                          </span>
                        </div>
                        <div className="text-[15.5px] font-bold text-ink">
                          {nextUpcomingProject.title}
                        </div>
                        <div className="text-[12.5px] text-ink/65 flex items-center gap-1.5">
                          <MapPin size={13} className="text-gold-deep shrink-0" />
                          <span className="truncate">
                            {nextUpcomingProject.location || 'Venue location pending'}
                          </span>
                        </div>
                      </Link>
                    ) : (
                      <div className="p-4 rounded-xl bg-[#F0F2F5] text-[13px] text-ink/60 leading-relaxed">
                        Add an upcoming shoot date and venue location to any project to see live
                        weather, golden hour, and countdowns here.
                      </div>
                    )}
                  </motion.section>

                  {/* Card 2: Recent Client Conversations */}
                  <motion.section
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.36, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center gap-2">
                        <MessageSquare size={16} className="text-gold-deep" />
                        <h2 className="text-[16.5px] font-bold text-ink">Recent Messages</h2>
                      </div>
                      <Link
                        to="/messages"
                        className="text-[12px] font-semibold text-[#1877F2] hover:underline"
                      >
                        Open inbox
                      </Link>
                    </div>

                    {unreadThreads.length === 0 ? (
                      <p className="text-[13px] text-ink/55 py-3">
                        No unread messages right now. Unread client messages from your projects
                        appear here in real time.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {unreadThreads.slice(0, 4).map((t) => (
                          <Link
                            key={t.project_id}
                            to="/messages"
                            className="flex items-start gap-3 p-2.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] transition-colors"
                          >
                            <div className="w-9 h-9 rounded-full bg-forest ring-1 ring-gold/40 text-gold font-bold text-[11.5px] flex items-center justify-center shrink-0">
                              {getInitials(t.client_name)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13.5px] font-bold text-ink truncate">
                                  {t.client_name}
                                </span>
                                {t.unread_count > 0 && (
                                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-danger text-white text-[10.5px] font-bold flex items-center justify-center shrink-0">
                                    {t.unread_count}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-semibold text-gold-deep truncate">
                                {t.project_title}
                              </div>
                              <p className="text-[12px] text-ink/65 truncate mt-0.5">
                                {t.last_message_preview || 'Open conversation'}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </motion.section>

                  {/* Card 3: Studio Plan, Storage & Team Capacity */}
                  <motion.section
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.38, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2">
                        <HardDrive size={16} className="text-gold-deep" />
                        <h2 className="text-[16.5px] font-bold text-ink">Studio Capacity</h2>
                      </div>
                      <Link
                        to="/subscription"
                        className="text-[12px] font-semibold text-[#1877F2] hover:underline"
                      >
                        Manage plan
                      </Link>
                    </div>

                    {subscription ? (
                      <div className="space-y-3.5">
                        <div className="p-3.5 rounded-xl bg-[#F0F2F5] flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                              Active Subscription
                            </div>
                            <div className="text-[15px] font-bold text-ink mt-0.5">
                              Cabmora Flow {subscription.effective_plan_name || subscription.plan_name}
                            </div>
                            {subscription.status === 'trialing' &&
                              subscription.trial_days_remaining != null && (
                                <div className="text-[11.5px] font-semibold text-gold-deep mt-0.5">
                                  {subscription.trial_days_remaining} days left in free trial
                                </div>
                              )}
                          </div>
                          <SubscriptionPlanBadgeIcon
                            planCode={subscription.effective_plan_code || subscription.plan_code}
                            planName={subscription.effective_plan_name || subscription.plan_name}
                            status={subscription.status}
                            variant="icon"
                            size="lg"
                          />
                        </div>

                        {/* Storage Vault Meter */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[12.5px]">
                            <span className="font-semibold text-ink/75">Cloud Storage Vault</span>
                            <span className="font-bold text-ink tabular-nums">
                              {subscription.usage.storage_gb_used.toFixed(2)} /{' '}
                              {subscription.usage.storage_limit_gb} GB
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#F0F2F5] overflow-hidden">
                            <div
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.max(2, subscription.usage.storage_percent),
                                )}%`,
                              }}
                              className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-gold"
                            />
                          </div>
                        </div>

                        {/* Team Seats & Delivered Count */}
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <Link
                            to="/team"
                            className="p-3 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] transition-colors"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                              Team Seats
                            </div>
                            <div className="text-[18px] font-bold text-ink mt-0.5 tabular-nums">
                              {teamCount} / {subscription.usage.total_staff_seats}
                            </div>
                          </Link>
                          <Link
                            to="/projects"
                            className="p-3 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] transition-colors"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                              Delivered
                            </div>
                            <div className="text-[18px] font-bold text-ink mt-0.5 tabular-nums inline-flex items-center gap-1.5">
                              <span>{deliveredProjectsCount}</span>
                              <CheckCircle2 size={14} className="text-emerald-600" />
                            </div>
                          </Link>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <Link
                          to="/team"
                          className="p-3 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] transition-colors"
                        >
                          <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                            Team Members
                          </div>
                          <div className="text-[18px] font-bold text-ink mt-0.5 tabular-nums">
                            {teamCount}
                          </div>
                        </Link>
                        <Link
                          to="/projects"
                          className="p-3 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] transition-colors"
                        >
                          <div className="text-[11px] font-bold uppercase tracking-wider text-ink/55">
                            Delivered
                          </div>
                          <div className="text-[18px] font-bold text-ink mt-0.5 tabular-nums">
                            {deliveredProjectsCount}
                          </div>
                        </Link>
                      </div>
                    )}
                  </motion.section>
                </aside>
              </div>
            </div>
          </main>

          {briefing && (
            <CreatorWelcomeModal
              briefing={briefing}
              open={briefOpen}
              onClose={() => setBriefOpen(false)}
              onMessageRead={(projectId, messageId) => {
                setBriefing((prev) =>
                  prev
                    ? {
                        ...prev,
                        pending_messages: (prev.pending_messages ?? []).filter(
                          (m) => m.id !== messageId && m.project_id !== projectId,
                        ),
                      }
                    : prev,
                );
                void loadLive();
              }}
            />
          )}
        </>
      )}
    </PortalShell>
  );
}

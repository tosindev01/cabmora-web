import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  DollarSign,
  FolderCheck,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ApiError,
  reportsApi,
  type CreatorReportDto,
  type ReportPeriod,
} from '@cabmora/api-client';
import { Modal } from '@cabmora/ui';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';

const PERIOD_TABS: { id: ReportPeriod; label: string }[] = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

const EXPENSE_CATEGORIES = [
  'Equipment & Gear',
  'Travel & Fuel',
  'Studio & Venue Hire',
  'Assistant / Second Shooter',
  'Software & Cloud Storage',
  'Marketing & Ads',
  'Props & Styling',
  'General',
];

function formatMoney(minor: number, currency = 'GBP'): string {
  const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '£';
  const amount = Math.abs(minor) / 100;
  const formatted = amount.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return minor < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

function stageLabel(stage: string): string {
  switch (stage) {
    case 'booked':
      return 'Booked';
    case 'shooting':
      return 'Shooting';
    case 'editing':
      return 'Editing';
    case 'review':
      return 'Client Review';
    case 'delivered':
      return 'Delivered';
    case 'closed':
      return 'Completed';
    default:
      return stage;
  }
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [report, setReport] = useState<CreatorReportDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add Expense Modal State
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expCategory, setExpCategory] = useState('Travel & Fuel');
  const [expDescription, setExpDescription] = useState('');
  const [expAmountMajor, setExpAmountMajor] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expProjectId, setExpProjectId] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadReport = useCallback(async (targetPeriod: ReportPeriod, silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await reportsApi.getCreatorReport(targetPeriod);
      setReport(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load business reports right now.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(period);
  }, [period, loadReport]);

  const handleCreateExpense = async (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number.parseFloat(expAmountMajor);
    if (!expDescription.trim() || Number.isNaN(numeric) || numeric <= 0) {
      setError('Enter a valid expense description and positive amount.');
      return;
    }
    setSavingExpense(true);
    setError(null);
    try {
      await reportsApi.createCreatorExpense({
        category: expCategory,
        description: expDescription.trim(),
        amount_minor: Math.round(numeric * 100),
        currency: report?.currency || 'GBP',
        project_id: expProjectId || null,
        expense_date: expDate ? `${expDate}T12:00:00Z` : null,
      });
      setExpenseModalOpen(false);
      setExpDescription('');
      setExpAmountMajor('');
      setExpProjectId('');
      showToast('Expense recorded and financial summary updated.');
      await loadReport(period, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record expense.');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    try {
      await reportsApi.deleteCreatorExpense(expenseId);
      showToast('Expense removed.');
      await loadReport(period, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove expense.');
    }
  };

  const currency = report?.currency || 'GBP';

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Reports"
            subtitle="Weekly, monthly, and yearly business performance, financial summary, and daily activities."
            icon={BarChart3}
            onToggleSidebar={toggleSidebar}
          >
            <button
              type="button"
              onClick={() => void loadReport(period, true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 bg-white text-[12px] font-medium text-ink/80 hover:border-gold hover:text-ink transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setExpenseModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-ink text-canvas text-[12px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
            >
              <Plus size={14} />
              <span>Log Expense</span>
            </button>
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="p-4 sm:p-6 lg:p-8 max-w-[1340px] w-full mx-auto space-y-6">
            {toast && (
              <div className="px-4 py-3 rounded-xl bg-forest text-canvas border border-gold/40 text-[13px] font-medium flex items-center gap-2 shadow-sm">
                <CheckCircle2 size={15} className="text-gold shrink-0" />
                <span>{toast}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-[13px]"
              >
                {error}
              </div>
            )}

            {/* Period Selector Bar */}
            <section className="bg-white border border-ink/10 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-[0.16em] text-ink/50 font-semibold">
                  Reporting Window
                </div>
                <h2 className="font-serif text-[22px] text-ink mt-0.5">
                  {report ? `${report.period_label} Performance` : 'Studio Performance Report'}
                </h2>
                {report && (
                  <p className="text-[12.5px] text-ink/55 mt-0.5">
                    {report.start_date} to {report.end_date} • Live PostgreSQL analytics
                  </p>
                )}
              </div>

              <div className="inline-flex p-1 rounded-xl bg-canvas border border-ink/10 self-start sm:self-auto">
                {PERIOD_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPeriod(tab.id)}
                    className={`px-4 py-2 rounded-lg text-[13px] font-semibold transition-all cursor-pointer ${
                      period === tab.id
                        ? 'bg-ink text-canvas shadow-xs'
                        : 'text-ink/65 hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </section>

            {loading || !report ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 rounded-2xl bg-white border border-ink/10 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <>
                {/* 1. BUSINESS & PROJECT ACTIVITIES */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] uppercase tracking-[0.16em] font-semibold text-ink/65 flex items-center gap-2">
                      <Briefcase size={15} className="text-gold-deep" />
                      <span>Business &amp; Project Activities</span>
                    </h3>
                    <span className="text-[12px] text-ink/55">
                      Overall Project Progress:{' '}
                      <strong className="text-ink">{report.overall_progress_percent}%</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
                    <div className="bg-white border border-ink/10 rounded-2xl p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11px] uppercase tracking-[0.12em] font-medium">
                          Clients Booked
                        </span>
                        <Users size={15} className="text-gold-deep" />
                      </div>
                      <div className="font-serif text-[28px] text-ink tabular-nums leading-none">
                        {report.clients_booked}
                      </div>
                      <div className="text-[11px] text-ink/50">Active &amp; new clients</div>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11px] uppercase tracking-[0.12em] font-medium">
                          Projects Worked
                        </span>
                        <Briefcase size={15} className="text-gold-deep" />
                      </div>
                      <div className="font-serif text-[28px] text-ink tabular-nums leading-none">
                        {report.projects_worked_on}
                      </div>
                      <div className="text-[11px] text-ink/50">In selected period</div>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11px] uppercase tracking-[0.12em] font-medium">
                          Completed
                        </span>
                        <FolderCheck size={15} className="text-emerald-600" />
                      </div>
                      <div className="font-serif text-[28px] text-emerald-700 tabular-nums leading-none">
                        {report.completed_projects}
                      </div>
                      <div className="text-[11px] text-ink/50">Delivered or closed</div>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11px] uppercase tracking-[0.12em] font-medium">
                          Upcoming
                        </span>
                        <Calendar size={15} className="text-blue-600" />
                      </div>
                      <div className="font-serif text-[28px] text-ink tabular-nums leading-none">
                        {report.upcoming_projects}
                      </div>
                      <div className="text-[11px] text-ink/50">Scheduled ahead</div>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11px] uppercase tracking-[0.12em] font-medium">
                          Due for Work
                        </span>
                        <CalendarClock size={15} className="text-amber-600" />
                      </div>
                      <div className="font-serif text-[28px] text-amber-700 tabular-nums leading-none">
                        {report.projects_due}
                      </div>
                      <div className="text-[11px] text-ink/50">In progress / due soon</div>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11px] uppercase tracking-[0.12em] font-medium">
                          Overall Progress
                        </span>
                        <Activity size={15} className="text-gold-deep" />
                      </div>
                      <div className="font-serif text-[28px] text-ink tabular-nums leading-none">
                        {report.overall_progress_percent}%
                      </div>
                      <div className="w-full h-2 rounded-full bg-ink/10 overflow-hidden">
                        <div
                          className="h-full bg-gold transition-all duration-500 rounded-full"
                          style={{ width: `${Math.min(100, report.overall_progress_percent)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* 2. FINANCIAL SUMMARY */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] uppercase tracking-[0.16em] font-semibold text-ink/65 flex items-center gap-2">
                      <DollarSign size={15} className="text-gold-deep" />
                      <span>Financial Summary ({report.period_label})</span>
                    </h3>
                    <Link
                      to="/billing"
                      className="text-[12px] font-semibold text-gold-deep hover:underline inline-flex items-center gap-1"
                    >
                      <span>Manage Invoices</span>
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11.5px] uppercase tracking-[0.12em] font-medium">
                          Total Income
                        </span>
                        <TrendingUp size={16} className="text-emerald-600" />
                      </div>
                      <div className="font-serif text-[30px] text-emerald-700 tabular-nums">
                        {formatMoney(report.total_income_minor, currency)}
                      </div>
                      <p className="text-[12px] text-ink/55">
                        Settled payments &amp; paid invoices
                      </p>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11.5px] uppercase tracking-[0.12em] font-medium">
                          Total Expenses
                        </span>
                        <TrendingDown size={16} className="text-rose-600" />
                      </div>
                      <div className="font-serif text-[30px] text-rose-700 tabular-nums">
                        {formatMoney(report.total_expenses_minor, currency)}
                      </div>
                      <p className="text-[12px] text-ink/55">
                        {report.expenses.length} recorded studio{' '}
                        {report.expenses.length === 1 ? 'expense' : 'expenses'}
                      </p>
                    </div>

                    <div className="bg-forest text-canvas border border-gold/30 rounded-2xl p-5 space-y-1.5">
                      <div className="flex items-center justify-between text-canvas/70">
                        <span className="text-[11.5px] uppercase tracking-[0.12em] font-medium">
                          Net Financial Summary
                        </span>
                        <Receipt size={16} className="text-gold" />
                      </div>
                      <div className="font-serif text-[30px] text-gold tabular-nums">
                        {formatMoney(report.net_profit_minor, currency)}
                      </div>
                      <p className="text-[12px] text-canvas/70">
                        Income minus recorded expenses
                      </p>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11.5px] uppercase tracking-[0.12em] font-medium">
                          Outstanding Balance
                        </span>
                        <AlertTriangle size={16} className="text-amber-600" />
                      </div>
                      <div className="font-serif text-[30px] text-ink tabular-nums">
                        {formatMoney(report.outstanding_minor, currency)}
                      </div>
                      <p className="text-[12px] text-ink/55">Unpaid client invoice balances</p>
                    </div>
                  </div>
                </section>

                {/* 3. PROJECTS BREAKDOWN + EXPENSES LEDGER */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Project Progress Breakdown */}
                  <section className="lg:col-span-7 bg-white border border-ink/10 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-[19px] text-ink">
                          Project Pipeline &amp; Progress
                        </h3>
                        <p className="text-[12px] text-ink/55">
                          Projects active or created within this {period} window
                        </p>
                      </div>
                      <Link
                        to="/projects"
                        className="text-[12px] font-semibold text-gold-deep hover:underline"
                      >
                        View all projects
                      </Link>
                    </div>

                    {report.projects.length === 0 ? (
                      <div className="py-10 text-center text-[13px] text-ink/50 bg-canvas rounded-xl border border-ink/10">
                        No projects recorded in this {period} period yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {report.projects.map((p) => (
                          <Link
                            key={p.id}
                            to={`/projects/${p.id}`}
                            className="block p-3.5 rounded-xl bg-canvas border border-ink/10 hover:border-gold transition-colors space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[14px] font-semibold text-ink truncate">
                                  {p.title}
                                </div>
                                <div className="text-[12px] text-ink/55">
                                  {p.client_name} • {p.event_type}
                                  {p.event_date ? ` • Shoot: ${p.event_date}` : ''}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {p.is_due && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 text-[10.5px] font-semibold">
                                    Due for work
                                  </span>
                                )}
                                <span className="px-2.5 py-0.5 rounded-full bg-ink/8 text-ink text-[11px] font-semibold">
                                  {stageLabel(p.stage)}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex-1 h-1.5 rounded-full bg-ink/10 overflow-hidden">
                                <div
                                  className="h-full bg-gold rounded-full"
                                  style={{ width: `${p.progress_percent}%` }}
                                />
                              </div>
                              <span className="text-[11.5px] font-semibold text-ink/70 tabular-nums w-9 text-right">
                                {p.progress_percent}%
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Recorded Expenses Ledger */}
                  <section className="lg:col-span-5 bg-white border border-ink/10 rounded-2xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-[19px] text-ink">Recorded Expenses</h3>
                        <p className="text-[12px] text-ink/55">
                          Gear, travel, studio hire, and operating costs
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpenseModalOpen(true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-canvas border border-ink/15 hover:border-gold text-[12px] font-semibold text-ink cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>Add</span>
                      </button>
                    </div>

                    {report.expenses.length === 0 ? (
                      <div className="py-10 text-center text-[13px] text-ink/50 bg-canvas rounded-xl border border-ink/10 space-y-2">
                        <p>No expenses logged in this {period} window.</p>
                        <button
                          type="button"
                          onClick={() => setExpenseModalOpen(true)}
                          className="text-[12px] font-semibold text-gold-deep hover:underline cursor-pointer"
                        >
                          + Log your first studio expense
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                        {report.expenses.map((exp) => (
                          <div
                            key={exp.id}
                            className="p-3 rounded-xl bg-canvas border border-ink/10 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold text-ink truncate">
                                {exp.description}
                              </div>
                              <div className="text-[11.5px] text-ink/55">
                                {exp.category} • {exp.expense_date}
                              </div>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <span className="text-[13.5px] font-semibold text-rose-700 tabular-nums">
                                -{formatMoney(exp.amount_minor, exp.currency)}
                              </span>
                              <button
                                type="button"
                                aria-label={`Delete expense ${exp.description}`}
                                onClick={() => void handleDeleteExpense(exp.id)}
                                className="p-1.5 rounded-lg text-ink/40 hover:text-red-600 hover:bg-red-500/10 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>

                {/* 4. DAILY ACTIVITIES LOG */}
                <section className="bg-white border border-ink/10 rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-[20px] text-ink flex items-center gap-2">
                        <Clock size={18} className="text-gold-deep" />
                        <span>Daily Activities Overview</span>
                      </h3>
                      <p className="text-[12.5px] text-ink/55">
                        Day-by-day summary of completed and ongoing studio work
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5 text-[12px]">
                      <span className="px-3 py-1 rounded-full bg-emerald-500/12 text-emerald-700 font-semibold">
                        {report.completed_activities_count} Completed
                      </span>
                      <span className="px-3 py-1 rounded-full bg-gold/20 text-ink font-semibold">
                        {report.ongoing_activities_count} Ongoing
                      </span>
                    </div>
                  </div>

                  {report.daily_activities.length === 0 ? (
                    <div className="py-10 text-center text-[13px] text-ink/50 bg-canvas rounded-xl border border-ink/10">
                      No daily activity events recorded in this {period} window yet.
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {report.daily_activities.map((group) => (
                        <div key={group.date} className="space-y-2.5">
                          <div className="flex items-center justify-between border-b border-ink/10 pb-1.5">
                            <span className="text-[12.5px] font-bold text-ink uppercase tracking-wider">
                              {group.date}
                            </span>
                            <span className="text-[11.5px] text-ink/55">
                              {group.completed_count} completed • {group.ongoing_count} ongoing
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {group.items.map((item) => (
                              <div
                                key={item.id}
                                className="p-3 rounded-xl bg-canvas border border-ink/10 flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-ink/8 text-ink/75">
                                      {item.kind}
                                    </span>
                                    <span className="text-[13px] font-semibold text-ink truncate">
                                      {item.title}
                                    </span>
                                  </div>
                                  <p className="text-[12px] text-ink/60">{item.detail}</p>
                                </div>
                                <div className="text-right shrink-0 space-y-1">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                      item.status === 'completed'
                                        ? 'bg-emerald-500/15 text-emerald-700'
                                        : 'bg-amber-500/15 text-amber-700'
                                    }`}
                                  >
                                    {item.status === 'completed' ? 'Completed' : 'Ongoing'}
                                  </span>
                                  {typeof item.amount_minor === 'number' && item.amount_minor > 0 && (
                                    <div className="text-[12px] font-semibold text-ink tabular-nums">
                                      {formatMoney(item.amount_minor, currency)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </main>

          {/* Log Studio Expense Modal */}
          <Modal
            open={expenseModalOpen}
            onOpenChange={setExpenseModalOpen}
            size="md"
            title="Log Studio Expense"
          >
            <form onSubmit={(e) => void handleCreateExpense(e)} className="space-y-4">
              <div>
                <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                  Category
                </label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                  Description
                </label>
                <input
                  type="text"
                  required
                  value={expDescription}
                  onChange={(e) => setExpDescription(e.target.value)}
                  placeholder="e.g. Fuel & parking for Birmingham Wedding shoot"
                  className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                    Amount ({currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expAmountMajor}
                    onChange={(e) => setExpAmountMajor(e.target.value)}
                    placeholder="45.00"
                    className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                    Expense Date
                  </label>
                  <input
                    type="date"
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                  />
                </div>
              </div>

              {report && report.projects.length > 0 && (
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                    Link to Project (Optional)
                  </label>
                  <select
                    value={expProjectId}
                    onChange={(e) => setExpProjectId(e.target.value)}
                    className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                  >
                    <option value="">General studio expense</option>
                    {report.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.client_name})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-ink/10">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-ink/15 text-[13px] font-medium text-ink/75 hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="px-5 py-2 rounded-xl bg-ink text-canvas hover:bg-gold hover:text-ink text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingExpense ? 'Saving…' : 'Save Expense'}
                </button>
              </div>
            </form>
          </Modal>
        </>
      )}
    </PortalShell>
  );
}

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Briefcase,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  DollarSign,
  Download,
  FileText,
  FolderCheck,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  ApiError,
  creatorBillingApi,
  creatorProjectsApi,
  reportsApi,
  type CreatorReportDto,
  type PaymentMethod,
  type Project,
  type ReportInvoiceRowDto,
  type ReportPeriod,
} from '@cabmora/api-client';
import { Modal } from '@cabmora/ui';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';

const PERIOD_TABS: { id: ReportPeriod; label: string }[] = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

type ReportViewTab = 'all' | 'cashflow' | 'invoices' | 'activities';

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
    case 'in_review':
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

function invoiceBadgeClass(inv: ReportInvoiceRowDto): string {
  if (inv.status === 'draft') return 'bg-ink/10 text-ink/70 border-ink/15';
  if (inv.status === 'void') return 'bg-ink/8 text-ink/50 border-ink/15';
  if (inv.settlement === 'paid') return 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30';
  if (inv.settlement === 'overdue') return 'bg-red-500/15 text-red-700 border-red-500/30';
  if (inv.settlement === 'partial') return 'bg-amber-500/15 text-amber-700 border-amber-500/30';
  return 'bg-sky-500/15 text-sky-700 border-sky-500/30';
}

function invoiceStatusLabel(inv: ReportInvoiceRowDto): string {
  if (inv.status === 'draft') return 'Draft';
  if (inv.status === 'void') return 'Void';
  if (inv.settlement === 'paid') return 'Paid';
  if (inv.settlement === 'overdue') return 'Overdue';
  if (inv.settlement === 'partial') return 'Partial';
  return 'Unpaid';
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [viewTab, setViewTab] = useState<ReportViewTab>('all');
  const [cashFlowFilter, setCashFlowFilter] = useState<'all' | 'in' | 'out'>('all');
  const [invoiceFilter, setInvoiceFilter] = useState<'all' | 'paid' | 'open' | 'draft'>('all');

  const [report, setReport] = useState<CreatorReportDto | null>(null);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add Expense Modal State (Cash Out)
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expCategory, setExpCategory] = useState('Travel & Fuel');
  const [expDescription, setExpDescription] = useState('');
  const [expAmountMajor, setExpAmountMajor] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expProjectId, setExpProjectId] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);

  // Create Invoice Modal State
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [invProjectId, setInvProjectId] = useState('');
  const [invDescription, setInvDescription] = useState('');
  const [invAmountMajor, setInvAmountMajor] = useState('');
  const [invDueDate, setInvDueDate] = useState(() =>
    new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
  );
  const [invNotes, setInvNotes] = useState('');
  const [invIssueNow, setInvIssueNow] = useState(true);
  const [savingInvoice, setSavingInvoice] = useState(false);

  // Record Payment (Cash In) Modal State
  const [paymentTarget, setPaymentTarget] = useState<ReportInvoiceRowDto | null>(null);
  const [payAmountMajor, setPayAmountMajor] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');
  const [payReference, setPayReference] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'csv' | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3800);
  };

  const loadReport = useCallback(async (targetPeriod: ReportPeriod, silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [data, projPage] = await Promise.all([
        reportsApi.getCreatorReport(targetPeriod),
        creatorProjectsApi.listProjects({ limit: 100, offset: 0 }).catch(() => ({ items: [] })),
      ]);
      setReport(data);
      setAllProjects(projPage.items);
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
      showToast('Cash outflow recorded and cash flow statement updated.');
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
      showToast('Expense removed from cash flow.');
      await loadReport(period, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not remove expense.');
    }
  };

  const handleCreateInvoice = async (e: FormEvent) => {
    e.preventDefault();
    const proj = allProjects.find((p) => p.id === invProjectId);
    const numeric = Number.parseFloat(invAmountMajor);
    if (!proj || !invDescription.trim() || Number.isNaN(numeric) || numeric <= 0) {
      setError('Select a project and enter a valid invoice description and amount.');
      return;
    }
    setSavingInvoice(true);
    setError(null);
    try {
      const created = await creatorBillingApi.createInvoice({
        project_id: proj.id,
        customer_id: proj.customer_id ?? undefined,
        due_at: `${invDueDate}T23:59:59Z`,
        currency: proj.currency || report?.currency || 'GBP',
        notes: invNotes.trim() || undefined,
        line_items: [
          {
            description: invDescription.trim(),
            quantity: 1,
            unit_amount_minor: Math.round(numeric * 100),
          },
        ],
      });
      if (invIssueNow) {
        await creatorBillingApi.issueInvoice(created.id);
      }
      setInvoiceModalOpen(false);
      setInvDescription('');
      setInvAmountMajor('');
      setInvNotes('');
      showToast(
        invIssueNow
          ? `Invoice ${created.number} created and issued to client!`
          : `Draft invoice ${created.number} saved.`,
      );
      await loadReport(period, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create invoice.');
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleIssueDraft = async (inv: ReportInvoiceRowDto) => {
    try {
      await creatorBillingApi.issueInvoice(inv.id);
      showToast(`Invoice ${inv.number} issued to client.`);
      await loadReport(period, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not issue invoice.');
    }
  };

  const handleVoidInvoice = async (inv: ReportInvoiceRowDto) => {
    try {
      await creatorBillingApi.voidInvoice(inv.id);
      showToast(`Invoice ${inv.number} marked void.`);
      await loadReport(period, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not void invoice.');
    }
  };

  const openRecordPayment = (inv: ReportInvoiceRowDto) => {
    setPaymentTarget(inv);
    setPayAmountMajor((inv.balance_due_minor / 100).toFixed(2));
    setPayMethod('bank_transfer');
    setPayReference('');
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    const numeric = Number.parseFloat(payAmountMajor);
    if (Number.isNaN(numeric) || numeric <= 0) {
      setError('Enter a valid payment amount.');
      return;
    }
    setSavingPayment(true);
    setError(null);
    try {
      await creatorBillingApi.recordPayment(paymentTarget.id, {
        amount_minor: Math.round(numeric * 100),
        method: payMethod,
        reference: payReference.trim() || undefined,
      });
      setPaymentTarget(null);
      showToast(
        `Recorded ${formatMoney(Math.round(numeric * 100), paymentTarget.currency)} cash inflow on ${paymentTarget.number}!`,
      );
      await loadReport(period, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record payment.');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleDownloadReport = async (format: 'pdf' | 'csv') => {
    if (!report) return;
    setExportingFormat(format);
    setError(null);
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `cabmora-studio-report-${period}-${stamp}.${format}`;
    try {
      const url = format === 'pdf' ? reportsApi.reportPdfUrl(period) : reportsApi.reportCsvUrl(period);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        throw new Error(`Could not generate ${format.toUpperCase()} report (${res.status}).`);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      showToast(
        format === 'pdf'
          ? `Downloaded ${report.period_label} report as PDF.`
          : `Exported ${report.period_label} report as CSV.`,
      );
    } catch (err) {
      if (format === 'csv') {
        handleExportCashFlowCsv();
      } else {
        setError(err instanceof Error ? err.message : 'Could not download PDF report.');
      }
    } finally {
      setExportingFormat(null);
    }
  };

  const handleExportCashFlowCsv = () => {
    if (!report) return;
    const header = ['Date', 'Direction', 'Category', 'Description', 'Reference', 'Amount', 'Running Balance'];
    const rows = (report.cash_flow_entries ?? []).map((entry) => [
      entry.date,
      entry.direction === 'in' ? 'Cash In' : 'Cash Out',
      entry.category,
      `"${(entry.title || '').replace(/"/g, '""')}"`,
      `"${(entry.reference || '').replace(/"/g, '""')}"`,
      ((entry.direction === 'in' ? entry.amount_minor : -entry.amount_minor) / 100).toFixed(2),
      (entry.running_balance_minor / 100).toFixed(2),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cabmora-cashflow-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Cash Flow statement exported as CSV.');
  };

  const currency = report?.currency || 'GBP';
  const cashFlowSeries = report?.cash_flow_series ?? [];
  const cashFlowEntries = report?.cash_flow_entries ?? [];
  const invoices = report?.invoices ?? [];

  const filteredCashFlow = useMemo(() => {
    if (cashFlowFilter === 'all') return cashFlowEntries;
    return cashFlowEntries.filter((e) => e.direction === cashFlowFilter);
  }, [cashFlowEntries, cashFlowFilter]);

  const filteredInvoices = useMemo(() => {
    if (invoiceFilter === 'all') return invoices;
    if (invoiceFilter === 'paid') return invoices.filter((i) => i.settlement === 'paid');
    if (invoiceFilter === 'draft') return invoices.filter((i) => i.status === 'draft');
    return invoices.filter(
      (i) => i.status === 'issued' && i.settlement !== 'paid',
    );
  }, [invoices, invoiceFilter]);

  const maxBucketMinor = useMemo(() => {
    let maxVal = 0;
    for (const b of cashFlowSeries) {
      if (b.inflow_minor > maxVal) maxVal = b.inflow_minor;
      if (b.outflow_minor > maxVal) maxVal = b.outflow_minor;
    }
    return maxVal || 100;
  }, [cashFlowSeries]);

  const showOverview = viewTab === 'all';
  const showCashFlow = viewTab === 'all' || viewTab === 'cashflow';
  const showInvoices = viewTab === 'all' || viewTab === 'invoices';
  const showActivities = viewTab === 'all' || viewTab === 'activities';

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Reports, Cash Flow & Invoices"
            subtitle="Track weekly, monthly, and yearly cash flow, manage client invoices, log expenses, and review studio activities."
            icon={BarChart3}
            onToggleSidebar={toggleSidebar}
          >
            <button
              type="button"
              onClick={() => {
                if (!invProjectId && allProjects[0]) setInvProjectId(allProjects[0].id);
                setInvoiceModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gold text-ink text-[12px] font-semibold hover:bg-gold-dark transition-colors cursor-pointer"
            >
              <FileText size={14} />
              <span>New Invoice</span>
            </button>
            <button
              type="button"
              onClick={() => setExpenseModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-ink text-canvas text-[12px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
            >
              <Plus size={14} />
              <span>Log Expense</span>
            </button>
            <button
              type="button"
              onClick={() => void loadReport(period, true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-ink/15 bg-white text-[12px] font-medium text-ink/80 hover:border-gold hover:text-ink transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span className="hidden md:inline">Refresh</span>
            </button>
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8">
            <div className="max-w-[1340px] w-full mx-auto space-y-6">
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

            {/* Period + View Selector Bar */}
            <section className="bg-white border border-ink/10 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.16em] text-ink/50 font-semibold">
                    Reporting Window
                  </div>
                  <h2 className="font-serif text-[22px] text-ink mt-0.5">
                    {report ? `${report.period_label} Cash Flow & Performance` : 'Studio Report'}
                  </h2>
                  {report && (
                    <p className="text-[12.5px] text-ink/55 mt-0.5">
                      {report.start_date} to {report.end_date} • Live PostgreSQL financial &amp;
                      project records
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
              </div>

              {/* Section Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-ink/10">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'Full Report' },
                      { id: 'cashflow', label: 'Cash Flow' },
                      { id: 'invoices', label: `Invoices (${invoices.length})` },
                      { id: 'activities', label: 'Daily Activities' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setViewTab(t.id)}
                      className={`px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                        viewTab === t.id
                          ? 'bg-gold text-ink'
                          : 'bg-canvas border border-ink/10 text-ink/65 hover:text-ink'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadReport('pdf')}
                    disabled={!report || exportingFormat !== null}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-forest text-canvas border border-gold/30 text-[12px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <FileText size={13} />
                    <span>{exportingFormat === 'pdf' ? 'Generating PDF…' : 'Download PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadReport('csv')}
                    disabled={!report || exportingFormat !== null}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-ink/15 bg-canvas text-[12px] font-semibold text-ink hover:border-gold transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <Download size={13} />
                    <span>{exportingFormat === 'csv' ? 'Exporting CSV…' : 'Export CSV'}</span>
                  </button>
                </div>
              </div>
            </section>

            {loading || !report ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 rounded-2xl bg-white border border-ink/10 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <>
                {/* 1. CASH FLOW & FINANCIAL SUMMARY KPI CARDS */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13px] uppercase tracking-[0.16em] font-semibold text-ink/65 flex items-center gap-2">
                      <Wallet size={15} className="text-gold-deep" />
                      <span>Cash Flow &amp; Financial Summary ({report.period_label})</span>
                    </h3>
                    <Link
                      to="/billing"
                      className="text-[12px] font-semibold text-gold-deep hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Full Billing</span>
                      <ArrowUpRight size={13} />
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11.5px] uppercase tracking-[0.12em] font-medium">
                          Cash In (Income)
                        </span>
                        <TrendingUp size={16} className="text-emerald-600" />
                      </div>
                      <div className="font-serif text-[30px] text-emerald-700 tabular-nums">
                        {formatMoney(report.total_income_minor, currency)}
                      </div>
                      <p className="text-[12px] text-ink/55">
                        Confirmed client invoice payments
                      </p>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11.5px] uppercase tracking-[0.12em] font-medium">
                          Cash Out (Expenses)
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
                          Net Cash Flow
                        </span>
                        <Receipt size={16} className="text-gold" />
                      </div>
                      <div className="font-serif text-[30px] text-gold tabular-nums">
                        {formatMoney(report.net_profit_minor, currency)}
                      </div>
                      <p className="text-[12px] text-canvas/70">
                        Cash In minus Cash Out for period
                      </p>
                    </div>

                    <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-1.5">
                      <div className="flex items-center justify-between text-ink/55">
                        <span className="text-[11.5px] uppercase tracking-[0.12em] font-medium">
                          Receivables (Unpaid)
                        </span>
                        <AlertTriangle size={16} className="text-amber-600" />
                      </div>
                      <div className="font-serif text-[30px] text-ink tabular-nums">
                        {formatMoney(report.outstanding_minor, currency)}
                      </div>
                      <p className="text-[12px] text-ink/55">
                        Pending cash inflow from issued invoices
                      </p>
                    </div>
                  </div>
                </section>

                {/* 2. CASH FLOW VISUAL CHART + CASH FLOW STATEMENT LEDGER */}
                {showCashFlow && (
                  <section className="space-y-5">
                    {/* Visual Cash Flow Bar Chart */}
                    <div className="bg-white border border-ink/10 rounded-2xl p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-serif text-[20px] text-ink">
                            Cash Flow Trend ({report.period_label})
                          </h3>
                          <p className="text-[12.5px] text-ink/55">
                            Side-by-side Cash In vs Cash Out across your selected period
                          </p>
                        </div>
                        <div className="flex items-center gap-4 text-[12px]">
                          <span className="inline-flex items-center gap-1.5 text-ink/75">
                            <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" />
                            Cash In
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-ink/75">
                            <span className="w-3 h-3 rounded-xs bg-rose-500 inline-block" />
                            Cash Out
                          </span>
                        </div>
                      </div>

                      <div className="overflow-x-auto pb-2">
                        <div className="min-w-[460px] grid gap-2 items-end h-44 pt-4" style={{ gridTemplateColumns: `repeat(${Math.max(1, cashFlowSeries.length)}, minmax(0, 1fr))` }}>
                          {cashFlowSeries.map((bucket) => {
                            const inPct = Math.round((bucket.inflow_minor / maxBucketMinor) * 100);
                            const outPct = Math.round((bucket.outflow_minor / maxBucketMinor) * 100);
                            return (
                              <div
                                key={bucket.label}
                                className="flex flex-col items-center gap-1.5 h-full justify-end"
                                title={`${bucket.label}: In ${formatMoney(bucket.inflow_minor, currency)} | Out ${formatMoney(bucket.outflow_minor, currency)} | Net ${formatMoney(bucket.net_minor, currency)}`}
                              >
                                <div className="w-full flex items-end justify-center gap-1 flex-1">
                                  <div
                                    className="w-3.5 sm:w-4 rounded-t-md bg-emerald-500/85 transition-all"
                                    style={{
                                      height: `${bucket.inflow_minor > 0 ? Math.max(8, inPct) : 2}%`,
                                    }}
                                  />
                                  <div
                                    className="w-3.5 sm:w-4 rounded-t-md bg-rose-500/80 transition-all"
                                    style={{
                                      height: `${bucket.outflow_minor > 0 ? Math.max(8, outPct) : 2}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-[10.5px] text-ink/60 font-medium truncate max-w-full">
                                  {bucket.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Unified Cash Flow Statement Ledger */}
                    <div className="bg-white border border-ink/10 rounded-2xl overflow-hidden">
                      <div className="p-5 border-b border-ink/10 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-serif text-[20px] text-ink">Cash Flow Statement</h3>
                          <p className="text-[12.5px] text-ink/55">
                            Every confirmed invoice payment (Cash In) and studio expense (Cash Out)
                            with running net balance
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {(['all', 'in', 'out'] as const).map((dir) => (
                            <button
                              key={dir}
                              type="button"
                              onClick={() => setCashFlowFilter(dir)}
                              className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                                cashFlowFilter === dir
                                  ? 'bg-ink text-canvas'
                                  : 'bg-canvas border border-ink/10 text-ink/65 hover:text-ink'
                              }`}
                            >
                              {dir === 'all' ? 'All Entries' : dir === 'in' ? 'Cash In' : 'Cash Out'}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setExpenseModalOpen(true)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-canvas border border-ink/15 hover:border-gold text-[12px] font-semibold text-ink cursor-pointer"
                          >
                            <Plus size={13} />
                            <span>Log Expense</span>
                          </button>
                        </div>
                      </div>

                      {filteredCashFlow.length === 0 ? (
                        <div className="p-10 text-center text-[13px] text-ink/50 space-y-2">
                          <p>No cash flow transactions recorded in this {period} window yet.</p>
                          <p className="text-[12px] text-ink/45">
                            Record a payment on an invoice (Cash In) or log a studio expense (Cash
                            Out) to populate your live Cash Flow Statement.
                          </p>
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-[13px]">
                            <thead>
                              <tr className="bg-canvas/70 border-b border-ink/10 text-[11px] uppercase tracking-[0.14em] text-ink/55">
                                <th className="py-3 px-5 font-semibold">Date</th>
                                <th className="py-3 px-4 font-semibold">Type</th>
                                <th className="py-3 px-4 font-semibold">Description</th>
                                <th className="py-3 px-4 font-semibold">Reference</th>
                                <th className="py-3 px-4 font-semibold text-right">Amount</th>
                                <th className="py-3 px-5 font-semibold text-right">Running Net</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-ink/10">
                              {filteredCashFlow.map((entry) => (
                                <tr key={entry.id} className="hover:bg-canvas/50 transition-colors">
                                  <td className="py-3 px-5 text-ink/70 whitespace-nowrap">
                                    {entry.date}
                                  </td>
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                        entry.direction === 'in'
                                          ? 'bg-emerald-500/15 text-emerald-700'
                                          : 'bg-rose-500/15 text-rose-700'
                                      }`}
                                    >
                                      {entry.direction === 'in' ? (
                                        <ArrowDownLeft size={12} />
                                      ) : (
                                        <ArrowUpRight size={12} />
                                      )}
                                      {entry.direction === 'in' ? 'Cash In' : 'Cash Out'}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="font-medium text-ink">{entry.title}</div>
                                    <div className="text-[11.5px] text-ink/50">{entry.category}</div>
                                  </td>
                                  <td className="py-3 px-4 font-mono text-[12px] text-ink/70 whitespace-nowrap">
                                    {entry.reference}
                                  </td>
                                  <td
                                    className={`py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${
                                      entry.direction === 'in' ? 'text-emerald-700' : 'text-rose-700'
                                    }`}
                                  >
                                    {entry.direction === 'in' ? '+' : '-'}
                                    {formatMoney(entry.amount_minor, currency)}
                                  </td>
                                  <td className="py-3 px-5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                                    {formatMoney(entry.running_balance_minor, currency)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* 3. INVOICES MANAGEMENT RIGHT INSIDE REPORTS */}
                {showInvoices && (
                  <section className="bg-white border border-ink/10 rounded-2xl overflow-hidden">
                    <div className="p-5 border-b border-ink/10 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-serif text-[20px] text-ink flex items-center gap-2">
                          <FileText size={18} className="text-gold-deep" />
                          <span>Client Invoices &amp; Collections</span>
                        </h3>
                        <p className="text-[12.5px] text-ink/55">
                          Create, issue, download PDF, and record payments directly into your Cash
                          Flow statement
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {(
                          [
                            { id: 'all', label: `All (${invoices.length})` },
                            { id: 'open', label: 'Unpaid' },
                            { id: 'paid', label: 'Paid' },
                            { id: 'draft', label: 'Drafts' },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setInvoiceFilter(f.id)}
                            className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold cursor-pointer ${
                              invoiceFilter === f.id
                                ? 'bg-ink text-canvas'
                                : 'bg-canvas border border-ink/10 text-ink/65 hover:text-ink'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            if (!invProjectId && allProjects[0]) setInvProjectId(allProjects[0].id);
                            setInvoiceModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gold text-ink hover:bg-gold-dark text-[12px] font-semibold cursor-pointer"
                        >
                          <Plus size={13} />
                          <span>Create Invoice</span>
                        </button>
                      </div>
                    </div>

                    {filteredInvoices.length === 0 ? (
                      <div className="p-10 text-center text-[13px] text-ink/55 space-y-2">
                        <p>No invoices found in this filter.</p>
                        <button
                          type="button"
                          onClick={() => {
                            if (!invProjectId && allProjects[0]) setInvProjectId(allProjects[0].id);
                            setInvoiceModalOpen(true);
                          }}
                          className="text-[12.5px] font-semibold text-gold-deep hover:underline cursor-pointer"
                        >
                          + Create &amp; issue your first client invoice
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[13px]">
                          <thead>
                            <tr className="bg-canvas/70 border-b border-ink/10 text-[11px] uppercase tracking-[0.14em] text-ink/55">
                              <th className="py-3 px-5 font-semibold">Invoice #</th>
                              <th className="py-3 px-4 font-semibold">Project / Client</th>
                              <th className="py-3 px-4 font-semibold">Status</th>
                              <th className="py-3 px-4 font-semibold">Due Date</th>
                              <th className="py-3 px-4 font-semibold text-right">Total</th>
                              <th className="py-3 px-4 font-semibold text-right">Balance Due</th>
                              <th className="py-3 px-5 font-semibold text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-ink/10">
                            {filteredInvoices.map((inv) => (
                              <tr key={inv.id} className="hover:bg-canvas/50 transition-colors">
                                <td className="py-3.5 px-5 font-mono font-semibold text-ink whitespace-nowrap">
                                  {inv.number}
                                </td>
                                <td className="py-3.5 px-4">
                                  <Link
                                    to={`/projects/${inv.project_id}`}
                                    className="font-semibold text-ink hover:text-gold-deep hover:underline"
                                  >
                                    {inv.project_title}
                                  </Link>
                                  <div className="text-[11.5px] text-ink/55">{inv.client_name}</div>
                                </td>
                                <td className="py-3.5 px-4 whitespace-nowrap">
                                  <span
                                    className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${invoiceBadgeClass(inv)}`}
                                  >
                                    {invoiceStatusLabel(inv)}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4 text-ink/70 whitespace-nowrap">
                                  {inv.due_at || '—'}
                                </td>
                                <td className="py-3.5 px-4 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                                  {formatMoney(inv.total_minor, inv.currency)}
                                </td>
                                <td className="py-3.5 px-4 text-right font-semibold tabular-nums whitespace-nowrap text-ink">
                                  {formatMoney(inv.balance_due_minor, inv.currency)}
                                </td>
                                <td className="py-3.5 px-5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {inv.status === 'draft' && (
                                      <button
                                        type="button"
                                        onClick={() => void handleIssueDraft(inv)}
                                        className="px-2.5 py-1 rounded-lg bg-forest text-white hover:bg-gold hover:text-ink text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Send size={11} /> Issue
                                      </button>
                                    )}
                                    {inv.status === 'issued' && inv.balance_due_minor > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => openRecordPayment(inv)}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <DollarSign size={11} /> Record Payment
                                      </button>
                                    )}
                                    <a
                                      href={creatorBillingApi.invoicePdfUrl(inv.id)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1 rounded-lg border border-ink/15 text-ink/80 hover:border-gold hover:text-ink text-[11px] font-semibold inline-flex items-center gap-1"
                                    >
                                      <Download size={11} /> PDF
                                    </a>
                                    {inv.status !== 'void' && inv.paid_minor === 0 && (
                                      <button
                                        type="button"
                                        onClick={() => void handleVoidInvoice(inv)}
                                        title="Void invoice"
                                        className="p-1 rounded-lg text-ink/40 hover:text-red-600 cursor-pointer"
                                      >
                                        <XCircle size={14} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* 4. BUSINESS & PROJECT ACTIVITIES */}
                {showOverview && (
                  <>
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

                    {/* PROJECTS BREAKDOWN + EXPENSES LEDGER */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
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
                                    {exp.category} • {exp.expense_date.slice(0, 10)}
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
                  </>
                )}

                {/* 5. DAILY ACTIVITIES LOG */}
                {showActivities && (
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
                                    {typeof item.amount_minor === 'number' &&
                                      item.amount_minor !== 0 && (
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
                )}
              </>
            )}
            </div>
          </main>

          {/* Modal 1: Create & Issue Invoice */}
          <Modal
            open={invoiceModalOpen}
            onOpenChange={setInvoiceModalOpen}
            size="md"
            title="Create Client Invoice"
          >
            <form onSubmit={(e) => void handleCreateInvoice(e)} className="space-y-4">
              <div>
                <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                  Project
                </label>
                <select
                  required
                  value={invProjectId}
                  onChange={(e) => setInvProjectId(e.target.value)}
                  className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                >
                  <option value="">Select a studio project…</option>
                  {allProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} {p.customer_name ? `— ${p.customer_name}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                  Line Item Description
                </label>
                <input
                  type="text"
                  required
                  value={invDescription}
                  onChange={(e) => setInvDescription(e.target.value)}
                  placeholder="e.g. Full-day wedding photography & gallery delivery"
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
                    value={invAmountMajor}
                    onChange={(e) => setInvAmountMajor(e.target.value)}
                    placeholder="750.00"
                    className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                    Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={invDueDate}
                    onChange={(e) => setInvDueDate(e.target.value)}
                    className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={invNotes}
                  onChange={(e) => setInvNotes(e.target.value)}
                  placeholder="Payment terms, travel breakdown, or thank-you note…"
                  className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                />
              </div>

              <label className="flex items-center gap-2.5 text-[13px] text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={invIssueNow}
                  onChange={(e) => setInvIssueNow(e.target.checked)}
                  className="accent-gold w-4 h-4"
                />
                <span>Issue immediately to client (appears in Client Portal &amp; emails PDF)</span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-ink/10">
                <button
                  type="button"
                  onClick={() => setInvoiceModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-ink/15 text-[13px] font-medium text-ink/75 hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingInvoice || allProjects.length === 0}
                  className="px-5 py-2 rounded-xl bg-ink text-canvas hover:bg-gold hover:text-ink text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingInvoice ? 'Creating…' : invIssueNow ? 'Create & Issue' : 'Save Draft'}
                </button>
              </div>
            </form>
          </Modal>

          {/* Modal 2: Record Payment (Cash In) */}
          <Modal
            open={Boolean(paymentTarget)}
            onOpenChange={(next) => !next && setPaymentTarget(null)}
            size="md"
            title={paymentTarget ? `Record Cash In — ${paymentTarget.number}` : 'Record Payment'}
          >
            {paymentTarget && (
              <form onSubmit={(e) => void handleRecordPayment(e)} className="space-y-4">
                <p className="text-[13px] text-ink/70">
                  Recording a confirmed payment on <strong>{paymentTarget.project_title}</strong>{' '}
                  updates both the invoice balance and your live Cash Flow statement immediately.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                      Amount Received ({paymentTarget.currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={payAmountMajor}
                      onChange={(e) => setPayAmountMajor(e.target.value)}
                      className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                      Payment Method
                    </label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                    >
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="cash">Cash</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                    Transaction Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={payReference}
                    onChange={(e) => setPayReference(e.target.value)}
                    placeholder="e.g. FPS-298412 or Bank Ref"
                    className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
                  />
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-ink/10">
                  <button
                    type="button"
                    onClick={() => setPaymentTarget(null)}
                    className="px-4 py-2 rounded-xl border border-ink/15 text-[13px] font-medium text-ink/75 hover:text-ink cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPayment}
                    className="px-5 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {savingPayment ? 'Recording…' : 'Confirm Cash In'}
                  </button>
                </div>
              </form>
            )}
          </Modal>

          {/* Modal 3: Log Studio Expense (Cash Out) */}
          <Modal
            open={expenseModalOpen}
            onOpenChange={setExpenseModalOpen}
            size="md"
            title="Log Studio Expense (Cash Out)"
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

              {allProjects.length > 0 && (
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
                    {allProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} {p.customer_name ? `(${p.customer_name})` : ''}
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

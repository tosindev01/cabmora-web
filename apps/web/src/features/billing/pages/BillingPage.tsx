import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Handshake,
  Plus,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  ApiError,
  collaborateApi,
  creatorBillingApi,
  creatorProjectsApi,
  type BillingStats,
  type CollaborateDashboardDto,
  type Invoice,
  type InvoiceDetail,
  type PaymentRow,
  type Project,
} from '@cabmora/api-client';
import { Modal, Select } from '@cabmora/ui';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useSubscription } from '@/shared/subscription/useSubscription';
import { SubscriptionPlanBadgeIcon } from '@/shared/subscription/SubscriptionPlanBadgeIcon';
import { SubscriptionManagementPanel } from '../components/SubscriptionManagementPanel';

function fmtMoney(minor: number, currency = 'GBP') {
  const sym = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
  return `${sym}${(minor / 100).toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDate(iso?: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const SETTLEMENT_BADGE: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-800 border-amber-200',
  overdue: 'bg-red-50 text-red-700 border-red-200',
  unpaid: 'bg-sky-50 text-sky-800 border-sky-200',
  not_applicable: 'bg-ink/5 text-ink/60 border-ink/15',
};

export default function BillingPage() {
  const { subscription } = useSubscription();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<
    'subscription' | 'invoices' | 'payments' | 'collaborations'
  >(
    initialTab === 'subscription'
      ? 'subscription'
      : initialTab === 'payments'
        ? 'payments'
        : initialTab === 'collaborations'
          ? 'collaborations'
          : 'invoices',
  );
  const [stats, setStats] = useState<BillingStats | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [collabDash, setCollabDash] = useState<CollaborateDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create invoice modal
  const [createOpen, setCreateOpen] = useState(false);
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');
  const [amountMajor, setAmountMajor] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date(Date.now() + 14 * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  });
  const [notes, setNotes] = useState('');
  const [issueNow, setIssueNow] = useState(true);
  const [creating, setCreating] = useState(false);

  // Invoice detail modal
  const [detail, setDetail] = useState<InvoiceDetail | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const loadAll = useCallback(async () => {
    try {
      const [s, invPage, payPage, projPage, cDash] = await Promise.all([
        creatorBillingApi.getBillingStats(),
        creatorBillingApi.listInvoices({ limit: 100, offset: 0 }),
        creatorBillingApi.listPayments({ limit: 100, offset: 0 }),
        creatorProjectsApi.listProjects({ limit: 100, offset: 0 }),
        collaborateApi.getDashboard().catch(() => null),
      ]);
      setStats(s);
      setInvoices(invPage.items);
      setPayments(payPage.items);
      setProjects(projPage.items);
      setCollabDash(cDash);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load live billing data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    void loadAll();
    const timer = window.setInterval(() => {
      void loadAll();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [loadAll]);

  const projectsById = new Map(projects.map((p) => [p.id, p]));

  const handleCreateInvoice = async (e: FormEvent) => {
    e.preventDefault();
    const proj = projectsById.get(projectId);
    if (!proj || !description.trim() || !amountMajor) return;
    setCreating(true);
    setError(null);
    try {
      const created = await creatorBillingApi.createInvoice({
        project_id: proj.id,
        customer_id: proj.customer_id ?? undefined,
        due_at: `${dueDate}T23:59:59Z`,
        currency: proj.currency || 'GBP',
        notes: notes.trim() || undefined,
        line_items: [
          {
            description: description.trim(),
            quantity: 1,
            unit_amount_minor: Math.round(Number(amountMajor) * 100),
          },
        ],
      });
      if (issueNow) {
        await creatorBillingApi.issueInvoice(created.id);
      }
      setCreateOpen(false);
      setDescription('');
      setAmountMajor('');
      setNotes('');
      await loadAll();
      showToast(
        issueNow
          ? `Invoice ${created.number} created and issued to client.`
          : `Draft invoice ${created.number} created.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create invoice.');
    } finally {
      setCreating(false);
    }
  };

  const handleIssue = async (invoiceId: string) => {
    try {
      const updated = await creatorBillingApi.issueInvoice(invoiceId);
      setDetail(updated);
      await loadAll();
      showToast(`Invoice ${updated.number} issued.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not issue invoice.');
    }
  };

  const handleVoid = async (invoiceId: string) => {
    try {
      const updated = await creatorBillingApi.voidInvoice(invoiceId);
      setDetail(updated);
      await loadAll();
      showToast(`Invoice ${updated.number} voided.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not void invoice.');
    }
  };

  const openDetail = async (invoiceId: string) => {
    try {
      setDetail(await creatorBillingApi.getInvoice(invoiceId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load invoice details.');
    }
  };

  const currency = stats?.currency ?? 'GBP';

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Billing & Payments"
            subtitle="Live studio invoices and payments synced in real time with Client Portal and Admin."
            icon={CreditCard}
            onToggleSidebar={toggleSidebar}
          >
            <button
              type="button"
              onClick={() => {
                if (!projectId && projects[0]) setProjectId(projects[0].id);
                setCreateOpen(true);
              }}
              className="px-4 py-2 rounded-lg bg-ink text-canvas text-[12px] uppercase tracking-[0.12em] font-semibold hover:bg-gold hover:text-ink transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={14} />
              <span>New Invoice</span>
            </button>
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1200px] mx-auto space-y-8">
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

              {/* Dedicated Subscription Section Banner */}
              <div className="bg-forest text-canvas border border-gold/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <SubscriptionPlanBadgeIcon
                    planCode={subscription?.plan_code || 'starter'}
                    planName={subscription?.plan_name || 'Starter'}
                    status={subscription?.status}
                    variant="icon"
                    size="lg"
                  />
                  <div className="min-w-0">
                    <div className="text-[10.5px] uppercase tracking-[0.16em] text-gold font-bold">
                      Cabmora Flow Subscription
                    </div>
                    <div className="font-serif text-[20px] text-white truncate">
                      Active Plan: Cabmora Flow {subscription?.plan_name || 'Starter'} (
                      {subscription?.billing_cycle === 'yearly' ? 'Yearly · 20% Off' : 'Monthly'})
                    </div>
                    <p className="text-[12.5px] text-canvas/75">
                      Subscriptions &amp; monthly/yearly upgrade plans now have their own dedicated
                      section separate from client invoicing.
                    </p>
                  </div>
                </div>
                <Link
                  to="/subscription"
                  className="px-4 py-2.5 rounded-xl bg-gold text-ink hover:bg-gold-dark text-[12.5px] font-bold inline-flex items-center gap-1.5 transition-colors shrink-0 self-start sm:self-auto"
                >
                  <ShieldCheck size={15} />
                  <span>Manage Subscription</span>
                  <ArrowUpRight size={14} />
                </Link>
              </div>

              {/* Live Postgres KPI Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white border border-ink/10 rounded-xl p-6">
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/50">
                    Outstanding Balance
                  </div>
                  <div className="font-serif text-[30px] text-ink mt-2 tabular-nums">
                    {loading ? '—' : fmtMoney(stats?.outstanding_minor ?? 0, currency)}
                  </div>
                  <div className="text-[12.5px] text-ink/55 mt-1 flex items-center gap-1.5">
                    {(stats?.overdue_count ?? 0) > 0 ? (
                      <span className="text-red-600 inline-flex items-center gap-1">
                        <AlertCircle size={13} /> {stats?.overdue_count} overdue invoice(s)
                      </span>
                    ) : (
                      <span>No overdue invoices</span>
                    )}
                  </div>
                </div>

                <div className="bg-white border border-ink/10 rounded-xl p-6">
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/50">
                    Total Collected
                  </div>
                  <div className="font-serif text-[30px] text-ink mt-2 tabular-nums">
                    {loading
                      ? '—'
                      : fmtMoney(
                          (stats?.paid_minor ?? 0) +
                            (collabDash?.summary.collaboration_income_minor ?? 0),
                          currency,
                        )}
                  </div>
                  <div className="text-[12.5px] text-ink/55 mt-1">
                    Clients: {fmtMoney(stats?.paid_minor ?? 0, currency)} · Collabs:{' '}
                    {fmtMoney(collabDash?.summary.collaboration_income_minor ?? 0, currency)}
                  </div>
                </div>

                <div className="bg-white border border-ink/10 rounded-xl p-6">
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/50">
                    Pending Verification
                  </div>
                  <div className="font-serif text-[30px] text-ink mt-2 tabular-nums">
                    {loading ? '—' : fmtMoney(stats?.pending_minor ?? 0, currency)}
                  </div>
                  <div className="text-[12.5px] text-ink/55 mt-1 flex items-center gap-1.5">
                    <Clock size={13} /> Awaiting bank transfer / gateway
                  </div>
                </div>

                <div className="bg-white border border-ink/10 rounded-xl p-6">
                  <div className="text-[11.5px] uppercase tracking-[0.14em] text-ink/50 flex items-center gap-1.5">
                    <Handshake size={13} className="text-gold-deep" />
                    Collaboration Ledger
                  </div>
                  <div className="font-serif text-[30px] text-emerald-700 mt-2 tabular-nums">
                    {loading
                      ? '—'
                      : fmtMoney(collabDash?.summary.collaboration_income_minor ?? 0, currency)}
                  </div>
                  <div className="text-[12.5px] text-ink/55 mt-1">
                    Income · Payouts:{' '}
                    {fmtMoney(collabDash?.summary.collaboration_expenses_minor ?? 0, currency)}
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="bg-white border border-ink/10 rounded-xl overflow-hidden">
                <div className="border-b border-ink/10 px-6 flex items-center gap-6 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('invoices');
                      setSearchParams({ tab: 'invoices' }, { replace: true });
                    }}
                    className={`py-4 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === 'invoices'
                        ? 'border-gold text-ink'
                        : 'border-transparent text-ink/55 hover:text-ink'
                    }`}
                  >
                    Client Invoices ({invoices.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('payments');
                      setSearchParams({ tab: 'payments' }, { replace: true });
                    }}
                    className={`py-4 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === 'payments'
                        ? 'border-gold text-ink'
                        : 'border-transparent text-ink/55 hover:text-ink'
                    }`}
                  >
                    Client Payment History ({payments.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('collaborations');
                      setSearchParams({ tab: 'collaborations' }, { replace: true });
                    }}
                    className={`py-4 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === 'collaborations'
                        ? 'border-gold text-ink'
                        : 'border-transparent text-ink/55 hover:text-ink'
                    }`}
                  >
                    Collaboration Payments ({collabDash?.payments.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('subscription');
                      setSearchParams({ tab: 'subscription' }, { replace: true });
                    }}
                    className={`py-4 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === 'subscription'
                        ? 'border-gold text-ink'
                        : 'border-transparent text-ink/55 hover:text-ink'
                    }`}
                  >
                    Subscription Plans
                  </button>
                </div>

                {activeTab === 'subscription' ? (
                  <div className="p-6 bg-canvas/40">
                    <SubscriptionManagementPanel />
                  </div>
                ) : activeTab === 'collaborations' ? (
                  (collabDash?.payments.length ?? 0) === 0 ? (
                    <div className="p-12 text-center space-y-3">
                      <Handshake size={32} className="mx-auto text-ink/25" strokeWidth={1.3} />
                      <h3 className="font-serif text-[20px] text-ink">
                        No collaboration payments yet
                      </h3>
                      <p className="text-[13.5px] text-ink/55 max-w-md mx-auto">
                        Deposits and balances recorded inside Collaborate automatically reflect here
                        as Collaboration Income or Collaborator Payouts.
                      </p>
                      <Link
                        to="/collaborate"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ink text-canvas text-[12.5px] font-semibold hover:bg-gold hover:text-ink transition-colors"
                      >
                        Open Collaborate <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-canvas/60 border-b border-ink/10 text-[11px] uppercase tracking-[0.14em] text-ink/50">
                            <th className="py-3.5 px-6 font-medium">Collaboration</th>
                            <th className="py-3.5 px-4 font-medium">Direction</th>
                            <th className="py-3.5 px-4 font-medium">Type &amp; Method</th>
                            <th className="py-3.5 px-4 font-medium">Status</th>
                            <th className="py-3.5 px-4 font-medium">Date</th>
                            <th className="py-3.5 px-6 font-medium text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ink/10 text-[14px]">
                          {(collabDash?.payments ?? []).map((cp) => (
                            <tr key={cp.id} className="hover:bg-canvas/50 transition-colors">
                              <td className="py-4 px-6">
                                <Link
                                  to={`/collaborate/${cp.collaboration_id}`}
                                  className="font-medium text-ink hover:text-gold-deep hover:underline"
                                >
                                  {cp.collaboration_title}
                                </Link>
                                <div className="text-[12px] text-ink/55">
                                  {cp.direction === 'income'
                                    ? `From ${cp.payer_name}`
                                    : `To ${cp.payee_name}`}{' '}
                                  · Ref: {cp.reference}
                                </div>
                              </td>
                              <td className="py-4 px-4">
                                <span
                                  className={`text-[11px] uppercase tracking-wider font-semibold px-2.5 py-0.5 rounded-full border ${
                                    cp.direction === 'income'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {cp.direction === 'income'
                                    ? 'Collaboration Income'
                                    : 'Collaborator Payout'}
                                </span>
                              </td>
                              <td className="py-4 px-4 capitalize text-ink/75">
                                {cp.kind} · {cp.method.replace('_', ' ')}
                              </td>
                              <td className="py-4 px-4 capitalize text-ink/75">
                                {cp.status === 'confirmed' ? 'Accepted' : 'Recorded'}
                              </td>
                              <td className="py-4 px-4 text-ink/65 tabular-nums">
                                {fmtDate(cp.paid_at)}
                              </td>
                              <td
                                className={`py-4 px-6 text-right font-semibold tabular-nums ${
                                  cp.direction === 'income' ? 'text-emerald-700' : 'text-ink'
                                }`}
                              >
                                {cp.direction === 'income' ? '+' : '-'}
                                {fmtMoney(cp.amount_minor, cp.currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : activeTab === 'invoices' ? (
                  invoices.length === 0 ? (
                    <div className="p-12 text-center space-y-3">
                      <FileText size={32} className="mx-auto text-ink/25" strokeWidth={1.3} />
                      <h3 className="font-serif text-[20px] text-ink">No invoices yet</h3>
                      <p className="text-[13.5px] text-ink/55 max-w-md mx-auto">
                        Create a project first, then raise and issue an invoice here. Issued
                        invoices immediately appear in your client&apos;s Billing portal and the
                        Admin Console.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-canvas/60 border-b border-ink/10 text-[11px] uppercase tracking-[0.14em] text-ink/50">
                            <th className="py-3.5 px-6 font-medium">Invoice #</th>
                            <th className="py-3.5 px-4 font-medium">Project</th>
                            <th className="py-3.5 px-4 font-medium">Status</th>
                            <th className="py-3.5 px-4 font-medium">Due Date</th>
                            <th className="py-3.5 px-4 font-medium text-right">Total</th>
                            <th className="py-3.5 px-6 font-medium text-right">Balance Due</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ink/10 text-[14px]">
                          {invoices.map((inv) => {
                            const proj = projectsById.get(inv.project_id);
                            return (
                              <tr
                                key={inv.id}
                                onClick={() => void openDetail(inv.id)}
                                className="hover:bg-canvas/60 cursor-pointer transition-colors"
                              >
                                <td className="py-4 px-6 font-medium text-ink">{inv.number}</td>
                                <td className="py-4 px-4 text-ink/75">
                                  {proj?.title ?? inv.project_id.slice(0, 8)}
                                </td>
                                <td className="py-4 px-4">
                                  <span
                                    className={`text-[11px] uppercase tracking-wider font-semibold px-2.5 py-0.5 rounded-full border ${
                                      SETTLEMENT_BADGE[inv.settlement] ?? SETTLEMENT_BADGE.unpaid
                                    }`}
                                  >
                                    {inv.status === 'draft'
                                      ? 'Draft'
                                      : inv.status === 'void'
                                        ? 'Void'
                                        : inv.settlement}
                                  </span>
                                </td>
                                <td className="py-4 px-4 text-ink/65 tabular-nums">
                                  {fmtDate(inv.due_at)}
                                </td>
                                <td className="py-4 px-4 text-right font-medium tabular-nums">
                                  {fmtMoney(inv.total_minor, inv.currency)}
                                </td>
                                <td className="py-4 px-6 text-right font-semibold tabular-nums">
                                  {fmtMoney(inv.due_minor, inv.currency)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : payments.length === 0 ? (
                  <div className="p-12 text-center text-ink/50 text-[14px]">
                    No payments recorded yet. Payments made by clients or confirmed by Admin appear
                    here in real time.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-canvas/60 border-b border-ink/10 text-[11px] uppercase tracking-[0.14em] text-ink/50">
                          <th className="py-3.5 px-6 font-medium">Invoice</th>
                          <th className="py-3.5 px-4 font-medium">Client / Project</th>
                          <th className="py-3.5 px-4 font-medium">Method</th>
                          <th className="py-3.5 px-4 font-medium">Status</th>
                          <th className="py-3.5 px-4 font-medium">Date</th>
                          <th className="py-3.5 px-6 font-medium text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink/10 text-[14px]">
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-4 px-6 font-medium text-ink">{p.invoice_number}</td>
                            <td className="py-4 px-4 text-ink/75">
                              {p.customer_name || 'Client'} • {p.project_title || 'Project'}
                            </td>
                            <td className="py-4 px-4 text-ink/65 uppercase text-[12px]">
                              {p.method}
                            </td>
                            <td className="py-4 px-4 capitalize text-ink/75">{p.status}</td>
                            <td className="py-4 px-4 text-ink/65 tabular-nums">
                              {fmtDate(p.created_at)}
                            </td>
                            <td className="py-4 px-6 text-right font-semibold tabular-nums">
                              {fmtMoney(p.amount_minor, p.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </main>

          {/* Create Real Invoice Modal */}
          <Modal
            open={createOpen}
            onOpenChange={setCreateOpen}
            title="New Invoice"
            description="Raise a real invoice in PostgreSQL linked to one of your studio projects."
            size="md"
          >
            {projects.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <p className="text-[14px] text-ink/65">
                  You need at least one project before creating an invoice.
                </p>
                <Link
                  to="/projects"
                  className="inline-block px-4 py-2 rounded-lg bg-ink text-canvas text-[12.5px] font-semibold"
                >
                  Go to Projects
                </Link>
              </div>
            ) : (
              <form onSubmit={handleCreateInvoice} className="space-y-4">
                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                    Project *
                  </label>
                  <Select
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    required
                    className="w-full bg-white border border-ink/15 rounded-lg pl-3.5 pr-9 py-2.5 text-[14px] outline-none focus:border-gold"
                  >
                    <option value="" disabled>
                      Select a project
                    </option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} {p.customer_name ? `— ${p.customer_name}` : '(No client yet)'}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                    Line Item Description *
                  </label>
                  <input
                    type="text"
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Full-day photography & 4K highlight film"
                    className="w-full bg-white border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                      Amount ({projectsById.get(projectId)?.currency ?? 'GBP'}) *
                    </label>
                    <input
                      type="number"
                      required
                      min="1"
                      step="0.01"
                      value={amountMajor}
                      onChange={(e) => setAmountMajor(e.target.value)}
                      placeholder="1500"
                      className="w-full bg-white border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                      Due Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full bg-white border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-medium mb-1.5">
                    Notes (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Payment terms or delivery details..."
                    className="w-full bg-white border border-ink/15 rounded-lg px-3.5 py-2.5 text-[14px] outline-none focus:border-gold"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-[13.5px] text-ink/75 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={issueNow}
                    onChange={(e) => setIssueNow(e.target.checked)}
                    className="w-4 h-4 accent-gold cursor-pointer"
                  />
                  <span>Issue immediately so client sees it in their Billing portal</span>
                </label>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="px-4 py-2 rounded-lg border border-ink/15 text-[13px] text-ink/70 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="px-5 py-2 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {creating ? 'Saving…' : issueNow ? 'Create & Issue Invoice' : 'Save Draft'}
                  </button>
                </div>
              </form>
            )}
          </Modal>

          {/* Invoice Detail Modal */}
          {detail && (
            <Modal
              open
              onOpenChange={(next) => {
                if (!next) setDetail(null);
              }}
              title={`Invoice ${detail.number}`}
              description={`Status: ${detail.status} • Due ${fmtDate(detail.due_at)}`}
              size="md"
            >
              <div className="space-y-4">
                <div className="divide-y divide-ink/10 border border-ink/10 rounded-xl bg-white">
                  {detail.line_items.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-center justify-between gap-4 text-[13.5px]"
                    >
                      <div>
                        <div className="font-medium text-ink">{item.description}</div>
                        <div className="text-[12px] text-ink/50">Qty: {item.quantity}</div>
                      </div>
                      <div className="font-semibold tabular-nums">
                        {fmtMoney(item.amount_minor, detail.currency)}
                      </div>
                    </div>
                  ))}
                  <div className="px-4 py-3 flex items-center justify-between font-semibold text-[14.5px] bg-canvas/60">
                    <span>Balance Due</span>
                    <span className="tabular-nums">
                      {fmtMoney(detail.due_minor, detail.currency)}
                    </span>
                  </div>
                </div>

                {detail.notes && (
                  <p className="text-[13px] text-ink/65 bg-white border border-ink/10 rounded-xl p-3.5">
                    {detail.notes}
                  </p>
                )}

                <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                  {detail.allowed_actions.includes('issue') && (
                    <button
                      type="button"
                      onClick={() => void handleIssue(detail.id)}
                      className="px-4 py-2 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send size={14} /> Issue to Client
                    </button>
                  )}
                  {detail.allowed_actions.includes('void') && (
                    <button
                      type="button"
                      onClick={() => void handleVoid(detail.id)}
                      className="px-4 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle size={14} /> Void Invoice
                    </button>
                  )}
                </div>
              </div>
            </Modal>
          )}
        </>
      )}
    </PortalShell>
  );
}

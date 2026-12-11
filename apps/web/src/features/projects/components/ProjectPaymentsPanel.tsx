import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Plus,
  Receipt,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ApiError,
  creatorBillingApi,
  type Invoice,
  type InvoiceDetail,
  type PaymentMethod,
  type PaymentRow,
  type ProjectDetail,
} from '@cabmora/api-client';
import { Modal, formatMinor } from '@cabmora/ui';

interface ProjectPaymentsPanelProps {
  project: ProjectDetail;
  canConfirmMoney?: boolean;
  onNotify: (msg: string) => void;
  onProjectUpdated?: () => void;
  onInvoiceCountChange?: (count: number) => void;
}

interface LineItemDraft {
  id: string;
  description: string;
  quantity: string;
  unitMajor: string;
}

const SETTLEMENT_BADGE: Record<string, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  part_paid: 'bg-amber-50 text-amber-800 border-amber-200',
  partial: 'bg-amber-50 text-amber-800 border-amber-200',
  overdue: 'bg-red-50 text-red-700 border-red-200',
  unpaid: 'bg-sky-50 text-sky-800 border-sky-200',
};

const PAYMENT_STATUS_BADGE: Record<string, string> = {
  confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  cancelled: 'bg-ink/5 text-ink/55 border-ink/15',
};

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function defaultDueDate(): string {
  return new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10);
}

export function ProjectPaymentsPanel({
  project,
  canConfirmMoney = false,
  onNotify,
  onProjectUpdated,
  onInvoiceCountChange,
}: ProjectPaymentsPanelProps) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create invoice modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [currency, setCurrency] = useState(project.currency || 'GBP');
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [notes, setNotes] = useState('');
  const [issueNow, setIssueNow] = useState(true);
  const [lineItems, setLineItems] = useState<LineItemDraft[]>(() => [
    {
      id: 'item-1',
      description: project.title ? `${project.title} — Photography & Delivery` : '',
      quantity: '1',
      unitMajor:
        project.price_minor && project.price_minor > 0
          ? (project.price_minor / 100).toFixed(2)
          : '',
    },
  ]);
  const [creating, setCreating] = useState(false);

  // Invoice detail modal
  const [detail, setDetail] = useState<InvoiceDetail | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Record payment modal
  const [recordingFor, setRecordingFor] = useState<Invoice | null>(null);
  const [payAmountMajor, setPayAmountMajor] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank_transfer');
  const [payReference, setPayReference] = useState('');
  const [recordingBusy, setRecordingBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [invPage, payPage] = await Promise.all([
        creatorBillingApi.listInvoices({ project_id: project.id, limit: 100, offset: 0 }),
        creatorBillingApi.listPayments({ project_id: project.id, limit: 100, offset: 0 }),
      ]);
      setInvoices(invPage.items);
      setPayments(payPage.items);
      onInvoiceCountChange?.(invPage.items.length);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load project invoices and payments.',
      );
    } finally {
      setLoading(false);
    }
  }, [onInvoiceCountChange, project.id]);

  useEffect(() => {
    void loadData();
    const timer = window.setInterval(() => {
      void loadData();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadData]);

  const summary = useMemo(() => {
    const live = invoices.filter((inv) => inv.status === 'issued');
    const billedMinor = live.reduce((sum, inv) => sum + inv.total_minor, 0);
    const paidMinor = live.reduce((sum, inv) => sum + inv.paid_minor, 0);
    const dueMinor = live.reduce((sum, inv) => sum + inv.due_minor, 0);
    const pendingMinor = payments
      .filter((p) => p.status === 'pending')
      .reduce((sum, p) => sum + p.amount_minor, 0);
    const displayCurrency = invoices[0]?.currency || project.currency || 'GBP';
    return { billedMinor, paidMinor, dueMinor, pendingMinor, displayCurrency };
  }, [invoices, payments, project.currency]);

  const pendingPayments = useMemo(
    () => payments.filter((p) => p.status === 'pending'),
    [payments],
  );

  const draftTotalMinor = useMemo(() => {
    return lineItems.reduce((sum, row) => {
      const qty = Math.max(0, Number(row.quantity) || 0);
      const unit = Math.max(0, Math.round((Number(row.unitMajor) || 0) * 100));
      return sum + qty * unit;
    }, 0);
  }, [lineItems]);

  const resetCreateForm = () => {
    setCurrency(project.currency || 'GBP');
    setDueDate(defaultDueDate());
    setNotes('');
    setIssueNow(true);
    setLineItems([
      {
        id: `item-${Date.now()}`,
        description: project.title ? `${project.title} — Photography & Delivery` : '',
        quantity: '1',
        unitMajor:
          project.price_minor && project.price_minor > 0 && invoices.length === 0
            ? (project.price_minor / 100).toFixed(2)
            : '',
      },
    ]);
  };

  const handleOpenCreate = () => {
    resetCreateForm();
    setCreateOpen(true);
  };

  const handleCreateInvoice = async (e: FormEvent) => {
    e.preventDefault();
    const validItems = lineItems
      .map((row) => ({
        description: row.description.trim(),
        quantity: Math.max(1, Math.round(Number(row.quantity) || 1)),
        unit_amount_minor: Math.round((Number(row.unitMajor) || 0) * 100),
      }))
      .filter((row) => row.description.length > 0 && row.unit_amount_minor > 0);

    if (validItems.length === 0) {
      setError('Add at least one line item with a description and amount greater than 0.');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const created = await creatorBillingApi.createInvoice({
        project_id: project.id,
        customer_id: project.customer_id ?? undefined,
        due_at: `${dueDate}T23:59:59Z`,
        currency: currency || project.currency || 'GBP',
        notes: notes.trim() || undefined,
        line_items: validItems,
      });
      if (issueNow) {
        const issued = await creatorBillingApi.issueInvoice(created.id);
        onNotify(`Invoice ${issued.number ?? ''} created and issued to client.`);
      } else {
        onNotify('Draft invoice created.');
      }
      setCreateOpen(false);
      await loadData();
      onProjectUpdated?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create invoice.');
    } finally {
      setCreating(false);
    }
  };

  const handleIssue = async (invoiceId: string) => {
    setBusyId(invoiceId);
    setError(null);
    try {
      const updated = await creatorBillingApi.issueInvoice(invoiceId);
      if (detail?.id === invoiceId) setDetail(updated);
      await loadData();
      onProjectUpdated?.();
      onNotify(`Invoice ${updated.number ?? ''} issued to client.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not issue invoice.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVoid = async (invoiceId: string) => {
    setBusyId(invoiceId);
    setError(null);
    try {
      const updated = await creatorBillingApi.voidInvoice(invoiceId);
      if (detail?.id === invoiceId) setDetail(updated);
      await loadData();
      onProjectUpdated?.();
      onNotify(`Invoice ${updated.number ?? ''} voided.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not void invoice.');
    } finally {
      setBusyId(null);
    }
  };

  const openInvoiceDetail = async (invoiceId: string) => {
    setBusyId(invoiceId);
    setError(null);
    try {
      const full = await creatorBillingApi.getInvoice(invoiceId);
      setDetail(full);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load invoice details.');
    } finally {
      setBusyId(null);
    }
  };

  const openRecordPayment = (invoice: Invoice) => {
    setRecordingFor(invoice);
    setPayAmountMajor(invoice.due_minor > 0 ? (invoice.due_minor / 100).toFixed(2) : '');
    setPayMethod('bank_transfer');
    setPayReference('');
  };

  const handleRecordPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!recordingFor) return;
    const amountMinor = Math.round((Number(payAmountMajor) || 0) * 100);
    if (amountMinor <= 0) {
      setError('Enter a valid payment amount greater than 0.');
      return;
    }
    setRecordingBusy(true);
    setError(null);
    try {
      await creatorBillingApi.recordPayment(recordingFor.id, {
        amount_minor: amountMinor,
        method: payMethod,
        reference: payReference.trim() || undefined,
      });
      const targetId = recordingFor.id;
      setRecordingFor(null);
      await loadData();
      if (detail?.id === targetId) {
        setDetail(await creatorBillingApi.getInvoice(targetId));
      }
      onProjectUpdated?.();
      onNotify('Payment recorded and queued for confirmation.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record payment.');
    } finally {
      setRecordingBusy(false);
    }
  };

  const handleConfirmPayment = async (payment: PaymentRow) => {
    setBusyId(payment.id);
    setError(null);
    try {
      await creatorBillingApi.confirmPayment(payment.id);
      await loadData();
      if (detail?.id === payment.invoice_id) {
        setDetail(await creatorBillingApi.getInvoice(payment.invoice_id));
      }
      onProjectUpdated?.();
      onNotify(
        `Confirmed ${formatMinor(payment.amount_minor, payment.currency)} payment.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not confirm payment.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-ink/10 rounded-2xl p-10 text-center text-[13.5px] text-ink/50">
        Loading project invoices and payments…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[13px] flex items-center gap-2"
        >
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Project Payment Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-ink/10 rounded-2xl p-5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-ink/50 font-semibold">
            Total Billed
          </div>
          <div className="font-serif text-[24px] text-ink mt-1.5 tabular-nums">
            {formatMinor(summary.billedMinor, summary.displayCurrency)}
          </div>
          <div className="text-[11.5px] text-ink/45 mt-1">
            {invoices.length} invoice{invoices.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white border border-ink/10 rounded-2xl p-5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-emerald-700 font-semibold">
            Paid
          </div>
          <div className="font-serif text-[24px] text-emerald-700 mt-1.5 tabular-nums">
            {formatMinor(summary.paidMinor, summary.displayCurrency)}
          </div>
          <div className="text-[11.5px] text-ink/45 mt-1">Confirmed receipts</div>
        </div>

        <div className="bg-white border border-ink/10 rounded-2xl p-5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-amber-800 font-semibold">
            Outstanding
          </div>
          <div className="font-serif text-[24px] text-amber-800 mt-1.5 tabular-nums">
            {formatMinor(summary.dueMinor, summary.displayCurrency)}
          </div>
          <div className="text-[11.5px] text-ink/45 mt-1">Remaining due</div>
        </div>

        <div className="bg-white border border-ink/10 rounded-2xl p-5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-gold-deep font-semibold">
            Pending Confirmation
          </div>
          <div className="font-serif text-[24px] text-ink mt-1.5 tabular-nums">
            {formatMinor(summary.pendingMinor, summary.displayCurrency)}
          </div>
          <div className="text-[11.5px] text-ink/45 mt-1">
            {pendingPayments.length} pending transfer{pendingPayments.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-serif text-[20px] text-ink">Project Invoices &amp; Payments</h3>
          <p className="text-[12.5px] text-ink/55 mt-0.5">
            {project.customer_name
              ? `Billing ${project.customer_name}${project.customer_email ? ` (${project.customer_email})` : ''} · Synced live with Client Portal`
              : 'Assign a client to this project before issuing an invoice.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
        >
          <Plus size={15} />
          <span>Create Invoice</span>
        </button>
      </div>

      {/* Pending Payments Banner */}
      {pendingPayments.length > 0 && (
        <section className="bg-gold/10 border border-gold/35 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-gold-deep" />
            <h4 className="font-serif text-[17px] text-ink">
              Pending Payments ({pendingPayments.length})
            </h4>
          </div>
          <p className="text-[12.5px] text-ink/65">
            {canConfirmMoney
              ? 'These payments have been reported or logged and are waiting for your confirmation to settle the balance.'
              : 'These payments have been reported or logged and are awaiting finance/admin confirmation.'}
          </p>
          <div className="space-y-2">
            {pendingPayments.map((payment) => (
              <div
                key={payment.id}
                className="flex flex-wrap items-center justify-between gap-3 bg-white border border-ink/10 rounded-xl px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="text-[14.5px] font-semibold text-ink tabular-nums">
                    {formatMinor(payment.amount_minor, payment.currency)}
                  </div>
                  <div className="text-[12px] text-ink/55">
                    {payment.invoice_number ?? 'Invoice'} · {payment.method.replace('_', ' ')} ·{' '}
                    {payment.reference ? `Ref: ${payment.reference}` : 'No reference'} ·{' '}
                    {fmtDate(payment.created_at)}
                  </div>
                </div>
                {canConfirmMoney ? (
                  <button
                    type="button"
                    disabled={busyId === payment.id}
                    onClick={() => void handleConfirmPayment(payment)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-[12px] font-semibold hover:bg-emerald-800 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 size={14} />
                    <span>{busyId === payment.id ? 'Confirming…' : 'Confirm Payment'}</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                    <Clock size={12} />
                    Awaiting Confirmation
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Invoices List */}
      {invoices.length === 0 ? (
        <div className="bg-white border border-ink/10 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-gold/15 text-gold-deep flex items-center justify-center mx-auto">
            <Receipt size={22} />
          </div>
          <h4 className="font-serif text-[20px] text-ink">No invoices on this project yet</h4>
          <p className="text-[13px] text-ink/55 max-w-md mx-auto">
            Create an invoice for {project.title} with itemized packages, retainer deposits, or
            final balances. Issued invoices appear immediately in your client&apos;s billing portal.
          </p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer mt-2"
          >
            <Plus size={15} />
            <span>Create First Invoice</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {invoices.map((invoice) => {
            const isDraft = invoice.status === 'draft';
            const isVoid = invoice.status === 'void';
            const badgeStyle = isDraft
              ? 'bg-ink/5 text-ink/65 border-ink/15'
              : isVoid
                ? 'bg-ink/5 text-ink/45 border-ink/15 line-through'
                : SETTLEMENT_BADGE[invoice.settlement] ?? 'bg-sky-50 text-sky-800 border-sky-200';
            const badgeText = isDraft
              ? 'Draft'
              : isVoid
                ? 'Void'
                : invoice.settlement.replace('_', ' ');

            return (
              <div
                key={invoice.id}
                className="bg-white border border-ink/10 rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-serif text-[18px] text-ink font-medium">
                        {invoice.number ?? 'Draft Invoice'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold uppercase tracking-wider border ${badgeStyle}`}
                      >
                        {badgeText}
                      </span>
                    </div>
                    <p className="text-[12px] text-ink/50 mt-1">
                      {invoice.issued_at
                        ? `Issued ${fmtDate(invoice.issued_at)} · Due ${fmtDate(invoice.due_at)}`
                        : `Created ${fmtDate(invoice.created_at)} · Due ${fmtDate(invoice.due_at)} · Not yet issued`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === invoice.id}
                      onClick={() => void openInvoiceDetail(invoice.id)}
                      className="px-3 py-1.5 rounded-lg border border-ink/15 bg-canvas text-[12px] font-medium text-ink hover:border-gold transition-colors cursor-pointer"
                    >
                      View Details
                    </button>

                    {isDraft && (
                      <button
                        type="button"
                        disabled={busyId === invoice.id}
                        onClick={() => void handleIssue(invoice.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-ink text-canvas text-[12px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Send size={12} />
                        <span>Issue to Client</span>
                      </button>
                    )}

                    {invoice.status === 'issued' && invoice.due_minor > 0 && (
                      <button
                        type="button"
                        onClick={() => openRecordPayment(invoice)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gold text-ink text-[12px] font-semibold hover:bg-gold/85 transition-colors cursor-pointer"
                      >
                        <CreditCard size={12} />
                        <span>Record Payment</span>
                      </button>
                    )}

                    {!isDraft && (
                      <a
                        href={creatorBillingApi.invoicePdfUrl(invoice.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-ink/15 bg-white text-[12px] font-medium text-ink/75 hover:text-ink hover:border-gold transition-colors"
                      >
                        <Download size={12} className="text-gold-deep" />
                        <span>PDF</span>
                      </a>
                    )}

                    {invoice.status === 'issued' && invoice.paid_minor === 0 && (
                      <button
                        type="button"
                        disabled={busyId === invoice.id}
                        onClick={() => void handleVoid(invoice.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-[12px] font-medium hover:bg-red-100 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle size={12} />
                        <span>Void</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 pt-3.5 border-t border-ink/8">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-ink/45 font-semibold">
                      Total
                    </div>
                    <div className="text-[15px] font-semibold text-ink tabular-nums mt-0.5">
                      {formatMinor(invoice.total_minor, invoice.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-ink/45 font-semibold">
                      Paid
                    </div>
                    <div className="text-[15px] font-semibold text-emerald-700 tabular-nums mt-0.5">
                      {formatMinor(invoice.paid_minor, invoice.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-ink/45 font-semibold">
                      Outstanding
                    </div>
                    <div
                      className={`text-[15px] font-semibold tabular-nums mt-0.5 ${
                        invoice.due_minor > 0 ? 'text-amber-800' : 'text-ink/50'
                      }`}
                    >
                      {formatMinor(invoice.due_minor, invoice.currency)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Payment Ledger */}
      <section className="bg-white border border-ink/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard size={16} className="text-gold-deep" />
            <h4 className="font-serif text-[18px] text-ink">Payment History</h4>
          </div>
          <span className="text-[12px] text-ink/50">
            {payments.length} record{payments.length === 1 ? '' : 's'}
          </span>
        </div>

        {payments.length === 0 ? (
          <p className="text-[13px] text-ink/50 py-4 text-center">
            No payments recorded for this project yet.
          </p>
        ) : (
          <div className="divide-y divide-ink/8">
            {payments.map((payment) => (
              <div
                key={payment.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14.5px] font-semibold text-ink tabular-nums">
                      {formatMinor(payment.amount_minor, payment.currency)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                        PAYMENT_STATUS_BADGE[payment.status] ??
                        'bg-ink/5 text-ink/60 border-ink/15'
                      }`}
                    >
                      {payment.status}
                    </span>
                  </div>
                  <div className="text-[12px] text-ink/55 mt-0.5">
                    {payment.invoice_number ?? 'Invoice'} · {payment.method.replace('_', ' ')}
                    {payment.reference ? ` · Ref: ${payment.reference}` : ''} ·{' '}
                    {fmtDate(payment.created_at)}
                  </div>
                </div>
                {payment.status === 'pending' && canConfirmMoney && (
                  <button
                    type="button"
                    disabled={busyId === payment.id}
                    onClick={() => void handleConfirmPayment(payment)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-[11.5px] font-semibold hover:bg-emerald-800 transition-colors cursor-pointer"
                  >
                    Confirm
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Create Invoice Modal */}
      {createOpen && (
        <Modal
          open
          onOpenChange={(next) => !next && setCreateOpen(false)}
          size="lg"
          title={`Create Invoice — ${project.title}`}
        >
          <form onSubmit={(e) => void handleCreateInvoice(e)} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-canvas border border-ink/10 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <div>
                <span className="text-ink/55">Client: </span>
                <span className="font-semibold text-ink">
                  {project.customer_name || 'Unassigned'}
                </span>
                {project.customer_email && (
                  <span className="text-ink/50"> ({project.customer_email})</span>
                )}
              </div>
              <span className="text-ink/55">
                Agreed Project Fee:{' '}
                <strong className="text-ink">
                  {project.price_minor
                    ? formatMinor(project.price_minor, project.currency)
                    : 'Not set'}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13.5px] outline-none focus:border-gold"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13.5px] outline-none focus:border-gold"
                >
                  <option value="GBP">GBP (£)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="NGN">NGN (₦)</option>
                  <option value="CAD">CAD ($)</option>
                  <option value="AUD">AUD ($)</option>
                </select>
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] uppercase tracking-[0.14em] text-ink/60 font-semibold">
                  Line Items
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setLineItems((prev) => [
                      ...prev,
                      { id: `item-${Date.now()}`, description: '', quantity: '1', unitMajor: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-gold-deep hover:text-ink cursor-pointer"
                >
                  <Plus size={13} />
                  <span>Add Item</span>
                </button>
              </div>

              {lineItems.map((row, index) => (
                <div
                  key={row.id}
                  className="grid grid-cols-12 gap-2 items-center bg-canvas/70 border border-ink/10 rounded-xl p-2.5"
                >
                  <input
                    type="text"
                    required
                    value={row.description}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((item) =>
                          item.id === row.id ? { ...item, description: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder={`Item ${index + 1} description (e.g. Retainer Deposit)`}
                    className="col-span-12 sm:col-span-6 bg-white border border-ink/15 rounded-lg px-2.5 py-2 text-[13px] outline-none focus:border-gold"
                  />
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={row.quantity}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((item) =>
                          item.id === row.id ? { ...item, quantity: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Qty"
                    className="col-span-4 sm:col-span-2 bg-white border border-ink/15 rounded-lg px-2.5 py-2 text-[13px] outline-none focus:border-gold"
                  />
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={row.unitMajor}
                    onChange={(e) =>
                      setLineItems((prev) =>
                        prev.map((item) =>
                          item.id === row.id ? { ...item, unitMajor: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Amount"
                    className="col-span-6 sm:col-span-3 bg-white border border-ink/15 rounded-lg px-2.5 py-2 text-[13px] outline-none focus:border-gold"
                  />
                  <div className="col-span-2 sm:col-span-1 flex justify-end">
                    {lineItems.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove line item"
                        onClick={() =>
                          setLineItems((prev) => prev.filter((item) => item.id !== row.id))
                        }
                        className="p-1.5 rounded-lg text-ink/45 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <div className="flex items-center justify-between pt-2 px-1">
                <span className="text-[12.5px] font-medium text-ink/60">Invoice Total</span>
                <span className="font-serif text-[20px] font-semibold text-ink tabular-nums">
                  {formatMinor(draftTotalMinor, currency)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1">
                Notes / Payment Terms (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Thank you for booking with us. Balance unlocks full high-resolution gallery downloads."
                className="w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-gold"
              />
            </div>

            <label className="flex items-center gap-2.5 text-[13px] text-ink/80 cursor-pointer">
              <input
                type="checkbox"
                checked={issueNow}
                onChange={(e) => setIssueNow(e.target.checked)}
                className="accent-gold w-4 h-4"
              />
              <span>Issue immediately to client (appears in Client Portal Billing right away)</span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-ink/10">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-ink/15 text-[13px] font-medium text-ink/70 hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating || draftTotalMinor <= 0}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 cursor-pointer"
              >
                <FileText size={14} />
                <span>
                  {creating
                    ? 'Saving…'
                    : issueNow
                      ? 'Create & Issue Invoice'
                      : 'Save Draft Invoice'}
                </span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Record Payment Modal */}
      {recordingFor && (
        <Modal
          open
          onOpenChange={(next) => !next && setRecordingFor(null)}
          size="md"
          title={`Record Payment — ${recordingFor.number ?? 'Invoice'}`}
        >
          <form onSubmit={(e) => void handleRecordPayment(e)} className="space-y-4">
            <div className="p-3 rounded-xl bg-canvas border border-ink/10 flex items-center justify-between text-[13px]">
              <span className="text-ink/60">Outstanding Balance</span>
              <span className="font-semibold text-amber-800 tabular-nums">
                {formatMinor(recordingFor.due_minor, recordingFor.currency)}
              </span>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1">
                Amount Received ({recordingFor.currency})
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={payAmountMajor}
                onChange={(e) => setPayAmountMajor(e.target.value)}
                className="w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[14px] outline-none focus:border-gold"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1">
                Payment Method
              </label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13.5px] outline-none focus:border-gold"
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1">
                Transaction Reference (optional)
              </label>
              <input
                type="text"
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder="e.g. Bank transfer ref or receipt #"
                className="w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13.5px] outline-none focus:border-gold"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-ink/10">
              <button
                type="button"
                onClick={() => setRecordingFor(null)}
                className="px-4 py-2 rounded-lg border border-ink/15 text-[13px] font-medium text-ink/70 hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={recordingBusy}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CreditCard size={14} />
                <span>{recordingBusy ? 'Recording…' : 'Record Payment'}</span>
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Invoice Detail Modal */}
      {detail && (
        <Modal
          open
          onOpenChange={(next) => !next && setDetail(null)}
          size="lg"
          title={detail.number ?? 'Draft Invoice'}
        >
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3 bg-canvas border border-ink/10 rounded-xl p-4">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink/45 font-semibold">
                  Total
                </div>
                <div className="text-[16px] font-semibold text-ink tabular-nums mt-0.5">
                  {formatMinor(detail.total_minor, detail.currency)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink/45 font-semibold">
                  Paid
                </div>
                <div className="text-[16px] font-semibold text-emerald-700 tabular-nums mt-0.5">
                  {formatMinor(detail.paid_minor, detail.currency)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink/45 font-semibold">
                  Due
                </div>
                <div className="text-[16px] font-semibold text-amber-800 tabular-nums mt-0.5">
                  {formatMinor(detail.due_minor, detail.currency)}
                </div>
              </div>
            </div>

            <div>
              <h5 className="text-[11px] uppercase tracking-[0.14em] text-ink/55 font-semibold mb-2">
                Line Items
              </h5>
              <div className="border border-ink/10 rounded-xl divide-y divide-ink/8 overflow-hidden">
                {detail.line_items.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-[13px]"
                  >
                    <div>
                      <div className="font-medium text-ink">{item.description}</div>
                      <div className="text-[11.5px] text-ink/50">
                        {item.quantity} × {formatMinor(item.unit_amount_minor, detail.currency)}
                      </div>
                    </div>
                    <div className="font-semibold text-ink tabular-nums">
                      {formatMinor(item.amount_minor, detail.currency)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {detail.notes && (
              <div className="bg-canvas/70 border border-ink/10 rounded-xl p-3.5 text-[12.5px] text-ink/75">
                <div className="text-[10px] uppercase tracking-wider text-ink/45 font-semibold mb-1">
                  Notes
                </div>
                {detail.notes}
              </div>
            )}

            {detail.payments.length > 0 && (
              <div>
                <h5 className="text-[11px] uppercase tracking-[0.14em] text-ink/55 font-semibold mb-2">
                  Payments Against This Invoice
                </h5>
                <div className="border border-ink/10 rounded-xl divide-y divide-ink/8">
                  {detail.payments.map((p) => (
                    <div
                      key={p.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-[12.5px]"
                    >
                      <div>
                        <span className="font-semibold text-ink tabular-nums">
                          {formatMinor(p.amount_minor, detail.currency)}
                        </span>
                        <span className="text-ink/55">
                          {' '}
                          · {p.method.replace('_', ' ')}
                          {p.reference ? ` · ${p.reference}` : ''}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                          PAYMENT_STATUS_BADGE[p.status] ?? 'bg-ink/5 text-ink/60 border-ink/15'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-ink/10">
              <div className="flex flex-wrap items-center gap-2">
                {detail.status === 'draft' && (
                  <button
                    type="button"
                    disabled={busyId === detail.id}
                    onClick={() => void handleIssue(detail.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ink text-canvas text-[12.5px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
                  >
                    <Send size={13} />
                    <span>Issue to Client</span>
                  </button>
                )}
                {detail.status === 'issued' && detail.due_minor > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detail;
                      setDetail(null);
                      openRecordPayment(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gold text-ink text-[12.5px] font-semibold hover:bg-gold/85 transition-colors cursor-pointer"
                  >
                    <CreditCard size={13} />
                    <span>Record Payment</span>
                  </button>
                )}
                {detail.status !== 'draft' && (
                  <a
                    href={creatorBillingApi.invoicePdfUrl(detail.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-ink/15 text-[12.5px] font-medium text-ink hover:border-gold transition-colors"
                  >
                    <Download size={13} className="text-gold-deep" />
                    <span>Download PDF</span>
                  </a>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="px-4 py-2 rounded-lg border border-ink/15 text-[12.5px] font-medium text-ink/70 hover:text-ink cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

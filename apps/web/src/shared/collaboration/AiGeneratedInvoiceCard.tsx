import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  ApiError,
  apiUrl,
  collaborationApi,
  type AiGeneratedInvoiceApiDto,
} from '@cabmora/api-client';
import { formatMinor } from '@cabmora/ui';

interface AiGeneratedInvoiceCardProps {
  invoice: AiGeneratedInvoiceApiDto;
  creatorLogoUrl?: string | null;
  creatorName?: string;
  onShared?: (updated: AiGeneratedInvoiceApiDto) => void;
}

export function AiGeneratedInvoiceCard({
  invoice: initialInvoice,
  creatorLogoUrl,
  creatorName = 'Cabmora Studio',
  onShared,
}: AiGeneratedInvoiceCardProps) {
  const [invoice, setInvoice] = useState(initialInvoice);
  const [sharing, setSharing] = useState(false);
  const [keptAsDraft, setKeptAsDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isShared =
    invoice.shared_with_client ||
    invoice.invoice_status === 'issued' ||
    invoice.status === 'Issued' ||
    invoice.status === 'Paid';

  const currency = invoice.currency || 'GBP';
  const totalMinor =
    invoice.total_minor && invoice.total_minor > 0
      ? invoice.total_minor
      : Math.round(invoice.amount * 100);

  const pdfHref = invoice.pdf_url
    ? invoice.pdf_url.startsWith('/api/v1/')
      ? apiUrl(invoice.pdf_url.slice('/api/v1'.length))
      : invoice.pdf_url
    : apiUrl(`/admin/invoices/${encodeURIComponent(invoice.id)}/pdf`);

  const downloadPdfHref = `${pdfHref}${pdfHref.includes('?') ? '&' : '?'}save=true`;

  const initials = creatorName
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleShareWithClient = async () => {
    setSharing(true);
    setError(null);
    try {
      const updated = await collaborationApi.shareAiInvoiceToClient(invoice.id);
      setInvoice(updated);
      onShared?.(updated);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not share invoice right now. Please try again.',
      );
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="mt-3 rounded-2xl overflow-hidden border border-ink/15 bg-white shadow-sm">
      {/* Branded Deep Forest Masthead mirroring the PDF */}
      <div className="bg-[#0B1F1A] text-white px-4 py-3.5 border-b-2 border-gold flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {creatorLogoUrl ? (
            <img
              src={creatorLogoUrl}
              alt={creatorName}
              className="w-10 h-10 rounded-lg object-cover border border-gold/70 shrink-0 bg-white"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#153129] border border-gold text-gold font-serif text-[14px] font-bold flex items-center justify-center shrink-0">
              {initials || 'CM'}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-serif text-[15px] font-semibold truncate">{creatorName}</div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-gold truncate">
              Professional Studio Invoice
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[11px] font-semibold tracking-wider text-gold">
            {invoice.number || 'DRAFT'}
          </div>
          <span
            className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider ${
              isShared ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
            }`}
          >
            {isShared ? 'Issued & Shared' : 'Draft Preview'}
          </span>
        </div>
      </div>

      {/* Invoice Body */}
      <div className="p-4 space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px] bg-canvas/70 border border-ink/8 rounded-xl p-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.14em] text-ink/45 font-semibold">
              Bill To
            </div>
            <div className="font-semibold text-ink mt-0.5">{invoice.client}</div>
            {invoice.client_email && (
              <div className="text-ink/55 text-[11.5px] truncate">{invoice.client_email}</div>
            )}
          </div>
          <div className="sm:text-right">
            <div className="text-[10px] uppercase tracking-[0.14em] text-ink/45 font-semibold">
              Project &amp; Due Date
            </div>
            <div className="font-semibold text-ink mt-0.5">{invoice.project}</div>
            <div className="text-ink/55 text-[11.5px]">Due {invoice.due}</div>
          </div>
        </div>

        {invoice.line_items.length > 0 && (
          <div className="border border-ink/10 rounded-xl overflow-hidden">
            <div className="bg-ink/5 px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] font-semibold text-ink/55 flex items-center justify-between">
              <span>Description</span>
              <span>Amount</span>
            </div>
            <div className="divide-y divide-ink/8">
              {invoice.line_items.map((item) => (
                <div
                  key={item.id}
                  className="px-3 py-2 text-[12.5px] flex items-center justify-between gap-3"
                >
                  <span className="text-ink/85">
                    {item.description}
                    {item.quantity > 1 ? ` × ${item.quantity}` : ''}
                  </span>
                  <span className="font-semibold text-ink tabular-nums shrink-0">
                    {formatMinor(Math.round(item.unit_price * item.quantity * 100), currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#0B1F1A] text-white">
          <span className="text-[11px] uppercase tracking-[0.16em] font-semibold text-gold">
            Balance Due
          </span>
          <span className="font-serif text-[19px] font-semibold tabular-nums">
            {formatMinor(totalMinor, currency)}
          </span>
        </div>

        {/* PDF Preview & Download Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={pdfHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-ink/15 bg-canvas hover:border-gold text-[12px] font-semibold text-ink transition-colors"
          >
            <ExternalLink size={13} className="text-gold-deep" />
            <span>Preview Branded PDF</span>
          </a>
          <a
            href={downloadPdfHref}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-ink/15 bg-white hover:border-gold text-[12px] font-semibold text-ink transition-colors"
          >
            <Download size={13} className="text-gold-deep" />
            <span>Download PDF</span>
          </a>
        </div>

        {/* Interactive "Share with Client?" Confirmation Banner */}
        {isShared ? (
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12.5px] flex items-center gap-2">
            <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
            <span>
              Issued as <strong>{invoice.number}</strong> and shared with{' '}
              <strong>{invoice.client}</strong> in their Client Portal &amp; Messages.
            </span>
          </div>
        ) : keptAsDraft ? (
          <div className="px-3.5 py-2 rounded-xl bg-canvas border border-ink/10 text-ink/65 text-[12px] flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <FileText size={13} className="text-gold-deep" />
              Saved as draft under Project Payments.
            </span>
            <button
              type="button"
              onClick={() => setKeptAsDraft(false)}
              className="text-gold-deep font-semibold hover:underline cursor-pointer"
            >
              Share now
            </button>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-gold/12 border border-gold/35 space-y-2.5">
            <div className="flex items-start gap-2 text-[12.5px] text-ink">
              <Sparkles size={14} className="text-gold-deep shrink-0 mt-0.5" />
              <span>
                Would you like to <strong>issue &amp; share</strong> this invoice with{' '}
                <strong>{invoice.client}</strong>
                {invoice.client_email ? ` (${invoice.client_email})` : ''}?
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={sharing}
                onClick={() => void handleShareWithClient()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ink text-canvas text-[12px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Send size={13} />
                <span>{sharing ? 'Sharing…' : `Yes, Share with ${invoice.client.split(' ')[0]}`}</span>
              </button>
              <button
                type="button"
                disabled={sharing}
                onClick={() => setKeptAsDraft(true)}
                className="px-3.5 py-2 rounded-lg border border-ink/15 bg-white text-[12px] font-medium text-ink/70 hover:text-ink cursor-pointer"
              >
                Keep as Draft
              </button>
            </div>
          </div>
        )}

        {error && <p className="text-[12px] text-red-600">{error}</p>}
      </div>
    </div>
  );
}

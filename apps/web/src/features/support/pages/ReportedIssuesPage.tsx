import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  CircleDot,
  Clock,
  Copy,
  LifeBuoy,
  Send,
  XCircle,
} from 'lucide-react';
import { ApiError, supportApi, type Issue, type IssueStatus } from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { ClientPortalShell } from '@/features/client/components/ClientPortalShell';

const ISSUE_CATEGORIES = [
  'General Complaint',
  'Technical / Bug',
  'Billing & Payments',
  'Gallery & Media Delivery',
  'Calls & Messaging',
  'Account & Access',
  'Other',
];

const STATUS_META: Record<
  IssueStatus,
  { label: string; badgeClass: string; icon: typeof CircleDot }
> = {
  open: {
    label: 'Pending',
    badgeClass: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
    icon: CircleDot,
  },
  in_progress: {
    label: 'Under Review',
    badgeClass: 'bg-blue-500/15 text-blue-700 border-blue-500/30',
    icon: Clock,
  },
  resolved: {
    label: 'Resolved',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
    icon: CheckCircle2,
  },
  closed: {
    label: 'Closed',
    badgeClass: 'bg-ink/10 text-ink/70 border-ink/20',
    icon: XCircle,
  },
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ReportedIssuesPage() {
  const { pathname } = useLocation();
  const isClientRoute = pathname.startsWith('/client');

  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | IssueStatus>('all');

  // Complaint Form State
  const [category, setCategory] = useState('General Complaint');
  const [summary, setSummary] = useState('');
  const [detail, setDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [latestCreated, setLatestCreated] = useState<Issue | null>(null);
  const [copiedRef, setCopiedRef] = useState<string | null>(null);

  const loadIssues = useCallback(async () => {
    try {
      const rows = await supportApi.listMyIssues();
      setIssues(rows);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not load your reported issues right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIssues();
  }, [loadIssues]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!summary.trim() || !detail.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await supportApi.reportIssue({
        category,
        summary: summary.trim(),
        detail: detail.trim(),
        page_path: pathname,
      });
      setLatestCreated(created);
      setSummary('');
      setDetail('');
      setIssues((prev) => [created, ...prev]);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not submit your complaint. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = (ref: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(ref);
    }
    setCopiedRef(ref);
    window.setTimeout(() => setCopiedRef(null), 2000);
  };

  const filteredIssues =
    statusFilter === 'all' ? issues : issues.filter((i) => i.status === statusFilter);

  const body = (
    <div className="max-w-[1160px] w-full mx-auto space-y-6">
      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-[13px]"
        >
          {error}
        </div>
      )}

      {/* Confirmation Banner with Generated Reference Number */}
      {latestCreated && (
        <div className="p-5 rounded-2xl bg-forest text-canvas border border-gold/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-gold font-bold">
              <CheckCircle2 size={14} />
              <span>Complaint Logged for Review</span>
            </div>
            <div className="text-[15px] font-semibold text-white">
              Your issue has been submitted under reference{' '}
              <span className="font-mono text-gold">{latestCreated.reference_number}</span>
            </div>
            <p className="text-[12.5px] text-canvas/75">
              Our Cabmora Flow support team has received your report. Track its progress below from{' '}
              <strong>Pending</strong> to <strong>Under Review</strong>, <strong>Resolved</strong>,
              and <strong>Closed</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleCopyRef(latestCreated.reference_number)}
            className="px-4 py-2 rounded-xl bg-gold text-ink hover:bg-gold-dark text-[12px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-auto"
          >
            {copiedRef === latestCreated.reference_number ? (
              <>
                <Check size={14} />
                <span>Reference Copied</span>
              </>
            ) : (
              <>
                <Copy size={14} />
                <span>Copy {latestCreated.reference_number}</span>
              </>
            )}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Lodge a Complaint / Report an Issue Form */}
        <section className="lg:col-span-5 bg-white border border-ink/10 rounded-2xl p-6 space-y-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.16em] text-gold-deep font-semibold">
              Support &amp; Complaints
            </div>
            <h2 className="font-serif text-[22px] text-ink mt-0.5">Report an Issue</h2>
            <p className="text-[12.5px] text-ink/60 mt-1">
              Lodge a complaint or report any problem you experienced on Cabmora Flow. You will
              receive a unique reference number immediately.
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                Issue Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
              >
                {ISSUE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                Subject / Summary
              </label>
              <input
                type="text"
                required
                maxLength={200}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Brief summary of the issue or complaint"
                className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
              />
            </div>

            <div>
              <label className="block text-[11.5px] uppercase tracking-[0.14em] text-ink/60 font-semibold mb-1.5">
                Describe the Issue
              </label>
              <textarea
                rows={5}
                required
                maxLength={4000}
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                placeholder="Provide full details of what happened, which project or feature was affected, and how we can help resolve it…"
                className="w-full bg-canvas border border-ink/15 rounded-xl px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-gold"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !summary.trim() || !detail.trim()}
              className="w-full py-3 px-4 rounded-xl bg-ink text-canvas hover:bg-gold hover:text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Send size={14} />
              <span>{submitting ? 'Submitting Report…' : 'Submit Report for Review'}</span>
            </button>
          </form>
        </section>

        {/* Right: Track Status of Reported Issues */}
        <section className="lg:col-span-7 bg-white border border-ink/10 rounded-2xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-[22px] text-ink">Your Reported Issues</h2>
              <p className="text-[12.5px] text-ink/60">
                Track reference numbers and live status updates from our support team
              </p>
            </div>
            <span className="text-[12px] font-semibold text-ink/65">
              {issues.length} {issues.length === 1 ? 'report' : 'reports'}
            </span>
          </div>

          {/* Status Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'open', label: 'Pending' },
                { id: 'in_progress', label: 'Under Review' },
                { id: 'resolved', label: 'Resolved' },
                { id: 'closed', label: 'Closed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-ink text-canvas'
                    : 'bg-canvas border border-ink/10 text-ink/65 hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 text-center text-[13px] text-ink/50">
              Loading your reported issues…
            </div>
          ) : filteredIssues.length === 0 ? (
            <div className="py-12 px-4 text-center rounded-xl bg-canvas border border-ink/10 space-y-2">
              <LifeBuoy size={26} className="mx-auto text-ink/30" />
              <p className="text-[13.5px] font-medium text-ink/70">
                {statusFilter === 'all'
                  ? 'You have not reported any issues yet.'
                  : `No reports currently marked as ${STATUS_META[statusFilter].label}.`}
              </p>
              <p className="text-[12px] text-ink/50">
                Use the form on the left whenever you need to lodge a complaint or request review.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredIssues.map((issue) => {
                const meta = STATUS_META[issue.status] ?? STATUS_META.open;
                const StatusIcon = meta.icon;
                return (
                  <article
                    key={issue.id}
                    className="p-4 rounded-xl bg-canvas border border-ink/10 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleCopyRef(issue.reference_number)}
                            title="Copy reference number"
                            className="inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-ink/8 text-ink hover:bg-gold/25 cursor-pointer"
                          >
                            <span>{issue.reference_number}</span>
                            {copiedRef === issue.reference_number ? (
                              <Check size={10} className="text-emerald-600" />
                            ) : (
                              <Copy size={10} className="opacity-60" />
                            )}
                          </button>
                          <span className="text-[11px] px-2 py-0.5 rounded bg-gold/15 text-ink/80 font-medium">
                            {issue.category || 'General'}
                          </span>
                        </div>
                        <h3 className="font-serif text-[17px] text-ink leading-snug">
                          {issue.summary}
                        </h3>
                      </div>

                      <span
                        className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        <StatusIcon size={12} />
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    <p className="text-[13px] text-ink/75 whitespace-pre-line leading-relaxed">
                      {issue.detail}
                    </p>

                    {issue.resolution && (
                      <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[12.5px] text-ink">
                        <strong className="text-emerald-700">Support Update:</strong>{' '}
                        {issue.resolution}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-ink/50">
                      <span>Submitted: {formatDateTime(issue.created_at)}</span>
                      {issue.resolved_at && (
                        <span>Updated: {formatDateTime(issue.resolved_at)}</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );

  if (isClientRoute) {
    return (
      <ClientPortalShell
        title="Reported Issues"
        subtitle="Lodge a complaint, receive a reference number, and track its review status."
      >
        {body}
      </ClientPortalShell>
    );
  }

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Reported Issues"
            subtitle="Lodge complaints or technical reports, receive a reference number, and track resolution status."
            icon={LifeBuoy}
            onToggleSidebar={toggleSidebar}
          >
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="p-4 sm:p-6 lg:p-8 flex-1 overflow-y-auto">{body}</main>
        </>
      )}
    </PortalShell>
  );
}

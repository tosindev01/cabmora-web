import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, Inbox, Plus, Search, UserX } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ApiError,
  creatorEnquiriesApi,
  type CreatorEnquiry,
  type CreatorEnquiryStatus,
} from '@cabmora/api-client';
import { Modal, Select } from '@cabmora/ui';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useAuth } from '@/shared/auth';
import { SendInquiryForm } from '@/shared/enquiry';
import {
  ENQUIRY_STATUS_LABEL,
  ENQUIRY_STATUS_PILL,
  formatEnquiryDate,
  nameCase,
} from '@/features/projects/data/enquiryDisplay';

type StatusFilter = 'All' | CreatorEnquiryStatus;

const PAGE_SIZE = 20;

/**
 * Creator Dashboard — Client Bookings / Enquiries lead pipeline.
 *
 * Mirrors the Administrator Enquiry Management screen, status rules, filters,
 * pagination, and row-level operations via `/api/v1/creators/me/enquiries`.
 */
export default function ClientBookingsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [items, setItems] = useState<CreatorEnquiry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await creatorEnquiriesApi.listEnquiries({
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        status: statusFilter === 'All' ? undefined : statusFilter,
        q: debouncedQuery || undefined,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setItems([]);
      setTotal(0);
      setError(err instanceof ApiError ? err.message : 'Could not load client bookings.');
    }
  }, [page, statusFilter, debouncedQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (id: string, nextStatus: CreatorEnquiryStatus) => {
    setError(null);
    try {
      const updated = await creatorEnquiriesApi.updateEnquiry(id, { status: nextStatus });
      setItems((prev) => (prev ? prev.map((e) => (e.id === id ? updated : e)) : prev));
      if (statusFilter !== 'All') void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update that enquiry.');
    }
  };

  const rows = items ?? [];
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstShown = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const lastShown = page * PAGE_SIZE + rows.length;
  const unassigned = rows.filter((e) => !e.assigned_to).length;

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Client Bookings"
            subtitle="Work leads from first contact through to a booked project."
            icon={CalendarCheck}
            onToggleSidebar={toggleSidebar}
          >
            <PortalBell />
            <PortalAvatar
              src={
                user?.avatar_url ||
                'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop'
              }
            />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1320px] mx-auto space-y-6">
              <div className="border-b border-ink/10 pb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="w-6 h-px bg-gold" />
                    <span className="text-[11.5px] tracking-[0.3em] uppercase text-gold font-medium">
                      Studio Pipeline
                    </span>
                  </div>
                  <h1 className="font-serif text-[32px] leading-tight text-ink">Enquiries</h1>
                  <p className="text-ink/55 text-[15.5px] font-light mt-1">
                    Work leads from first contact through to a booked project.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInquiryModalOpen(true)}
                  className="bg-ink text-canvas px-5 py-2.5 rounded-lg text-[12px] tracking-[0.14em] uppercase font-semibold hover:bg-gold hover:text-ink transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Send an Inquiry</span>
                </button>
              </div>

              {error && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-800 px-5 py-3 rounded-xl text-[14.5px]"
                >
                  {error}
                </div>
              )}

              {unassigned > 0 && (
                <div className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-3 rounded-xl text-[14.5px] flex items-center gap-2">
                  <UserX size={16} className="flex-shrink-0" />
                  {unassigned}{' '}
                  {unassigned === 1
                    ? 'enquiry on this page has'
                    : 'enquiries on this page have'}{' '}
                  nobody assigned.
                </div>
              )}

              <div className="bg-white border border-ink/10 p-4 rounded-xl shadow-xs space-y-4 md:space-y-0 md:flex md:items-center md:justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search
                    size={18}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40"
                  />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search by name, email or event..."
                    aria-label="Search enquiries"
                    className="w-full bg-canvas border border-ink/15 pl-10 pr-4 py-2.5 text-[14.5px] outline-none focus:border-gold focus:ring-1 focus:ring-gold/30 transition-all rounded-lg"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="creator-enquiry-status-filter"
                    className="text-[12.5px] uppercase tracking-[0.1em] font-bold text-ink/50"
                  >
                    Status
                  </label>
                  <Select
                    id="creator-enquiry-status-filter"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as StatusFilter);
                      setPage(0);
                    }}
                    className="bg-canvas border border-ink/15 pl-3 pr-9 py-2 text-[13.5px] font-medium outline-none focus:border-gold rounded-lg min-w-[170px]"
                  >
                    <option value="All">All statuses</option>
                    {(Object.keys(ENQUIRY_STATUS_LABEL) as CreatorEnquiryStatus[]).map((status) => (
                      <option key={status} value={status}>
                        {ENQUIRY_STATUS_LABEL[status]}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="bg-white border border-ink/10 rounded-xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[14.5px] table-fixed min-w-[880px]">
                    <colgroup>
                      <col className="w-[28%]" />
                      <col className="w-[20%]" />
                      <col className="w-[18%]" />
                      <col className="w-[16%]" />
                      <col className="w-[18%]" />
                    </colgroup>
                    <thead>
                      <tr className="bg-canvas border-b border-ink/10 text-ink/60 uppercase tracking-[0.08em] text-[11.5px] font-bold">
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Event</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Assigned</th>
                        <th className="py-3 px-4">Received</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/5">
                      {items === null ? (
                        <tr>
                          <td colSpan={5} className="text-center py-12 text-ink/50 text-[15.5px]">
                            Loading enquiries…
                          </td>
                        </tr>
                      ) : rows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-12 text-ink/50 text-[15.5px]">
                            <Inbox size={24} className="mx-auto mb-3 opacity-40" />
                            No enquiries match these filters.
                          </td>
                        </tr>
                      ) : (
                        rows.map((enquiry) => (
                          <tr
                            key={enquiry.id}
                            onClick={(e) => {
                              if (
                                (e.target as HTMLElement).closest(
                                  'button, select, a, [data-no-row-nav]',
                                )
                              ) {
                                return;
                              }
                              navigate(`/bookings/${enquiry.id}`);
                            }}
                            className="hover:bg-canvas/60 transition-colors cursor-pointer"
                          >
                            <td className="py-3 px-4">
                              <div className="min-w-0">
                                <Link
                                  to={`/bookings/${enquiry.id}`}
                                  className="font-semibold text-ink truncate block hover:text-gold transition-colors"
                                >
                                  {nameCase(enquiry.full_name)}
                                </Link>
                                <div className="text-[12.5px] text-ink/50 truncate">
                                  {enquiry.email}
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-4 min-w-0">
                              <div className="truncate text-ink/80">{enquiry.event_type}</div>
                              <div className="text-[12.5px] text-ink/45">
                                {formatEnquiryDate(enquiry.event_date)}
                              </div>
                            </td>

                            <td className="py-3 px-4" data-no-row-nav>
                              {enquiry.allowed_next_statuses.length === 0 ? (
                                <span
                                  className={`inline-block px-2.5 py-1 rounded-full text-[11.5px] font-bold uppercase tracking-[0.06em] whitespace-nowrap ${ENQUIRY_STATUS_PILL[enquiry.status]}`}
                                >
                                  {ENQUIRY_STATUS_LABEL[enquiry.status]}
                                </span>
                              ) : (
                                <Select
                                  aria-label={`Status for ${nameCase(enquiry.full_name)}`}
                                  value={enquiry.status}
                                  onChange={(e) =>
                                    void setStatus(
                                      enquiry.id,
                                      e.target.value as CreatorEnquiryStatus,
                                    )
                                  }
                                  chevronInset="sm"
                                  className={`pl-2.5 pr-7 py-1 rounded-full text-[11.5px] font-bold uppercase tracking-[0.06em] outline-none w-full ${ENQUIRY_STATUS_PILL[enquiry.status]}`}
                                >
                                  <option value={enquiry.status}>
                                    {ENQUIRY_STATUS_LABEL[enquiry.status]}
                                  </option>
                                  {enquiry.allowed_next_statuses.map((status) => (
                                    <option key={status} value={status}>
                                      {ENQUIRY_STATUS_LABEL[status]}
                                    </option>
                                  ))}
                                </Select>
                              )}
                            </td>

                            <td className="py-3 px-4 min-w-0">
                              {enquiry.assigned_to_name ? (
                                <span className="truncate block text-ink/80">
                                  {enquiry.assigned_to_name}
                                </span>
                              ) : (
                                <span className="text-ink/35 italic">Unassigned</span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-ink/60 whitespace-nowrap">
                              {formatEnquiryDate(enquiry.created_at)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-ink/10 px-4 py-3">
                  <p className="text-[13.5px] text-ink/60 tabular-nums">
                    {total === 0
                      ? 'No enquiries'
                      : `Showing ${firstShown}–${lastShown} of ${total}`}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPage(Math.max(0, page - 1))}
                      disabled={page === 0}
                      aria-label="Previous page"
                      className="p-1.5 rounded border border-ink/15 text-ink/70 hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="text-[13.5px] text-ink/70 tabular-nums">
                      Page {page + 1} of {pageCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage(Math.min(pageCount - 1, page + 1))}
                      disabled={page + 1 >= pageCount}
                      aria-label="Next page"
                      className="p-1.5 rounded border border-ink/15 text-ink/70 hover:bg-canvas disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </main>

          <Modal
            open={inquiryModalOpen}
            onOpenChange={setInquiryModalOpen}
            title="Send an Inquiry"
            description="Log a new client booking inquiry directly into your studio pipeline."
            size="lg"
          >
            <SendInquiryForm
              tone="light"
              idPrefix="dashboard-inquiry"
              bare
              hideHeading
              onSubmitted={() => {
                void load();
              }}
            />
          </Modal>
        </>
      )}
    </PortalShell>
  );
}

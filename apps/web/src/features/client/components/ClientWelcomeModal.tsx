import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  FolderOpen,
  Images,
  CheckSquare,
  PhoneIncoming,
  ArrowRight,
  X,
  MapPin,
  Clock,
  AlertTriangle,
  Bot,
} from 'lucide-react';
import { Modal } from '@cabmora/ui';
import type { ClientBriefingDto } from '@cabmora/api-client';
import { ClientAiAssistantPanel } from '@/features/client/components/ClientAiAssistantPanel';
import { formatLiveCountdown } from '@/shared/collaboration/studioWorkspaceStore';
import { useDashboardTheme } from '@/shared/portal/theme';

interface ClientWelcomeModalProps {
  briefing: ClientBriefingDto;
  open: boolean;
  onClose: () => void;
}

export function ClientWelcomeModal({ briefing, open, onClose }: ClientWelcomeModalProps) {
  const [theme] = useDashboardTheme();
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<'overview' | 'chat'>('overview');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  if (!open) return null;

  const hasActiveProject = briefing.active_projects_count > 0;
  const remainingHours = briefing.deadline_iso
    ? Math.max(0, (new Date(briefing.deadline_iso).getTime() - Date.now()) / 3600000)
    : 0;
  const countdown = formatLiveCountdown(remainingHours, tick);

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="xl"
      tone={isDark ? 'dark' : 'light'}
      chrome="none"
      title="Client AI Concierge Daily Briefing"
    >
      <div
        className={`rounded-3xl overflow-hidden shadow-2xl max-w-4xl w-full max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col border ${
          isDark
            ? 'bg-forest border-gold/30 text-canvas'
            : 'bg-white border-ink/15 text-ink'
        }`}
      >
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {/* Header */}
        <div
          className={`p-5 sm:p-7 border-b space-y-4 ${
            isDark
              ? 'bg-gradient-to-br from-forest-dark via-forest to-forest-light border-canvas/10'
              : 'bg-gradient-to-br from-[#F8F6F0] via-white to-[#F4F1E8] border-ink/10'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-[0.14em] ${
                  isDark
                    ? 'bg-gold/15 border-gold/30 text-gold'
                    : 'bg-gold/15 border-gold/40 text-gold-deep'
                }`}
              >
                <Sparkles size={13} /> Client AI Concierge • Live Project Delivery & Countdown
              </span>
              <h2
                className={`font-serif text-[22px] sm:text-[26px] font-bold leading-snug ${
                  isDark ? 'text-white' : 'text-ink'
                }`}
              >
                {briefing.headline}
              </h2>
              <p
                className={`text-[13px] leading-relaxed ${
                  isDark ? 'text-canvas/75' : 'text-ink/65'
                }`}
              >
                {briefing.summary_text}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close client welcome briefing"
              className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
                isDark
                  ? 'text-canvas/50 hover:text-white hover:bg-canvas/10'
                  : 'text-ink/45 hover:text-ink hover:bg-ink/5'
              }`}
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`px-3.5 py-1.5 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-gold text-ink'
                  : isDark
                    ? 'bg-forest-dark/70 text-canvas/75 hover:text-white border border-canvas/10'
                    : 'bg-white text-ink/70 hover:text-ink border border-ink/15'
              }`}
            >
              <Sparkles size={13} />
              <span>Project Countdown, Venue Distance & Deliverables</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`px-3.5 py-1.5 rounded-xl text-[12px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-gold text-ink'
                  : isDark
                    ? 'bg-forest-dark/70 text-canvas/75 hover:text-white border border-canvas/10'
                    : 'bg-white text-ink/70 hover:text-ink border border-ink/15'
              }`}
            >
              <Bot size={13} />
              <span>Chat with Client AI Concierge</span>
            </button>
          </div>
        </div>

        {/* 4 Interactive Client Metric Cards with Mouse Pointer Hover */}
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 gap-px border-b ${
            isDark ? 'bg-canvas/10 border-canvas/10' : 'bg-ink/10 border-ink/10'
          }`}
        >
          {[
            {
              label: 'Active Projects',
              value: briefing.active_projects_count,
              icon: FolderOpen,
              to: '/client/projects',
            },
            {
              label: 'Photos Ready',
              value: briefing.photos_ready_count,
              icon: Images,
              to: '/client/media',
            },
            {
              label: 'Pending Approvals',
              value: briefing.pending_approvals_count,
              icon: CheckSquare,
              to: '/client/projects?show=review',
            },
            {
              label: 'Upcoming Calls',
              value: briefing.upcoming_calls_count,
              icon: PhoneIncoming,
              to: '/client/messages',
            },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <Link
                key={stat.label}
                to={stat.to}
                onClick={onClose}
                className={`hover:-translate-y-0.5 hover:shadow-lg p-4 text-center space-y-1 cursor-pointer transition-all duration-200 group border-b-2 border-transparent hover:border-gold ${
                  isDark
                    ? 'bg-forest-dark hover:bg-forest-light/80'
                    : 'bg-[#FAF9F6] hover:bg-[#F2EFE8]'
                }`}
              >
                <Icon
                  size={16}
                  className={`${
                    isDark ? 'text-gold' : 'text-gold-deep'
                  } mx-auto group-hover:scale-110 transition-transform`}
                />
                <div
                  className={`font-serif text-[22px] font-bold transition-colors ${
                    isDark
                      ? 'text-white group-hover:text-gold'
                      : 'text-ink group-hover:text-gold-deep'
                  }`}
                >
                  {stat.value}
                </div>
                <div
                  className={`text-[10.5px] uppercase tracking-wider ${
                    isDark
                      ? 'text-canvas/60 group-hover:text-canvas/90'
                      : 'text-ink/55 group-hover:text-ink'
                  }`}
                >
                  {stat.label}
                </div>
              </Link>
            );
          })}
        </div>

        {activeTab === 'overview' ? (
          <div className="p-5 sm:p-7 space-y-5">
            {/* Project Countdown, Venue Distance & Deadline Warning Strip (live from real project) */}
            {hasActiveProject ? (
              <div
                className={`rounded-2xl border p-5 space-y-4 ${
                  isDark
                    ? 'bg-forest-dark/90 border-gold/35'
                    : 'bg-[#FAF8F2] border-gold/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div
                      className={`text-[10.5px] uppercase tracking-[0.14em] font-bold flex items-center gap-1.5 ${
                        isDark ? 'text-gold' : 'text-gold-deep'
                      }`}
                    >
                      <Clock size={13} /> Live Project Countdown &amp; Venue Logistics
                    </div>
                    <h3
                      className={`font-serif text-[19px] font-bold mt-0.5 ${
                        isDark ? 'text-white' : 'text-ink'
                      }`}
                    >
                      {briefing.next_project_title}
                    </h3>
                    {briefing.next_project_venue && briefing.next_project_venue !== 'TBD' && (
                      <div
                        className={`text-[12px] flex items-center gap-1.5 mt-0.5 ${
                          isDark ? 'text-canvas/75' : 'text-ink/70'
                        }`}
                      >
                        <MapPin
                          size={13}
                          className={isDark ? 'text-gold shrink-0' : 'text-gold-deep shrink-0'}
                        />
                        <span>
                          {briefing.next_project_venue}
                          {briefing.venue_distance_km > 0 && (
                            <>
                              {' '}•{' '}
                              <strong
                                className={isDark ? 'text-emerald-400' : 'text-emerald-700'}
                              >
                                {briefing.venue_distance_km} km to reach venue
                              </strong>
                              {briefing.venue_travel_time ? ` (${briefing.venue_travel_time})` : ''}
                            </>
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Live Ticking Countdown */}
                  {briefing.deadline_iso && (
                    <div className="flex items-center gap-2">
                      {[
                        { label: 'Days', val: countdown.days },
                        { label: 'Hrs', val: countdown.hours },
                        { label: 'Mins', val: countdown.mins },
                        { label: 'Secs', val: countdown.secs },
                      ].map((unit) => (
                        <div
                          key={unit.label}
                          className={`px-3 py-2 rounded-xl border text-center min-w-[54px] ${
                            isDark
                              ? 'bg-forest border-gold/40'
                              : 'bg-white border-gold/40 shadow-xs'
                          }`}
                        >
                          <div
                            className={`font-mono text-[18px] font-bold leading-none ${
                              isDark ? 'text-gold' : 'text-gold-deep'
                            }`}
                          >
                            {unit.val}
                          </div>
                          <div
                            className={`text-[9px] uppercase tracking-wider mt-1 ${
                              isDark ? 'text-canvas/55' : 'text-ink/55'
                            }`}
                          >
                            {unit.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {briefing.deadline_warning && (
                  <div
                    className={`p-3 rounded-xl border text-[12px] flex items-center gap-2.5 ${
                      isDark
                        ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    <AlertTriangle
                      size={16}
                      className={isDark ? 'text-rose-400 shrink-0' : 'text-rose-600 shrink-0'}
                    />
                    <span className="font-medium">{briefing.deadline_warning}</span>
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`rounded-2xl border p-5 text-center space-y-2 ${
                  isDark
                    ? 'bg-forest-dark/70 border-canvas/10'
                    : 'bg-[#FAF9F6] border-ink/10'
                }`}
              >
                <p
                  className={`text-[14px] font-semibold ${isDark ? 'text-white' : 'text-ink'}`}
                >
                  No active projects yet.
                </p>
                <p className={`text-[12.5px] ${isDark ? 'text-canvas/65' : 'text-ink/60'}`}>
                  Send an inquiry and once your booking is confirmed, your live shoot countdown,
                  venue distance, weather, and gallery deliveries will appear here.
                </p>
              </div>
            )}

            {/* Client Priority Action Items */}
            <div className="space-y-2.5">
              <div
                className={`text-[11px] uppercase tracking-[0.14em] font-bold ${
                  isDark ? 'text-gold' : 'text-gold-deep'
                }`}
              >
                Items Waiting on Your Review
              </div>
              <div className="space-y-2">
                {briefing.action_items.map((item, idx) => (
                  <Link
                    key={idx}
                    to={item.url}
                    onClick={onClose}
                    className={`p-3.5 rounded-2xl border hover:border-gold hover:-translate-y-0.5 hover:shadow-lg flex items-center justify-between gap-4 transition-all duration-200 group cursor-pointer ${
                      isDark
                        ? 'bg-forest-light/50 hover:bg-forest-light border-canvas/10'
                        : 'bg-[#FAF9F6] hover:bg-[#F2EFE8] border-ink/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-[13.5px] font-semibold transition-colors ${
                          isDark
                            ? 'text-white group-hover:text-gold'
                            : 'text-ink group-hover:text-gold-deep'
                        }`}
                      >
                        {item.title}
                      </div>
                      <div
                        className={`text-[12px] truncate mt-0.5 ${
                          isDark ? 'text-canvas/65' : 'text-ink/60'
                        }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                    <ArrowRight
                      size={15}
                      className={`shrink-0 ${
                        isDark
                          ? 'text-canvas/40 group-hover:text-gold'
                          : 'text-ink/40 group-hover:text-gold-deep'
                      }`}
                    />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6">
            <ClientAiAssistantPanel briefing={briefing} compact />
          </div>
        )}
        </div>

        {/* Footer */}
        <div
          className={`shrink-0 px-5 sm:px-8 py-3.5 sm:py-4 border-t flex flex-wrap items-center justify-between gap-3 ${
            isDark
              ? 'bg-forest-dark border-canvas/10'
              : 'bg-[#FAF9F6] border-ink/10'
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`text-[12.5px] transition-colors cursor-pointer ${
              isDark ? 'text-canvas/60 hover:text-white' : 'text-ink/60 hover:text-ink'
            }`}
          >
            Dismiss for now
          </button>
          <div className="flex items-center gap-3">
            <Link
              to="/client/community"
              onClick={onClose}
              className={`px-4 py-2.5 rounded-xl border text-[12.5px] font-medium ${
                isDark
                  ? 'border-gold/40 text-gold hover:bg-gold/15'
                  : 'border-gold/50 bg-white text-gold-deep hover:bg-gold/15'
              }`}
            >
              Explore Creator Community
            </Link>
            <Link
              to="/client/projects"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-gold text-ink text-[12.5px] font-semibold hover:bg-gold-dark flex items-center gap-2 shadow-lg"
            >
              <span>Open My Gallery</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}

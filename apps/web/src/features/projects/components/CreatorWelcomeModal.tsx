import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  CloudSun,
  FolderKanban,
  MessageSquare,
  PhoneIncoming,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { Modal } from '@cabmora/ui';
import { collaborationApi, type CreatorBriefingDto } from '@cabmora/api-client';
import { CreatorAiAssistantPanel } from '@/features/projects/components/CreatorAiAssistantPanel';
import { useDashboardTheme } from '@/shared/portal/theme';

const DISMISSED_BRIEF_MESSAGES_KEY = 'cabmora_brief_dismissed_message_ids_v1';

function loadDismissedMessageIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(DISMISSED_BRIEF_MESSAGES_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveDismissedMessageIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DISMISSED_BRIEF_MESSAGES_KEY, JSON.stringify(Array.from(ids).slice(-200)));
  } catch {
    // ignore storage quota errors
  }
}

interface CreatorWelcomeModalProps {
  briefing: CreatorBriefingDto;
  open: boolean;
  onClose: () => void;
  onMessageRead?: (projectId: string, messageId?: string) => void;
}

const KIND_STYLE: Record<string, { icon: typeof AlertCircle; badge: string; label: string }> = {
  call: {
    icon: PhoneIncoming,
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    label: 'Call Request',
  },
  revision: {
    icon: AlertCircle,
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    label: 'Revision',
  },
  deadline: {
    icon: CalendarClock,
    badge: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    label: 'Deadline',
  },
  task: {
    icon: CheckSquare,
    badge: 'bg-gold/15 text-gold border-gold/30',
    label: 'Task',
  },
  comment: {
    icon: MessageSquare,
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    label: 'Message',
  },
  client: {
    icon: UserPlus,
    badge: 'bg-gold/15 text-gold border-gold/30',
    label: 'New Client',
  },
};

export function CreatorWelcomeModal({
  briefing,
  open,
  onClose,
  onMessageRead,
}: CreatorWelcomeModalProps) {
  const [theme] = useDashboardTheme();
  const isDark = theme === 'dark';
  const [showChat, setShowChat] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadDismissedMessageIds());
  const [viewedMessage, setViewedMessage] = useState<
    NonNullable<CreatorBriefingDto['pending_messages']>[number] | null
  >(null);

  // Clear inline viewed message whenever modal closes so reopening starts fresh without seen messages.
  useEffect(() => {
    if (!open) {
      setViewedMessage(null);
      setDismissedIds(loadDismissedMessageIds());
    }
  }, [open]);

  if (!open) return null;

  const weather = briefing.next_project_weather ?? null;
  const newClients = briefing.new_clients ?? [];
  const pendingMessages = briefing.pending_messages ?? [];
  const unreadMessages = pendingMessages.filter((m) => m.unread && !dismissedIds.has(m.id));

  const handleOpenRecentMessage = (
    msg: NonNullable<CreatorBriefingDto['pending_messages']>[number],
  ) => {
    // Display the clicked message now, and mark it read + dismissed so reopening the brief never shows it again.
    setViewedMessage(msg);
    const next = new Set(dismissedIds);
    next.add(msg.id);
    setDismissedIds(next);
    saveDismissedMessageIds(next);
    if (msg.project_id) {
      void collaborationApi
        .markThreadRead(msg.project_id)
        .then(() => {
          window.dispatchEvent(new Event('cabmora:messages-updated'));
        })
        .catch(() => undefined);
    }
    onMessageRead?.(msg.project_id, msg.id);
  };

  const handleActionItemClick = (item: CreatorBriefingDto['action_items'][number]) => {
    if ((item.kind === 'comment' || item.url.startsWith('/messages')) && item.project_id) {
      const next = new Set(dismissedIds);
      for (const m of pendingMessages) {
        if (m.project_id === item.project_id) next.add(m.id);
      }
      setDismissedIds(next);
      saveDismissedMessageIds(next);
      void collaborationApi
        .markThreadRead(item.project_id)
        .then(() => {
          window.dispatchEvent(new Event('cabmora:messages-updated'));
        })
        .catch(() => undefined);
      onMessageRead?.(item.project_id);
    }
    onClose();
  };

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="lg"
      tone={isDark ? 'dark' : 'light'}
      chrome="none"
      title="Creator AI Daily Briefing"
    >
      <div
        className={`rounded-3xl overflow-hidden shadow-2xl max-w-3xl w-full max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col border ${
          isDark
            ? 'bg-forest border-gold/30 text-canvas'
            : 'bg-white border-ink/15 text-ink'
        }`}
      >
        {/* Scrollable Content (Header + Metrics + Body) so mobile users can scroll everything smoothly */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {/* Header */}
        <div
          className={`p-6 sm:p-8 border-b flex items-start justify-between gap-4 ${
            isDark
              ? 'bg-gradient-to-br from-forest-dark via-forest to-forest-light border-canvas/10'
              : 'bg-gradient-to-br from-[#F8F6F0] via-white to-[#F4F1E8] border-ink/10'
          }`}
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.14em] border ${
                  isDark
                    ? 'bg-gold/15 border-gold/30 text-gold'
                    : 'bg-gold/15 border-gold/40 text-gold-deep'
                }`}
              >
                <Sparkles size={12} /> Creator AI Daily Brief
              </span>
              {weather && (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium border ${
                    isDark
                      ? 'bg-forest-dark/80 border-canvas/15 text-canvas/85'
                      : 'bg-white border-ink/10 text-ink/80 shadow-xs'
                  }`}
                >
                  <CloudSun size={13} className={isDark ? 'text-gold' : 'text-gold-deep'} />
                  <span>
                    Next Shoot ({weather.location.split(',')[0]}):{' '}
                    <strong className={isDark ? 'text-gold' : 'text-gold-deep'}>
                      {weather.temp_c}°C
                    </strong>{' '}
                    {weather.condition}
                  </span>
                </span>
              )}
            </div>

            <h2
              className={`font-serif text-[24px] sm:text-[28px] font-bold leading-snug ${
                isDark ? 'text-white' : 'text-ink'
              }`}
            >
              {briefing.headline}
            </h2>
            <p
              className={`text-[13.5px] leading-relaxed ${
                isDark ? 'text-canvas/75' : 'text-ink/65'
              }`}
            >
              {briefing.summary_text}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close welcome briefing"
            className={`p-2 rounded-xl transition-colors shrink-0 cursor-pointer ${
              isDark
                ? 'text-canvas/50 hover:text-white hover:bg-canvas/10'
                : 'text-ink/45 hover:text-ink hover:bg-ink/5'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Live 5-Column Metrics Strip */}
        <div
          className={`grid grid-cols-2 sm:grid-cols-5 gap-px border-b ${
            isDark ? 'bg-canvas/10 border-canvas/10' : 'bg-ink/10 border-ink/10'
          }`}
        >
          {[
            {
              label: 'In Progress',
              value: briefing.projects_in_progress,
              icon: FolderKanban,
              to: '/projects',
            },
            {
              label: 'Bookings',
              value: newClients.length,
              icon: UserPlus,
              to: '/bookings',
            },
            {
              label: 'Revisions',
              value: briefing.revision_requests_count,
              icon: AlertCircle,
              to: '/projects',
            },
            {
              label: 'Unread Msgs',
              value: unreadMessages.length,
              icon: MessageSquare,
              to: '/messages',
            },
            {
              label: 'Pending Calls',
              value: briefing.pending_calls_count,
              icon: PhoneIncoming,
              to: '/projects',
            },
          ].map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <Link
                key={stat.label}
                to={stat.to}
                onClick={onClose}
                className={`p-3.5 sm:p-4 text-center space-y-1 transition-colors group border-b-2 border-transparent hover:border-gold ${
                  isDark
                    ? 'bg-forest-dark hover:bg-forest-light/80'
                    : 'bg-[#FAF9F6] hover:bg-[#F2EFE8]'
                } ${idx === 4 ? 'col-span-2 sm:col-span-1' : ''}`}
              >
                <Icon
                  size={16}
                  className={isDark ? 'text-gold mx-auto' : 'text-gold-deep mx-auto'}
                />
                <div
                  className={`font-serif text-[22px] font-bold transition-colors tabular-nums ${
                    isDark
                      ? 'text-white group-hover:text-gold'
                      : 'text-ink group-hover:text-gold-deep'
                  }`}
                >
                  {stat.value}
                </div>
                <div
                  className={`text-[10.5px] uppercase tracking-wider font-medium ${
                    isDark ? 'text-canvas/60' : 'text-ink/55'
                  }`}
                >
                  {stat.label}
                </div>
              </Link>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-7 space-y-5">
          {showChat ? (
            <div className="text-ink">
              <CreatorAiAssistantPanel briefing={briefing} compact />
            </div>
          ) : (
            <>
              {weather && (
                <div
                  className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                    isDark
                      ? 'bg-forest-dark/90 border-gold/30'
                      : 'bg-[#FAF8F2] border-gold/40'
                  }`}
                >
                  <div>
                    <div
                      className={`text-[10.5px] uppercase tracking-[0.14em] font-bold flex items-center gap-1.5 ${
                        isDark ? 'text-gold' : 'text-gold-deep'
                      }`}
                    >
                      <CloudSun size={13} /> Upcoming Shoot Weather • {weather.project_title}
                    </div>
                    <p
                      className={`text-[13px] mt-1 ${
                        isDark ? 'text-canvas/85' : 'text-ink/75'
                      }`}
                    >
                      {weather.ai_lighting_note}
                    </p>
                  </div>
                  <Link
                    to={`/projects/${weather.project_id}`}
                    onClick={onClose}
                    className={`px-3.5 py-2 rounded-xl border text-[12px] font-semibold transition-colors shrink-0 ${
                      isDark
                        ? 'bg-gold/15 border-gold/35 text-gold hover:bg-gold hover:text-ink'
                        : 'bg-gold/15 border-gold/45 text-gold-deep hover:bg-gold hover:text-ink'
                    }`}
                  >
                    Open Project
                  </Link>
                </div>
              )}

              {viewedMessage && (
                <div
                  className={`rounded-2xl border p-4 space-y-2.5 ${
                    isDark
                      ? 'bg-forest-light/85 border-gold/45'
                      : 'bg-[#FAF8F2] border-gold/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        className={`text-[10.5px] uppercase tracking-[0.14em] font-bold flex items-center gap-1.5 ${
                          isDark ? 'text-gold' : 'text-gold-deep'
                        }`}
                      >
                        <CheckCircle2 size={13} /> Message Opened &amp; Marked Read
                      </div>
                      <div
                        className={`text-[14px] font-semibold mt-0.5 ${
                          isDark ? 'text-white' : 'text-ink'
                        }`}
                      >
                        {viewedMessage.client_name} • {viewedMessage.project_title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewedMessage(null)}
                      aria-label="Close message preview"
                      className={`cursor-pointer p-1 ${
                        isDark ? 'text-canvas/55 hover:text-white' : 'text-ink/45 hover:text-ink'
                      }`}
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <p
                    className={`text-[13px] leading-relaxed whitespace-pre-wrap ${
                      isDark ? 'text-canvas/90' : 'text-ink/80'
                    }`}
                  >
                    {viewedMessage.preview}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span
                      className={`text-[11px] ${isDark ? 'text-canvas/55' : 'text-ink/50'}`}
                    >
                      {viewedMessage.received_at}
                    </span>
                    <Link
                      to={`/messages?project=${encodeURIComponent(viewedMessage.project_id)}`}
                      onClick={onClose}
                      className="px-3 py-1.5 rounded-lg bg-gold text-ink text-[11.5px] font-semibold hover:bg-gold-dark inline-flex items-center gap-1"
                    >
                      <span>Reply in Messages</span>
                      <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>
              )}

              {unreadMessages.length > 0 && (
                <div className="space-y-2.5">
                  <div
                    className={`text-[11px] uppercase tracking-[0.16em] font-semibold ${
                      isDark ? 'text-canvas/55' : 'text-ink/55'
                    }`}
                  >
                    Recent Unread Messages ({unreadMessages.length})
                  </div>
                  {unreadMessages.slice(0, 5).map((msg) => (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => handleOpenRecentMessage(msg)}
                      className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors cursor-pointer ${
                        isDark
                          ? 'bg-forest-dark/80 border-sky-400/25 hover:border-gold/60'
                          : 'bg-[#F8F9FA] border-sky-500/25 hover:border-gold/60 hover:bg-[#F3F4F6]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`p-2 rounded-xl border shrink-0 ${
                            isDark
                              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                              : 'bg-sky-50 text-sky-700 border-sky-200'
                          }`}
                        >
                          <MessageSquare size={14} />
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`text-[13.5px] font-semibold truncate ${
                              isDark ? 'text-white' : 'text-ink'
                            }`}
                          >
                            {msg.client_name} · {msg.project_title}
                          </div>
                          <div
                            className={`text-[12px] truncate ${
                              isDark ? 'text-canvas/70' : 'text-ink/65'
                            }`}
                          >
                            {msg.preview}
                          </div>
                          <div
                            className={`text-[10.5px] mt-0.5 ${
                              isDark ? 'text-canvas/45' : 'text-ink/45'
                            }`}
                          >
                            {msg.received_at}
                          </div>
                        </div>
                      </div>
                      <ArrowRight
                        size={15}
                        className={isDark ? 'text-gold shrink-0' : 'text-gold-deep shrink-0'}
                      />
                    </button>
                  ))}
                </div>
              )}

              {briefing.action_items.length > 0 ? (
                <div className="space-y-2.5">
                  <div
                    className={`text-[11px] uppercase tracking-[0.16em] font-semibold ${
                      isDark ? 'text-canvas/55' : 'text-ink/55'
                    }`}
                  >
                    Action Items
                  </div>
                  {briefing.action_items.slice(0, 5).map((item, idx) => {
                    const style = KIND_STYLE[item.kind] ?? KIND_STYLE.task!;
                    const Icon = style.icon;
                    return (
                      <Link
                        key={idx}
                        to={item.url}
                        onClick={() => handleActionItemClick(item)}
                        className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors ${
                          isDark
                            ? 'bg-forest-dark/80 border-canvas/10 hover:border-gold/50'
                            : 'bg-[#FAF9F6] border-ink/10 hover:border-gold/60 hover:bg-[#F4F1E8]'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className={`p-2 rounded-xl border shrink-0 ${style.badge}`}>
                            <Icon size={14} />
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`text-[13.5px] font-semibold truncate ${
                                isDark ? 'text-white' : 'text-ink'
                              }`}
                            >
                              {item.title}
                            </div>
                            <div
                              className={`text-[12px] truncate ${
                                isDark ? 'text-canvas/60' : 'text-ink/60'
                              }`}
                            >
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                        <ArrowRight
                          size={15}
                          className={isDark ? 'text-gold shrink-0' : 'text-gold-deep shrink-0'}
                        />
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div
                  className={`rounded-2xl border p-5 text-center space-y-2 ${
                    isDark
                      ? 'bg-forest-dark/60 border-canvas/10'
                      : 'bg-[#FAF9F6] border-ink/10'
                  }`}
                >
                  <p
                    className={`text-[14px] font-semibold ${
                      isDark ? 'text-white' : 'text-ink'
                    }`}
                  >
                    Your workspace is fresh and ready.
                  </p>
                  <p
                    className={`text-[12.5px] ${isDark ? 'text-canvas/65' : 'text-ink/60'}`}
                  >
                    Create a project or receive a client inquiry to see live weather forecasts,
                    venue distances, and deadline countdowns appear here automatically.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
        </div>

        {/* Footer */}
        <div
          className={`shrink-0 px-5 sm:px-8 py-3.5 sm:py-4 border-t flex flex-wrap items-center justify-between gap-3 ${
            isDark
              ? 'bg-forest-dark/95 border-canvas/10'
              : 'bg-[#FAF9F6] border-ink/10'
          }`}
        >
          <button
            type="button"
            onClick={() => setShowChat((v) => !v)}
            className={`px-4 py-2 rounded-xl border text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
              isDark
                ? 'border-canvas/15 text-canvas/85 hover:border-gold hover:text-gold'
                : 'border-ink/15 bg-white text-ink hover:border-gold hover:text-gold-deep'
            }`}
          >
            <Bot size={15} />
            <span>{showChat ? 'Back to Summary' : 'Ask Studio AI'}</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl text-[12.5px] cursor-pointer ${
                isDark
                  ? 'text-canvas/65 hover:text-white'
                  : 'text-ink/60 hover:text-ink'
              }`}
            >
              Dismiss
            </button>
            <Link
              to="/dashboard"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-gold text-ink text-[12.5px] font-semibold hover:bg-gold-dark transition-colors inline-flex items-center gap-1.5"
            >
              <span>Go to Workspace</span>
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </div>
    </Modal>
  );
}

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
      tone="dark"
      chrome="none"
      title="Creator AI Daily Briefing"
    >
      <div className="bg-forest border border-gold/30 rounded-3xl overflow-hidden shadow-2xl text-canvas max-w-3xl w-full max-h-[calc(100dvh-3rem)] min-h-0 flex flex-col">
        {/* Scrollable Content (Header + Metrics + Body) so mobile users can scroll everything smoothly */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {/* Header */}
        <div className="p-6 sm:p-8 bg-gradient-to-br from-forest-dark via-forest to-forest-light border-b border-canvas/10 flex items-start justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/15 border border-gold/30 text-gold text-[11px] font-bold uppercase tracking-[0.14em]">
                <Sparkles size={12} /> Creator AI Daily Brief
              </span>
              {weather && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-forest-dark/80 border border-canvas/15 text-canvas/85 text-[11px] font-medium">
                  <CloudSun size={13} className="text-gold" />
                  <span>
                    Next Shoot ({weather.location.split(',')[0]}):{' '}
                    <strong className="text-gold">{weather.temp_c}°C</strong> {weather.condition}
                  </span>
                </span>
              )}
            </div>

            <h2 className="font-serif text-[24px] sm:text-[28px] font-bold text-white leading-snug">
              {briefing.headline}
            </h2>
            <p className="text-[13.5px] text-canvas/75 leading-relaxed">{briefing.summary_text}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close welcome briefing"
            className="p-2 rounded-xl text-canvas/50 hover:text-white hover:bg-canvas/10 transition-colors shrink-0 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Live 5-Column Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-px bg-canvas/10 border-b border-canvas/10">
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
                className={`bg-forest-dark hover:bg-forest-light/80 p-3.5 sm:p-4 text-center space-y-1 transition-colors group border-b-2 border-transparent hover:border-gold ${
                  idx === 4 ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <Icon size={16} className="text-gold mx-auto" />
                <div className="font-serif text-[22px] font-bold text-white group-hover:text-gold transition-colors tabular-nums">
                  {stat.value}
                </div>
                <div className="text-[10.5px] uppercase tracking-wider text-canvas/60">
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
                <div className="rounded-2xl bg-forest-dark/90 border border-gold/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[10.5px] uppercase tracking-[0.14em] text-gold font-bold flex items-center gap-1.5">
                      <CloudSun size={13} /> Upcoming Shoot Weather • {weather.project_title}
                    </div>
                    <p className="text-[13px] text-canvas/85 mt-1">{weather.ai_lighting_note}</p>
                  </div>
                  <Link
                    to={`/projects/${weather.project_id}`}
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-xl bg-gold/15 border border-gold/35 text-gold text-[12px] font-semibold hover:bg-gold hover:text-ink transition-colors shrink-0"
                  >
                    Open Project
                  </Link>
                </div>
              )}

              {viewedMessage && (
                <div className="rounded-2xl bg-forest-light/85 border border-gold/45 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10.5px] uppercase tracking-[0.14em] text-gold font-bold flex items-center gap-1.5">
                        <CheckCircle2 size={13} /> Message Opened &amp; Marked Read
                      </div>
                      <div className="text-[14px] font-semibold text-white mt-0.5">
                        {viewedMessage.client_name} • {viewedMessage.project_title}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewedMessage(null)}
                      aria-label="Close message preview"
                      className="text-canvas/55 hover:text-white cursor-pointer p-1"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <p className="text-[13px] text-canvas/90 leading-relaxed whitespace-pre-wrap">
                    {viewedMessage.preview}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-canvas/55">{viewedMessage.received_at}</span>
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
                  <div className="text-[11px] uppercase tracking-[0.16em] text-canvas/55 font-semibold">
                    Recent Unread Messages ({unreadMessages.length})
                  </div>
                  {unreadMessages.slice(0, 5).map((msg) => (
                    <button
                      key={msg.id}
                      type="button"
                      onClick={() => handleOpenRecentMessage(msg)}
                      className="w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-forest-dark/80 border border-sky-400/25 hover:border-gold/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="p-2 rounded-xl border shrink-0 bg-sky-500/15 text-sky-300 border-sky-500/30">
                          <MessageSquare size={14} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-white truncate">
                            {msg.client_name} · {msg.project_title}
                          </div>
                          <div className="text-[12px] text-canvas/70 truncate">{msg.preview}</div>
                          <div className="text-[10.5px] text-canvas/45 mt-0.5">
                            {msg.received_at}
                          </div>
                        </div>
                      </div>
                      <ArrowRight size={15} className="text-gold shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {briefing.action_items.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-[0.16em] text-canvas/55 font-semibold">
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
                        className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-forest-dark/80 border border-canvas/10 hover:border-gold/50 transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className={`p-2 rounded-xl border shrink-0 ${style.badge}`}>
                            <Icon size={14} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-semibold text-white truncate">
                              {item.title}
                            </div>
                            <div className="text-[12px] text-canvas/60 truncate">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                        <ArrowRight size={15} className="text-gold shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl bg-forest-dark/60 border border-canvas/10 p-5 text-center space-y-2">
                  <p className="text-[14px] text-white font-medium">
                    Your workspace is fresh and ready.
                  </p>
                  <p className="text-[12.5px] text-canvas/65">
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
        <div className="shrink-0 px-5 sm:px-8 py-3.5 sm:py-4 bg-forest-dark/95 border-t border-canvas/10 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowChat((v) => !v)}
            className="px-4 py-2 rounded-xl border border-canvas/15 text-canvas/85 hover:border-gold hover:text-gold text-[12.5px] font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Bot size={15} />
            <span>{showChat ? 'Back to Summary' : 'Ask Studio AI'}</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-[12.5px] text-canvas/65 hover:text-white cursor-pointer"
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

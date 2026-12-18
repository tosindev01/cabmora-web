import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bot,
  CalendarCheck,
  Folder,
  MessageSquare,
  Mic,
  MicOff,
  PanelLeft,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  creatorEnquiriesApi,
  creatorProjectsApi,
  type AiConversationSummaryDto,
  type AiGeneratedInvoiceApiDto,
  type BriefingActionItemDto,
  type CreatorBriefingDto,
} from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useAuth } from '@/shared/auth';
import { useSubscription } from '@/shared/subscription/useSubscription';
import { AiMessageMarkdown } from '@/shared/collaboration/AiMessageMarkdown';
import { AiGeneratedInvoiceCard } from '@/shared/collaboration/AiGeneratedInvoiceCard';
import { useVoiceToText } from '@/shared/ai/useVoiceToText';

interface AiMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  links?: BriefingActionItemDto[];
  invoice?: AiGeneratedInvoiceApiDto | null;
  timestamp: string;
}

const QUICK_PROMPTS = [
  'Generate an invoice for my Wedding project',
  'Check live weather & distance for my upcoming shoots',
  'Suggest photography & video ideas for my next shoot',
  'Summarize my live projects and deadlines',
  'Show my invoices, paid revenue, and unpaid balances',
  'Show my unread client messages and pending calls',
];

function fmtTime(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function bucketLabel(iso: string): 'Today' | 'Yesterday' | 'Previous 7 Days' | 'Older' {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Older';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 86_400_000;
  if (ts >= startOfToday) return 'Today';
  if (ts >= startOfToday - oneDay) return 'Yesterday';
  if (ts >= startOfToday - 7 * oneDay) return 'Previous 7 Days';
  return 'Older';
}

export default function CabmoraAiPage() {
  const { user } = useAuth();
  const { subscription, hasFeature } = useSubscription();
  const aiLocked = Boolean(subscription && !hasFeature('ai_assistant'));
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [briefing, setBriefing] = useState<CreatorBriefingDto | null>(null);
  const [projectCount, setProjectCount] = useState(0);
  const [enquiryCount, setEnquiryCount] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Persistent Claude-style conversation history
  const [conversations, setConversations] = useState<AiConversationSummaryDto[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeConversationTitle, setActiveConversationTitle] = useState<string>('New chat');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);

  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const voice = useVoiceToText(input, setInput);

  const loadPulse = useCallback(async () => {
    const [b, projs, enqs, threads] = await Promise.all([
      collaborationApi.getCreatorBriefing().catch(() => null),
      creatorProjectsApi.listProjects({ limit: 50 }).catch(() => ({ items: [], total: 0 })),
      creatorEnquiriesApi.listEnquiries({ limit: 50 }).catch(() => ({ items: [], total: 0 })),
      collaborationApi.listMessageThreads().catch(() => []),
    ]);
    setBriefing(b);
    setProjectCount(projs.total);
    setEnquiryCount(enqs.total);
    setUnreadMessages(threads.reduce((sum, t) => sum + t.unread_count, 0));
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const list = await collaborationApi.listAiConversations();
      setConversations(list);
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    void loadPulse();
    void loadConversations();
  }, [loadPulse, loadConversations]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, sending]);

  const openConversation = async (conv: AiConversationSummaryDto) => {
    setActiveConversationId(conv.id);
    setActiveConversationTitle(conv.title);
    setMobileHistoryOpen(false);
    setLoadingMessages(true);
    try {
      const detail = await collaborationApi.getAiConversation(conv.id);
      setActiveConversationTitle(detail.title);
      setMessages(
        detail.messages.map((m) => ({
          id: m.id,
          sender: m.sender,
          text: m.body,
          links: m.suggested_links,
          invoice: m.generated_invoice,
          timestamp: fmtTime(m.created_at),
        })),
      );
    } catch {
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setActiveConversationTitle('New chat');
    setMessages([]);
    setMobileHistoryOpen(false);
    inputRef.current?.focus();
  };

  const handleDeleteConversation = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    try {
      await collaborationApi.deleteAiConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setActiveConversationTitle('New chat');
        setMessages([]);
      }
    } catch {
      // ignore
    }
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const nowLabel = fmtTime();
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: trimmed, timestamp: nowLabel },
    ]);
    setInput('');
    setSending(true);
    try {
      const res = await collaborationApi.chatCreatorBriefing(
        trimmed,
        [],
        activeConversationId,
      );
      if (res.conversation_id) {
        setActiveConversationId(res.conversation_id);
      }
      if (res.conversation_title) {
        setActiveConversationTitle(res.conversation_title);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'ai',
          text: res.reply,
          links: res.suggested_links,
          invoice: res.generated_invoice ?? null,
          timestamp: fmtTime(),
        },
      ]);
      void loadConversations();
      void loadPulse();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'ai',
          text:
            err instanceof ApiError
              ? err.message
              : 'Could not reach the studio assistant just now. Please try again.',
          timestamp: nowLabel,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const filteredConversations = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) => c.title.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q),
    );
  }, [conversations, historySearch]);

  const groupedHistory = useMemo(() => {
    const order: ('Today' | 'Yesterday' | 'Previous 7 Days' | 'Older')[] = [
      'Today',
      'Yesterday',
      'Previous 7 Days',
      'Older',
    ];
    const map = new Map<string, AiConversationSummaryDto[]>();
    for (const label of order) map.set(label, []);
    for (const conv of filteredConversations) {
      const bucket = bucketLabel(conv.updated_at);
      map.get(bucket)?.push(conv);
    }
    return order
      .map((label) => ({ label, items: map.get(label) ?? [] }))
      .filter((g) => g.items.length > 0);
  }, [filteredConversations]);

  const renderHistorySidebarContent = () => (
    <div className="flex flex-col h-full bg-canvas">
      <div className="p-3.5 border-b border-ink/10 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-ink text-canvas text-[12.5px] font-semibold hover:bg-gold hover:text-ink transition-colors cursor-pointer"
          >
            <Plus size={15} />
            <span>New chat</span>
          </button>
          <button
            type="button"
            aria-label="Close chat history"
            onClick={() => setMobileHistoryOpen(false)}
            className="lg:hidden p-2 rounded-lg text-ink/55 hover:text-ink cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="relative">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Search chats…"
            className="w-full bg-white border border-ink/12 rounded-lg pl-8 pr-3 py-1.5 text-[12.5px] text-ink placeholder:text-ink/40 outline-none focus:border-gold"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
        {loadingHistory ? (
          <p className="text-[12px] text-ink/45 text-center py-6">Loading chat history…</p>
        ) : groupedHistory.length === 0 ? (
          <div className="text-center py-8 px-3 space-y-1.5">
            <MessageSquare size={20} className="mx-auto text-ink/25" />
            <p className="text-[12.5px] font-medium text-ink/60">No past chats yet</p>
            <p className="text-[11.5px] text-ink/45">
              Start a conversation and it will be saved here automatically.
            </p>
          </div>
        ) : (
          groupedHistory.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-2.5 py-1 text-[10px] uppercase tracking-[0.16em] font-semibold text-ink/45">
                {group.label}
              </div>
              {group.items.map((conv) => {
                const isActive = conv.id === activeConversationId;
                return (
                  <div
                    key={conv.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => void openConversation(conv)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void openConversation(conv);
                      }
                    }}
                    className={`group flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-ink text-canvas'
                        : 'hover:bg-ink/6 text-ink'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[12.5px] font-medium truncate ${
                          isActive ? 'text-current font-semibold' : 'text-ink'
                        }`}
                      >
                        {conv.title}
                      </div>
                      {conv.preview && (
                        <div
                          className={`text-[11px] truncate mt-0.5 ${
                            isActive ? 'text-current opacity-75' : 'text-ink/50'
                          }`}
                        >
                          {conv.preview}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label="Delete conversation"
                      onClick={(e) => void handleDeleteConversation(e, conv.id)}
                      className={`p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity shrink-0 cursor-pointer ${
                        isActive
                          ? 'text-current opacity-75 hover:opacity-100 hover:bg-black/10'
                          : 'text-ink/45 hover:text-red-600 hover:bg-red-50'
                      }`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      <div className="p-3 border-t border-ink/10 text-[11px] text-ink/45 flex items-center justify-between shrink-0">
        <span>Powered by Claude</span>
        <span>Private to you</span>
      </div>
    </div>
  );

  return (
    <PortalShell fixedViewport>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="AI Assistants"
            subtitle="Claude studio assistant grounded strictly on your live PostgreSQL workspace."
            icon={Sparkles}
            onToggleSidebar={toggleSidebar}
          >
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 min-h-0 p-4 sm:p-6 overflow-hidden flex flex-col">
            <div className="max-w-[1320px] w-full mx-auto flex-1 min-h-0 flex flex-col gap-4">
              {aiLocked && (
                <div className="shrink-0 bg-amber-50 border border-amber-300 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-[13.5px] text-amber-950">
                    <strong>AI Assistant requires Professional (£14.99/mo) or above.</strong> Your
                    current Cabmora Flow {subscription?.plan_name} plan does not include AI
                    Assistant access.
                  </div>
                    <Link
                      to="/subscription"
                      className="px-4 py-2 rounded-lg bg-forest text-white hover:bg-gold hover:text-ink text-[12px] font-bold uppercase tracking-wider shrink-0 transition-colors"
                    >
                      Upgrade Plan
                    </Link>
                </div>
              )}

              {/* Compact Live Studio Pulse */}
              <div className="grid grid-cols-3 gap-3 shrink-0">
                <Link
                  to="/projects"
                  className="bg-white border border-ink/10 rounded-xl px-4 py-3 hover:border-gold transition-colors flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-ink/50">
                      Projects
                    </div>
                    <div className="font-serif text-[22px] text-ink tabular-nums leading-tight">
                      {projectCount}
                    </div>
                  </div>
                  <Folder size={18} className="text-gold-deep shrink-0" />
                </Link>
                <Link
                  to="/bookings"
                  className="bg-white border border-ink/10 rounded-xl px-4 py-3 hover:border-gold transition-colors flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-ink/50">
                      Bookings
                    </div>
                    <div className="font-serif text-[22px] text-ink tabular-nums leading-tight">
                      {enquiryCount}
                    </div>
                  </div>
                  <CalendarCheck size={18} className="text-gold-deep shrink-0" />
                </Link>
                <Link
                  to="/messages"
                  className="bg-white border border-ink/10 rounded-xl px-4 py-3 hover:border-gold transition-colors flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-ink/50">
                      Unread
                    </div>
                    <div className="font-serif text-[22px] text-ink tabular-nums leading-tight">
                      {unreadMessages}
                    </div>
                  </div>
                  <MessageSquare size={18} className="text-gold-deep shrink-0" />
                </Link>
              </div>

              {/* Claude-Style Split Workspace: Left Chat History Sidebar + Active Chat Canvas */}
              <div className="bg-white border border-ink/10 rounded-2xl overflow-hidden flex flex-1 min-h-0 relative">
                {/* Desktop Left Chat History Sidebar */}
                <aside className="hidden lg:flex w-[280px] shrink-0 border-r border-ink/10 flex-col">
                  {renderHistorySidebarContent()}
                </aside>

                {/* Mobile Slide-Over Chat History Drawer */}
                {mobileHistoryOpen && (
                  <div className="lg:hidden fixed inset-0 z-50 flex">
                    <div
                      className="fixed inset-0 bg-black/45"
                      onClick={() => setMobileHistoryOpen(false)}
                    />
                    <div className="relative z-10 w-[290px] max-w-[85vw] h-full bg-canvas shadow-2xl">
                      {renderHistorySidebarContent()}
                    </div>
                  </div>
                )}

                {/* Main Active Conversation Area */}
                <div className="flex-1 min-w-0 flex flex-col">
                  <header className="px-4 sm:px-6 py-3.5 border-b border-ink/10 flex items-center justify-between gap-3 bg-white shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => setMobileHistoryOpen(true)}
                        aria-label="Open chat history"
                        className="lg:hidden w-9 h-9 rounded-xl border border-ink/12 flex items-center justify-center text-ink/70 hover:text-ink cursor-pointer shrink-0"
                      >
                        <PanelLeft size={17} />
                      </button>
                      <div className="w-9 h-9 rounded-xl bg-ink text-gold flex items-center justify-center shrink-0">
                        <Bot size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="font-serif text-[18px] text-ink truncate leading-tight">
                            {activeConversationId ? activeConversationTitle : 'Cabmora Studio Assistant'}
                          </h2>
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gold/18 border border-gold/45 text-gold-deep text-[10.5px] font-semibold tracking-wide shrink-0">
                            <Sparkles size={11} />
                            <span>Powered by Claude AI</span>
                          </span>
                        </div>
                        <p className="text-[11.5px] text-ink/50 truncate">
                          {briefing?.summary_text ||
                            `Claude AI agent connected to ${user?.full_name ?? 'your studio'}'s live database.`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleNewChat}
                      className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-canvas border border-ink/12 text-[12px] font-medium text-ink shrink-0 cursor-pointer"
                    >
                      <Plus size={13} />
                      <span>New</span>
                    </button>
                  </header>

                  <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 bg-canvas">
                    {loadingMessages ? (
                      <div className="h-full flex items-center justify-center text-[13px] text-ink/50">
                        Loading conversation…
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="py-10 text-center space-y-5 max-w-xl mx-auto">
                        <div className="w-12 h-12 rounded-2xl bg-ink text-gold flex items-center justify-center mx-auto shadow-sm">
                          <Sparkles size={22} />
                        </div>
                        <div>
                          <h3 className="font-serif text-[23px] text-ink">
                            How can I help with your studio today?
                          </h3>
                          <p className="text-[13px] text-ink/55 mt-1.5 leading-relaxed">
                            Ask about your projects, live venue weather &amp; distances, generate
                            branded PDF invoices to share with clients, or brainstorm photography
                            and video shot ideas. Every conversation is saved privately in your
                            chat history on the left.
                          </p>
                        </div>
                        <div className="flex flex-wrap justify-center gap-2">
                          {QUICK_PROMPTS.map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => void sendMessage(prompt)}
                              className="px-3.5 py-2 rounded-full bg-white border border-ink/15 hover:border-gold text-[12.5px] text-ink/80 transition-colors cursor-pointer text-left"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      messages.map((m) => (
                        <div
                          key={m.id}
                          className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-[13.5px] space-y-2 ${
                              m.sender === 'user'
                                ? 'bg-ink text-canvas'
                                : 'bg-white border border-ink/10 text-ink shadow-2xs'
                            }`}
                          >
                            {m.sender === 'user' ? (
                              <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                            ) : (
                              <AiMessageMarkdown text={m.text} />
                            )}

                            {m.invoice && (
                              <AiGeneratedInvoiceCard
                                invoice={m.invoice}
                                creatorLogoUrl={user?.avatar_url}
                                creatorName={user?.full_name || 'Cabmora Studio'}
                                onShared={(updated) => {
                                  setMessages((prev) =>
                                    prev.map((msg) =>
                                      msg.id === m.id ? { ...msg, invoice: updated } : msg,
                                    ),
                                  );
                                  void loadPulse();
                                }}
                              />
                            )}

                            {m.links && m.links.length > 0 && (
                              <div className="pt-2 border-t border-ink/10 space-y-1.5">
                                {m.links.map((item, idx) => (
                                  <Link
                                    key={idx}
                                    to={item.url}
                                    className="flex items-center justify-between gap-2 text-[12.5px] text-gold-deep font-medium hover:underline"
                                  >
                                    <span>{item.title}</span>
                                    <ArrowUpRight size={13} />
                                  </Link>
                                ))}
                              </div>
                            )}

                            <div
                              className={`text-[10.5px] flex items-center justify-between gap-3 ${
                                m.sender === 'user' ? 'text-current opacity-70 justify-end' : 'text-ink/45'
                              }`}
                            >
                              {m.sender === 'ai' && (
                                <span className="inline-flex items-center gap-1 font-medium text-gold-deep">
                                  <Sparkles size={10} />
                                  <span>Generated by Claude AI</span>
                                </span>
                              )}
                              <span>{m.timestamp}</span>
                            </div>
                          </div>
                        </div>
                      ))
                    )}

                    {sending && (
                      <div className="flex justify-start" role="status" aria-live="polite">
                        <div className="bg-white border border-gold/40 rounded-2xl px-4 py-3 text-[13px] text-ink shadow-xs space-y-1 max-w-[85%]">
                          <div className="inline-flex items-center gap-2 font-semibold text-ink">
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-gold/20 text-gold-deep">
                              <Sparkles size={13} className="animate-spin" />
                            </span>
                            <span>Claude AI is generating your response…</span>
                          </div>
                          <div className="flex items-center gap-1.5 pl-8 text-[11.5px] text-ink/55">
                            <span>Analyzing your live Cabmora studio records</span>
                            <span className="inline-flex gap-0.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-gold animate-bounce [animation-delay:0ms]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-gold animate-bounce [animation-delay:150ms]" />
                              <span className="w-1.5 h-1.5 rounded-full bg-gold animate-bounce [animation-delay:300ms]" />
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-ink/10 bg-white shrink-0">
                    {(voice.listening || voice.error) && (
                      <div
                        className={`px-4 py-1.5 text-[12px] flex items-center justify-between gap-2 border-b border-ink/10 ${
                          voice.error
                            ? 'bg-red-500/10 text-red-600'
                            : 'bg-gold/15 text-ink'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {voice.listening && (
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping shrink-0" />
                          )}
                          <span>
                            {voice.error
                              ? voice.error
                              : 'Listening… Speak now — your words appear below so you can edit before sending.'}
                          </span>
                        </div>
                        {voice.listening && (
                          <button
                            type="button"
                            onClick={voice.stopListening}
                            className="text-[11px] font-semibold underline cursor-pointer shrink-0"
                          >
                            Done speaking
                          </button>
                        )}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        if (voice.listening) voice.stopListening();
                        void handleSubmit(e);
                      }}
                      className="p-3.5 sm:p-4 flex items-center gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={voice.toggleListening}
                        disabled={sending}
                        title={
                          voice.listening
                            ? 'Stop voice dictation'
                            : voice.supported
                              ? 'Speak to type (Voice-to-Text)'
                              : 'Voice-to-Text not supported in this browser'
                        }
                        aria-label={voice.listening ? 'Stop voice input' : 'Start voice input'}
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer shrink-0 disabled:opacity-50 ${
                          voice.listening
                            ? 'bg-red-600 border-red-600 text-white shadow-sm animate-pulse'
                            : 'bg-canvas border-ink/15 text-ink/75 hover:border-gold hover:text-ink'
                        }`}
                      >
                        {voice.listening ? <MicOff size={16} /> : <Mic size={16} />}
                      </button>
                      <input
                        ref={inputRef}
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder={
                          voice.listening
                            ? 'Listening… speak clearly, then edit or send'
                            : 'Ask Claude AI about a project, invoice, weather, or speak using the mic…'
                        }
                        className="flex-1 min-w-0 bg-canvas border border-ink/15 rounded-xl px-4 py-2.5 text-[14px] outline-none focus:border-gold"
                      />
                      <button
                        type="submit"
                        disabled={sending || !input.trim()}
                        className="px-4 sm:px-5 py-2.5 rounded-xl bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer shrink-0"
                      >
                        <Send size={14} />
                        <span className="hidden sm:inline">{sending ? 'Claude AI…' : 'Send'}</span>
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          </main>
        </>
      )}
    </PortalShell>
  );
}

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bot, CalendarCheck, Folder, MessageSquare, Send, Sparkles } from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  creatorEnquiriesApi,
  creatorProjectsApi,
  type BriefingActionItemDto,
  type CreatorBriefingDto,
} from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import { useAuth } from '@/shared/auth';

interface AiMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  links?: BriefingActionItemDto[];
  timestamp: string;
}

const QUICK_PROMPTS = [
  'Summarize my live projects and deadlines',
  'Show my invoices, paid revenue, and unpaid balances',
  'Check live weather & distance for my upcoming shoots',
  'Show my unread client messages and pending calls',
  'What client bookings and enquiries need attention?',
  'Check my gallery photos and storage usage',
];

export default function CabmoraAiPage() {
  const { user } = useAuth();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [briefing, setBriefing] = useState<CreatorBriefingDto | null>(null);
  const [projectCount, setProjectCount] = useState(0);
  const [enquiryCount, setEnquiryCount] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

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

  useEffect(() => {
    window.scrollTo(0, 0);
    void loadPulse();
  }, [loadPulse]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    const nowLabel = new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: trimmed, timestamp: nowLabel },
    ]);
    setInput('');
    setSending(true);
    try {
      const res = await collaborationApi.chatCreatorBriefing(trimmed, []);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'ai',
          text: res.reply,
          links: res.suggested_links,
          timestamp: new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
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

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="AI Assistants"
            subtitle="Live studio assistant connected directly to your PostgreSQL workspace."
            icon={Sparkles}
            onToggleSidebar={toggleSidebar}
          >
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-10 overflow-y-auto">
            <div className="max-w-[1100px] mx-auto space-y-6">
              {/* Live Context Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Link
                  to="/projects"
                  className="bg-white border border-ink/10 rounded-xl p-4 hover:border-gold transition-colors flex items-center justify-between"
                >
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">
                      Live Projects
                    </div>
                    <div className="font-serif text-[26px] text-ink tabular-nums">
                      {projectCount}
                    </div>
                  </div>
                  <Folder size={20} className="text-gold-deep" />
                </Link>
                <Link
                  to="/bookings"
                  className="bg-white border border-ink/10 rounded-xl p-4 hover:border-gold transition-colors flex items-center justify-between"
                >
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">
                      Client Bookings
                    </div>
                    <div className="font-serif text-[26px] text-ink tabular-nums">
                      {enquiryCount}
                    </div>
                  </div>
                  <CalendarCheck size={20} className="text-gold-deep" />
                </Link>
                <Link
                  to="/messages"
                  className="bg-white border border-ink/10 rounded-xl p-4 hover:border-gold transition-colors flex items-center justify-between"
                >
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.14em] text-ink/50">
                      Unread Messages
                    </div>
                    <div className="font-serif text-[26px] text-ink tabular-nums">
                      {unreadMessages}
                    </div>
                  </div>
                  <MessageSquare size={20} className="text-gold-deep" />
                </Link>
              </div>

              {/* Chat Card */}
              <div className="bg-white border border-ink/10 rounded-2xl overflow-hidden flex flex-col min-h-[520px] max-h-[calc(100vh-280px)]">
                <header className="px-6 py-4 border-b border-ink/10 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-ink text-gold flex items-center justify-center">
                      <Bot size={20} />
                    </div>
                    <div>
                      <h2 className="font-serif text-[20px] text-ink">Cabmora Studio Assistant</h2>
                      <p className="text-[12px] text-ink/55">
                        {briefing?.summary_text ||
                          `Connected to live database for ${user?.full_name ?? 'your studio'}.`}
                      </p>
                    </div>
                  </div>
                </header>

                <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-4 bg-canvas/40">
                  {messages.length === 0 ? (
                    <div className="py-10 text-center space-y-5 max-w-lg mx-auto">
                      <Sparkles size={28} className="mx-auto text-gold-deep" />
                      <div>
                        <h3 className="font-serif text-[22px] text-ink">
                          Ask about your live studio
                        </h3>
                        <p className="text-[13.5px] text-ink/55 mt-1">
                          Private to your account: answers directly from your own projects, client
                          bookings, galleries, invoices, deadlines, weather, and messages.
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-2">
                        {QUICK_PROMPTS.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => void sendMessage(prompt)}
                            className="px-3.5 py-2 rounded-full bg-white border border-ink/15 hover:border-gold text-[12.5px] text-ink/80 transition-colors cursor-pointer"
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
                          className={`max-w-[80%] rounded-2xl px-4 py-3 text-[14px] space-y-2 ${
                            m.sender === 'user'
                              ? 'bg-ink text-canvas'
                              : 'bg-white border border-ink/10 text-ink'
                          }`}
                        >
                          <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                          {m.links && m.links.length > 0 && (
                            <div className="pt-2 border-t border-ink/10 space-y-1.5">
                              {m.links.map((item, idx) => (
                                <Link
                                  key={idx}
                                  to={item.url}
                                  className="flex items-center justify-between gap-2 text-[12.5px] text-gold-deep hover:underline"
                                >
                                  <span>{item.title}</span>
                                  <ArrowUpRight size={13} />
                                </Link>
                              ))}
                            </div>
                          )}
                          <div
                            className={`text-[10.5px] text-right ${
                              m.sender === 'user' ? 'text-canvas/55' : 'text-ink/40'
                            }`}
                          >
                            {m.timestamp}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleSubmit}
                  className="p-4 border-t border-ink/10 bg-white flex items-center gap-3"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask about your live projects, enquiries, messages, or tasks…"
                    className="flex-1 bg-canvas border border-ink/15 rounded-xl px-4 py-2.5 text-[14px] outline-none focus:border-gold"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    className="px-5 py-2.5 rounded-xl bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Send size={14} />
                    <span>{sending ? 'Thinking…' : 'Send'}</span>
                  </button>
                </form>
              </div>
            </div>
          </main>
        </>
      )}
    </PortalShell>
  );
}

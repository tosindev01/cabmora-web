import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCheck, Folder, MessageSquare, Phone, Search, Send, Video } from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  type DirectMessageThreadDto,
} from '@cabmora/api-client';
import { PortalAvatar, PortalBell, PortalShell, PortalTopbar } from '@/shared/portal';
import {
  DirectCallModal,
  buildCallRoomUrl,
  extractCallLink,
  type DirectCallMode,
} from '@/shared/collaboration/DirectCallModal';

function formatTime(iso?: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function MessagesPage() {
  const [searchParams] = useSearchParams();
  const requestedProject = searchParams.get('project');

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const [threads, setThreads] = useState<DirectMessageThreadDto[]>([]);
  const [selectedId, setSelectedId] = useState<string>(requestedProject ?? '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [callMode, setCallMode] = useState<DirectCallMode | null>(null);

  const loadThreads = useCallback(async () => {
    try {
      const data = await collaborationApi.listMessageThreads();
      setThreads(data);
      setSelectedId((prev) => {
        if (requestedProject && data.some((t) => t.project_id === requestedProject)) {
          return requestedProject;
        }
        if (prev && data.some((t) => t.project_id === prev)) return prev;
        return data[0]?.project_id ?? '';
      });
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load messages.');
    } finally {
      setLoading(false);
    }
  }, [requestedProject]);

  useEffect(() => {
    window.scrollTo(0, 0);
    void loadThreads();
    const timer = window.setInterval(() => {
      void loadThreads();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [loadThreads]);

  const filteredThreads = threads.filter(
    (t) =>
      t.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.project_title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.client_email.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const activeThread =
    threads.find((t) => t.project_id === selectedId) ?? filteredThreads[0] ?? null;

  const handleSelectThread = (projectId: string) => {
    setSelectedId(projectId);
    void collaborationApi.markThreadRead(projectId).then(() => loadThreads()).catch(() => undefined);
  };

  const prevMsgCountRef = useRef<number>(0);
  const prevThreadRef = useRef<string>('');

  useEffect(() => {
    const count = activeThread?.messages.length ?? 0;
    const threadId = activeThread?.project_id ?? '';
    const switched = threadId !== prevThreadRef.current;
    const grew = count > prevMsgCountRef.current;
    if ((switched || grew) && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
    prevMsgCountRef.current = count;
    prevThreadRef.current = threadId;
  }, [activeThread?.messages.length, activeThread?.project_id]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim() || sending) return;
    setSending(true);
    try {
      await collaborationApi.sendDirectMessage(activeThread.project_id, replyText.trim());
      setReplyText('');
      await loadThreads();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const handleStartCall = async (mode: DirectCallMode) => {
    if (!activeThread) return;
    setCallMode(mode);
    const roomUrl = buildCallRoomUrl(activeThread.project_id, mode);
    const label = mode === 'video' ? 'video call' : 'audio call';
    try {
      await collaborationApi.sendDirectMessage(
        activeThread.project_id,
        `Started a live ${label} for ${activeThread.project_title}. Join here: ${roomUrl}`,
      );
      void loadThreads();
    } catch {
      // Call modal remains open even if message logging fails
    }
  };

  const handleEndCall = async (durationLabel: string) => {
    const endedMode = callMode;
    setCallMode(null);
    if (!activeThread || !endedMode) return;
    try {
      await collaborationApi.sendDirectMessage(
        activeThread.project_id,
        `Ended ${endedMode} call (${durationLabel}).`,
      );
      void loadThreads();
    } catch {
      // ignore
    }
  };

  return (
    <PortalShell>
      {({ toggleSidebar }) => (
        <>
          <PortalTopbar
            title="Messages"
            subtitle="Real-time direct conversations with your clients, persisted in PostgreSQL."
            icon={MessageSquare}
            onToggleSidebar={toggleSidebar}
          >
            <PortalBell />
            <PortalAvatar />
          </PortalTopbar>

          <main className="flex-1 p-6 lg:p-8 overflow-hidden flex flex-col">
            {error && (
              <div
                role="alert"
                className="mb-4 bg-red-50 border border-red-200 text-red-800 px-4 py-2.5 rounded-xl text-[13px]"
              >
                {error}
              </div>
            )}

            {loading ? (
              <div className="bg-white border border-ink/10 rounded-2xl p-12 text-center text-ink/50 text-[14px]">
                Loading conversations…
              </div>
            ) : threads.length === 0 ? (
              <div className="bg-white border border-ink/10 rounded-2xl p-12 text-center space-y-4">
                <MessageSquare size={34} className="mx-auto text-ink/25" strokeWidth={1.4} />
                <h3 className="font-serif text-[22px] text-ink">No conversations yet</h3>
                <p className="text-[14px] text-ink/55 max-w-md mx-auto">
                  Conversation threads are automatically created for every project. Create a
                  project or convert an enquiry in{' '}
                  <Link to="/bookings" className="text-gold-deep underline">
                    Client Bookings
                  </Link>{' '}
                  to start messaging your client in real time.
                </p>
              </div>
            ) : (
              <div className="flex-1 h-[calc(100vh-160px)] min-h-[520px] bg-white border border-ink/10 rounded-2xl overflow-hidden flex flex-col lg:flex-row">
                {/* Thread list */}
                <aside className="lg:w-[320px] xl:w-[340px] shrink-0 max-h-[200px] lg:max-h-none lg:h-full border-b lg:border-b-0 lg:border-r border-ink/10 flex flex-col min-h-0">
                  <div className="p-4 border-b border-ink/10">
                    <div className="relative">
                      <Search
                        size={15}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/40"
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search client or project..."
                        className="w-full bg-canvas border border-ink/15 rounded-lg pl-9 pr-3 py-2 text-[13.5px] outline-none focus:border-gold"
                      />
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-ink/10">
                    {filteredThreads.map((t) => {
                      const active = activeThread?.project_id === t.project_id;
                      return (
                        <button
                          key={t.project_id}
                          type="button"
                          onClick={() => handleSelectThread(t.project_id)}
                          className={`w-full text-left p-4 transition-colors cursor-pointer ${
                            active ? 'bg-gold/10' : 'hover:bg-canvas/70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="font-medium text-[14.5px] text-ink truncate">
                              {t.client_name}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {t.unread_count > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-gold text-ink text-[10.5px] font-bold">
                                  {t.unread_count}
                                </span>
                              )}
                              <span className="text-[11px] text-ink/45 tabular-nums">
                                {formatTime(t.last_message_at)}
                              </span>
                            </div>
                          </div>
                          <div className="text-[12px] text-gold-deep font-medium truncate mt-0.5">
                            {t.project_title}
                          </div>
                          <p className="text-[12.5px] text-ink/55 line-clamp-1 mt-1">
                            {t.last_message_preview}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </aside>

                {/* Active chat */}
                <section className="flex-1 flex flex-col min-h-0 min-w-0 h-full overflow-hidden">
                  {activeThread ? (
                    <>
                      <header className="shrink-0 px-6 py-4 border-b border-ink/10 flex items-center justify-between gap-4 bg-white">
                        <div className="min-w-0">
                          <h2 className="font-serif text-[20px] text-ink leading-tight truncate">
                            {activeThread.client_name}
                          </h2>
                          <div className="text-[12.5px] text-ink/55 flex items-center gap-2 mt-0.5 truncate">
                            <span>{activeThread.project_title}</span>
                            {activeThread.client_email && <span>• {activeThread.client_email}</span>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleStartCall('audio')}
                            title="Start Audio Call"
                            aria-label="Start Audio Call"
                            className="p-2.5 rounded-lg border border-ink/15 text-ink/75 hover:border-gold hover:bg-gold/10 hover:text-ink transition-colors cursor-pointer"
                          >
                            <Phone size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleStartCall('video')}
                            title="Start Video Call"
                            aria-label="Start Video Call"
                            className="p-2.5 rounded-lg border border-ink/15 text-ink/75 hover:border-gold hover:bg-gold/10 hover:text-ink transition-colors cursor-pointer"
                          >
                            <Video size={15} />
                          </button>
                          <Link
                            to={`/projects/${activeThread.project_id}`}
                            className="px-3.5 py-2 rounded-lg border border-ink/15 text-[12px] font-medium text-ink/75 hover:border-gold hover:text-ink inline-flex items-center gap-1.5"
                          >
                            <Folder size={13} /> Open Project
                          </Link>
                        </div>
                      </header>

                      <div
                        ref={chatScrollRef}
                        className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4 bg-canvas/40"
                      >
                        {activeThread.messages.length === 0 ? (
                          <div className="py-12 text-center text-[13.5px] text-ink/45">
                            No messages yet. Send the first message below — your client will see it
                            immediately in their portal.
                          </div>
                        ) : (
                          activeThread.messages.map((m) => {
                            const isMe = m.sender_role !== 'customer';
                            const callLink = extractCallLink(m.body);
                            return (
                              <div
                                key={m.id}
                                className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                              >
                                <div
                                  className={`max-w-[78%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed ${
                                    isMe
                                      ? 'bg-ink text-canvas'
                                      : 'bg-white border border-ink/10 text-ink'
                                  }`}
                                >
                                  <div
                                    className={`text-[11px] mb-1 font-medium ${
                                      isMe ? 'text-gold' : 'text-ink/50'
                                    }`}
                                  >
                                    {m.sender_name}
                                  </div>
                                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                                  {callLink && (
                                    <a
                                      href={callLink.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-ink text-[12px] font-semibold hover:bg-gold-dark transition-colors"
                                    >
                                      {callLink.mode === 'video' ? (
                                        <Video size={13} />
                                      ) : (
                                        <Phone size={13} />
                                      )}
                                      <span>
                                        Join {callLink.mode === 'video' ? 'Video' : 'Audio'} Call
                                      </span>
                                    </a>
                                  )}
                                  <div
                                    className={`text-[10.5px] mt-1.5 flex items-center justify-end gap-1 ${
                                      isMe ? 'text-canvas/55' : 'text-ink/40'
                                    }`}
                                  >
                                    <span>{formatTime(m.created_at)}</span>
                                    {isMe && <CheckCheck size={12} />}
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      <form
                        onSubmit={handleSend}
                        className="shrink-0 p-4 border-t border-ink/10 bg-white flex items-center gap-3"
                      >
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Message ${activeThread.client_name}…`}
                          className="flex-1 bg-canvas border border-ink/15 rounded-xl px-4 py-2.5 text-[14px] outline-none focus:border-gold"
                        />
                        <button
                          type="submit"
                          disabled={sending || !replyText.trim()}
                          className="px-5 py-2.5 rounded-xl bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Send size={14} />
                          <span>Send</span>
                        </button>
                      </form>
                    </>
                  ) : null}
                </section>
              </div>
            )}
          </main>

          {activeThread && (
            <DirectCallModal
              open={Boolean(callMode)}
              mode={callMode}
              projectId={activeThread.project_id}
              projectTitle={activeThread.project_title}
              participantName={activeThread.client_name}
              onEndCall={(duration) => void handleEndCall(duration)}
            />
          )}
        </>
      )}
    </PortalShell>
  );
}

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCheck,
  FolderOpen,
  MessageSquare,
  Phone,
  Send,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  type DirectMessageThreadDto,
} from '@cabmora/api-client';
import { ClientPortalShell } from '@/features/client/components/ClientPortalShell';
import { useAuth } from '@/shared/auth';
import {
  bindAudioUnlock,
  isMessageSoundEnabled,
  playMessageNotificationTone,
  processIncomingMessageAlert,
  setMessageSoundEnabled,
} from '@/shared/notifications/messageSound';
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

export default function ClientMessagesPage() {
  const { user } = useAuth();
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const [threads, setThreads] = useState<DirectMessageThreadDto[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [callMode, setCallMode] = useState<DirectCallMode | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isMessageSoundEnabled());

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setMessageSoundEnabled(next);
    if (next) {
      playMessageNotificationTone(true);
    }
  };

  const loadThreads = useCallback(async () => {
    try {
      const data = await collaborationApi.listMessageThreads();
      setThreads(data);
      processIncomingMessageAlert(data, user);
      setSelectedId((prev) => {
        if (prev && data.some((t) => t.project_id === prev)) return prev;
        return data[0]?.project_id ?? '';
      });
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load your messages.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    bindAudioUnlock();
    void loadThreads();
    const timer = window.setInterval(() => {
      void loadThreads();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [loadThreads]);

  const activeThread =
    threads.find((t) => t.project_id === selectedId) ?? threads[0] ?? null;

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

  const handleSelectThread = (projectId: string) => {
    setSelectedId(projectId);
    void collaborationApi
      .markThreadRead(projectId)
      .then(() => {
        window.dispatchEvent(new Event('cabmora:messages-updated'));
        return loadThreads();
      })
      .catch(() => undefined);
  };

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeThread || !draft.trim() || sending) return;
    setSending(true);
    try {
      await collaborationApi.sendDirectMessage(activeThread.project_id, draft.trim());
      setDraft('');
      await loadThreads();
      window.dispatchEvent(new Event('cabmora:messages-updated'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send your message.');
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
      // ignore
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
    <ClientPortalShell
      title="Messages"
      subtitle="Direct real-time chat with your studio team."
      fixedViewport
    >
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
          Loading your conversations…
        </div>
      ) : threads.length === 0 ? (
        <div className="bg-white border border-ink/10 rounded-2xl p-12 text-center space-y-4">
          <MessageSquare size={34} className="mx-auto text-ink/25" strokeWidth={1.4} />
          <h3 className="font-serif text-[22px] text-ink">No active conversations yet</h3>
          <p className="text-[14px] text-ink/55 max-w-md mx-auto">
            Once you have an active project booked with Cabmora, your direct message thread with
            your studio appears here automatically.
          </p>
          <Link
            to="/contact"
            className="inline-block px-5 py-2.5 rounded-lg bg-ink text-canvas text-[12px] uppercase tracking-[0.14em] font-semibold hover:bg-gold hover:text-ink transition-colors"
          >
            Send an Inquiry
          </Link>
        </div>
      ) : (
        <div className="bg-white border border-ink/10 rounded-2xl overflow-hidden flex flex-col lg:flex-row flex-1 min-h-0">
          <aside className="lg:w-[320px] xl:w-[340px] shrink-0 max-h-[180px] lg:max-h-none lg:h-full border-b lg:border-b-0 lg:border-r border-ink/10 divide-y divide-ink/10 overflow-y-auto overscroll-contain bg-white">
            {threads.map((t) => {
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
                    <span className="font-medium text-[14.5px] text-ink truncate">
                      {t.project_title}
                    </span>
                    {t.unread_count > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-gold text-ink text-[10.5px] font-bold">
                        {t.unread_count}
                      </span>
                    )}
                  </div>
                  <p className="text-[12.5px] text-ink/55 line-clamp-1 mt-1">
                    {t.last_message_preview}
                  </p>
                </button>
              );
            })}
          </aside>

          <section className="flex-1 flex flex-col min-h-0 min-w-0 h-full overflow-hidden">
            {activeThread && (
              <>
                <header className="shrink-0 px-6 py-4 border-b border-ink/10 flex items-center justify-between gap-4 bg-white">
                  <div className="min-w-0">
                    <h2 className="font-serif text-[20px] text-ink leading-tight truncate">
                      {activeThread.project_title}
                    </h2>
                    <p className="text-[12.5px] text-ink/55">Cabmora Studio Team</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleToggleSound}
                      title={
                        soundEnabled
                          ? 'Mute message alert tone'
                          : 'Enable message alert tone (plays preview)'
                      }
                      aria-label={
                        soundEnabled ? 'Mute message alert tone' : 'Enable message alert tone'
                      }
                      className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        soundEnabled
                          ? 'border-ink/15 text-gold-deep hover:border-gold hover:bg-gold/10'
                          : 'border-ink/10 text-ink/40 hover:border-ink/25'
                      }`}
                    >
                      {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                    </button>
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
                      to={`/client/projects/${activeThread.project_id}`}
                      className="px-3.5 py-2 rounded-lg border border-ink/15 text-[12px] font-medium text-ink/75 hover:border-gold hover:text-ink inline-flex items-center gap-1.5"
                    >
                      <FolderOpen size={13} /> View Project
                    </Link>
                  </div>
                </header>

                <div
                  ref={chatScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-6 space-y-4 bg-canvas/40 select-text"
                >
                  {activeThread.messages.length === 0 ? (
                    <div className="py-12 text-center text-[13.5px] text-ink/45">
                      Send a message below to reach your photographer or studio coordinator in real
                      time.
                    </div>
                  ) : (
                    activeThread.messages.map((m) => {
                      const isMe = m.sender_role === 'customer';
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
                              <button
                                type="button"
                                onClick={() => setCallMode(callLink.mode)}
                                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gold text-ink text-[12px] font-semibold hover:bg-gold-dark transition-colors cursor-pointer"
                              >
                                {callLink.mode === 'video' ? (
                                  <Video size={13} />
                                ) : (
                                  <Phone size={13} />
                                )}
                                <span>
                                  Join {callLink.mode === 'video' ? 'Video' : 'Audio'} Call
                                </span>
                              </button>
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
                  className="shrink-0 p-4 border-t border-ink/10 bg-white flex items-center gap-3 select-text"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Write a message to your studio…"
                    className="flex-1 bg-canvas border border-ink/15 rounded-xl px-4 py-2.5 text-[14px] text-ink outline-none focus:border-gold select-text"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="px-5 py-2.5 rounded-xl bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Send size={14} />
                    <span>Send</span>
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {activeThread && (
        <DirectCallModal
          open={Boolean(callMode)}
          mode={callMode}
          projectId={activeThread.project_id}
          projectTitle={activeThread.project_title}
          participantName="Cabmora Studio Team"
          localDisplayName={user?.full_name || user?.email || 'Client'}
          onEndCall={(duration) => void handleEndCall(duration)}
        />
      )}
    </ClientPortalShell>
  );
}

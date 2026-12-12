import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bot, History, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  type AiConversationSummaryDto,
  type BriefingActionItemDto,
  type ClientBriefingDto,
} from '@cabmora/api-client';
import { AiMessageMarkdown } from '@/shared/collaboration/AiMessageMarkdown';

interface ClientAiAssistantPanelProps {
  briefing: ClientBriefingDto;
  compact?: boolean;
}

interface ClientChatMessage {
  id: string;
  sender: 'ai' | 'client';
  text: string;
  links?: BriefingActionItemDto[];
}

const CLIENT_QUICK_PROMPTS = [
  'Give me an update on the project with my creator',
  'Are my gallery photos ready to view?',
  'Show my invoices and balance due',
  'What is the weather and distance for my shoot?',
  'Suggest outfit & pose ideas for my upcoming shoot',
];

export function ClientAiAssistantPanel({ briefing, compact = false }: ClientAiAssistantPanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const welcomeMessage: ClientChatMessage = {
    id: 'welcome',
    sender: 'ai',
    text:
      briefing.summary_text ||
      'Ask anything about your account, invoices, gallery photos, shoot weather, or the project you and your creator are working on.',
    links: briefing.action_items,
  };

  const [conversations, setConversations] = useState<AiConversationSummaryDto[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [messages, setMessages] = useState<ClientChatMessage[]>([welcomeMessage]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const loadConversations = useCallback(async () => {
    try {
      setConversations(await collaborationApi.listAiConversations());
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, sending]);

  const openConversation = async (conv: AiConversationSummaryDto) => {
    setActiveConvId(conv.id);
    setHistoryOpen(false);
    try {
      const detail = await collaborationApi.getAiConversation(conv.id);
      setMessages(
        detail.messages.map((m) => ({
          id: m.id,
          sender: m.sender === 'ai' ? 'ai' : 'client',
          text: m.body,
          links: m.suggested_links,
        })),
      );
    } catch {
      setMessages([welcomeMessage]);
    }
  };

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([welcomeMessage]);
    setHistoryOpen(false);
  };

  const deleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await collaborationApi.deleteAiConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) startNewChat();
    } catch {
      // ignore
    }
  };

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setMessages((prev) => [...prev, { id: `c-${Date.now()}`, sender: 'client', text: trimmed }]);
    setInput('');
    setSending(true);
    try {
      const res = await collaborationApi.chatClientBriefing(trimmed, [], activeConvId);
      if (res.conversation_id) setActiveConvId(res.conversation_id);
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, sender: 'ai', text: res.reply, links: res.suggested_links },
      ]);
      void loadConversations();
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'ai',
          text: err instanceof ApiError ? err.message : 'Could not reach the assistant right now.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendPrompt(input);
  };

  return (
    <div className="flex flex-col h-full bg-white border border-ink/10 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-ink/10 flex items-center justify-between gap-2.5 bg-canvas/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <Bot size={16} className="text-gold-deep shrink-0" />
          <span className="font-serif text-[16px] text-ink truncate">Client Project Assistant</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
              historyOpen
                ? 'bg-ink text-canvas border-ink'
                : 'bg-white border-ink/12 text-ink/70 hover:text-ink'
            }`}
          >
            <History size={12} />
            <span>History ({conversations.length})</span>
          </button>
          <button
            type="button"
            onClick={startNewChat}
            title="New chat"
            className="p-1.5 rounded-lg border border-ink/12 bg-white text-ink/70 hover:text-ink cursor-pointer"
          >
            <Plus size={12} />
          </button>
        </div>
      </div>

      {historyOpen ? (
        <div className={`flex-1 overflow-y-auto p-3 space-y-1.5 bg-canvas/40 ${compact ? 'max-h-[340px]' : ''}`}>
          {conversations.length === 0 ? (
            <p className="text-[12.5px] text-ink/50 text-center py-8">
              No saved chats yet. Your conversations appear here so you can continue anytime.
            </p>
          ) : (
            conversations.map((conv) => (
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
                className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                  conv.id === activeConvId
                    ? 'bg-ink text-canvas border-ink'
                    : 'bg-white border-ink/10 hover:border-gold text-ink'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium truncate">{conv.title}</div>
                  {conv.preview && (
                    <div
                      className={`text-[11px] truncate ${
                        conv.id === activeConvId ? 'text-canvas/65' : 'text-ink/45'
                      }`}
                    >
                      {conv.preview}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Delete conversation"
                  onClick={(e) => void deleteConversation(e, conv.id)}
                  className="p-1 rounded opacity-60 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div ref={scrollRef} className={`flex-1 overflow-y-auto p-4 space-y-3 ${compact ? 'max-h-[340px]' : ''}`}>
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'client' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-[13.5px] space-y-2 ${
                  m.sender === 'client'
                    ? 'bg-ink text-canvas'
                    : 'bg-canvas border border-ink/10 text-ink'
                }`}
              >
                {m.sender === 'client' ? (
                  <p className="whitespace-pre-wrap">{m.text}</p>
                ) : (
                  <AiMessageMarkdown text={m.text} />
                )}
                {m.links && m.links.length > 0 && (
                  <div className="pt-2 border-t border-ink/10 space-y-1">
                    {m.links.map((item, i) => (
                      <Link
                        key={i}
                        to={item.url}
                        className="flex items-center justify-between text-[12px] text-gold-deep hover:underline"
                      >
                        <span>{item.title}</span>
                        <ArrowUpRight size={12} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="bg-canvas border border-ink/10 rounded-xl px-3 py-2 text-[12px] text-ink/55 inline-flex items-center gap-1.5">
                <Sparkles size={13} className="text-gold animate-pulse" />
                <span>Thinking…</span>
              </div>
            </div>
          )}
          {messages.length <= 1 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {CLIENT_QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendPrompt(prompt)}
                  className="px-2.5 py-1 rounded-full bg-white border border-ink/15 hover:border-gold text-[11.5px] text-ink/75 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-3 border-t border-ink/10 flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your project, creator updates, gallery, weather, or invoices…"
          className="flex-1 bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13.5px] outline-none focus:border-gold"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="px-3.5 py-2 rounded-lg bg-ink text-canvas text-[12.5px] font-semibold hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Send size={14} />
        </button>
      </form>
    </div>
  );
}

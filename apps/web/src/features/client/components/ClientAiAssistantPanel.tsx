import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bot, Send } from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  type BriefingActionItemDto,
  type ClientBriefingDto,
} from '@cabmora/api-client';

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

export function ClientAiAssistantPanel({ briefing, compact = false }: ClientAiAssistantPanelProps) {
  const [messages, setMessages] = useState<ClientChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: briefing.summary_text || 'Ask about your projects, galleries, or messages.',
      links: briefing.action_items,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setMessages((prev) => [...prev, { id: `c-${Date.now()}`, sender: 'client', text: trimmed }]);
    setInput('');
    setSending(true);
    try {
      const res = await collaborationApi.chatClientBriefing(trimmed, []);
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, sender: 'ai', text: res.reply, links: res.suggested_links },
      ]);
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

  return (
    <div className="flex flex-col h-full bg-white border border-ink/10 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-ink/10 flex items-center gap-2.5 bg-canvas/50">
        <Bot size={16} className="text-gold-deep" />
        <span className="font-serif text-[16px] text-ink">Client Assistant</span>
      </div>

      <div className={`flex-1 overflow-y-auto p-4 space-y-3 ${compact ? 'max-h-[340px]' : ''}`}>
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
              <p className="whitespace-pre-wrap">{m.text}</p>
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
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t border-ink/10 flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your live projects or galleries…"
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

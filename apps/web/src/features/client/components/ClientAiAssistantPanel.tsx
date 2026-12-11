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

const CLIENT_QUICK_PROMPTS = [
  'Give me an update on the project with my creator',
  'Are my gallery photos ready to view?',
  'Show my invoices and balance due',
  'What is the weather and date for my shoot?',
  'Show latest messages from my creator',
];

export function ClientAiAssistantPanel({ briefing, compact = false }: ClientAiAssistantPanelProps) {
  const [messages, setMessages] = useState<ClientChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text:
        briefing.summary_text ||
        'Ask anything about your account, invoices, gallery photos, or the project you and your creator are working on.',
      links: briefing.action_items,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await sendPrompt(input);
  };

  return (
    <div className="flex flex-col h-full bg-white border border-ink/10 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-ink/10 flex items-center justify-between gap-2.5 bg-canvas/50">
        <div className="flex items-center gap-2.5">
          <Bot size={16} className="text-gold-deep" />
          <span className="font-serif text-[16px] text-ink">Client Project Assistant</span>
        </div>
        <span className="text-[10.5px] text-ink/50">Private to your projects</span>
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

      <form onSubmit={handleSubmit} className="p-3 border-t border-ink/10 flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your project, creator updates, gallery, or invoices…"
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

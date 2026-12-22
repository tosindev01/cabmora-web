import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Bot, Mic, MicOff, Send, Sparkles } from 'lucide-react';
import {
  ApiError,
  collaborationApi,
  type BriefingActionItemDto,
  type CreatorBriefingDto,
} from '@cabmora/api-client';
import type { CreatorGeneratedInvoice } from '@/shared/collaboration/studioWorkspaceStore';
import { useVoiceToText } from '@/shared/ai/useVoiceToText';

interface CreatorAiAssistantPanelProps {
  briefing: CreatorBriefingDto | null;
  compact?: boolean;
  onInvoiceSaved?: (invoice: CreatorGeneratedInvoice) => void;
}

interface ChatMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  links?: BriefingActionItemDto[];
}

const CREATOR_QUICK_PROMPTS = [
  'Summarize my active projects & deadlines',
  'Show my invoices and unpaid balances',
  'Any unread client messages or pending calls?',
  'Check weather & distance for my next shoot',
];

export function CreatorAiAssistantPanel({ briefing, compact = false }: CreatorAiAssistantPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text:
        briefing?.summary_text ||
        'Ask anything about your own projects, clients, bookings, invoices, galleries, weather, or messages.',
      links: briefing?.action_items ?? [],
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const voice = useVoiceToText(input, setInput);

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, sender: 'user', text: trimmed }]);
    setInput('');
    setSending(true);
    try {
      const res = await collaborationApi.chatCreatorBriefing(trimmed, []);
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
        <div className="flex items-center gap-2">
          <Bot size={16} className="text-gold-deep" />
          <span className="font-serif text-[16px] text-ink">Studio AI Assistant</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gold/18 border border-gold/40 text-gold-deep text-[10px] font-semibold">
            <Sparkles size={10} />
            Cabmora AI
          </span>
        </div>
        <span className="text-[10.5px] text-ink/50">Private to your studio</span>
      </div>

      <div className={`flex-1 overflow-y-auto p-4 space-y-3 ${compact ? 'max-h-[340px]' : ''}`}>
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-[13.5px] space-y-2 ${
                m.sender === 'user'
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
            {CREATOR_QUICK_PROMPTS.map((prompt) => (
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
        {sending && (
          <div className="flex justify-start" role="status" aria-live="polite">
            <div className="bg-canvas border border-gold/40 rounded-xl px-3.5 py-2.5 text-[12.5px] text-ink inline-flex items-center gap-2">
              <Sparkles size={13} className="text-gold-deep animate-spin" />
              <span>Cabmora AI is generating your response…</span>
            </div>
          </div>
        )}
      </div>

      {(voice.listening || voice.error) && (
        <div
          className={`px-3 py-1.5 text-[11.5px] border-t border-ink/10 ${
            voice.error ? 'bg-red-500/10 text-red-600' : 'bg-gold/15 text-ink'
          }`}
        >
          {voice.error || 'Listening… edit your transcribed message before sending.'}
        </div>
      )}

      <form
        onSubmit={(e) => {
          if (voice.listening) voice.stopListening();
          void handleSubmit(e);
        }}
        className="p-3 border-t border-ink/10 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={voice.toggleListening}
          disabled={sending}
          aria-label={voice.listening ? 'Stop voice input' : 'Start voice input'}
          title={voice.listening ? 'Stop voice input' : 'Speak to type (Voice-to-Text)'}
          className={`p-2 rounded-lg border transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
            voice.listening
              ? 'bg-red-600 border-red-600 text-white animate-pulse'
              : 'bg-canvas border-ink/15 text-ink/75 hover:border-gold hover:text-ink'
          }`}
        >
          {voice.listening ? <MicOff size={14} /> : <Mic size={14} />}
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Cabmora AI about your studio, or tap the mic to speak…"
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

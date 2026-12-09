import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import { Modal } from '@cabmora/ui';

export type DirectCallMode = 'audio' | 'video';

export function buildCallRoomUrl(projectId: string, mode: DirectCallMode): string {
  const slug = projectId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16) || 'studio';
  const base = `https://meet.jit.si/cabmora-${slug}`;
  return mode === 'audio' ? `${base}#config.startWithVideoMuted=true` : base;
}

export function extractCallLink(body: string): { mode: DirectCallMode; url: string } | null {
  const match = body.match(/https:\/\/meet\.jit\.si\/cabmora-[a-zA-Z0-9#=.]+/);
  if (!match) return null;
  const url = match[0];
  const mode: DirectCallMode =
    url.includes('startWithVideoMuted=true') || body.toLowerCase().includes('audio call')
      ? 'audio'
      : 'video';
  return { mode, url };
}

interface DirectCallModalProps {
  open: boolean;
  mode: DirectCallMode | null;
  projectId: string;
  projectTitle: string;
  participantName: string;
  onEndCall: (durationLabel: string) => void;
}

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function DirectCallModal({
  open,
  mode,
  projectId,
  projectTitle,
  participantName,
  onEndCall,
}: DirectCallModalProps) {
  const [seconds, setSeconds] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);

  useEffect(() => {
    if (!open || !mode) {
      setSeconds(0);
      setMicMuted(false);
      setCamOff(mode === 'audio');
      return;
    }
    setCamOff(mode === 'audio');
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [open, mode]);

  if (!open || !mode) return null;

  const roomUrl = buildCallRoomUrl(projectId, mode);
  const handleEnd = () => onEndCall(formatDuration(seconds));

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) handleEnd();
      }}
      title={mode === 'video' ? `Video Call — ${participantName}` : `Audio Call — ${participantName}`}
      description={projectTitle}
      size="md"
      tone="dark"
    >
      <div className="space-y-6 text-center py-2">
        <div className="mx-auto w-20 h-20 rounded-full bg-gold/20 border-2 border-gold flex items-center justify-center text-gold">
          {mode === 'video' && !camOff ? <Video size={32} /> : <Phone size={32} />}
        </div>

        <div className="space-y-1">
          <div className="font-serif text-[22px] text-white">{participantName}</div>
          <div className="text-[12.5px] text-canvas/65">{projectTitle}</div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[12px] font-mono mt-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>
              {mode === 'video' ? 'Video' : 'Audio'} Call Live • {formatDuration(seconds)}
            </span>
          </div>
        </div>

        <p className="text-[12.5px] text-canvas/65 max-w-sm mx-auto">
          A live join link has been sent to the project chat so {participantName} can join this{' '}
          {mode} call immediately.
        </p>

        <a
          href={roomUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gold text-ink text-[13px] font-semibold hover:bg-gold-dark transition-colors"
        >
          <ExternalLink size={14} />
          <span>Open Live {mode === 'video' ? 'Video' : 'Audio'} Room</span>
        </a>

        <div className="flex items-center justify-center gap-3 pt-2 border-t border-canvas/10">
          <button
            type="button"
            onClick={() => setMicMuted((m) => !m)}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`p-3 rounded-full border transition-colors cursor-pointer ${
              micMuted
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                : 'bg-panel-800 border-canvas/15 text-canvas hover:border-gold'
            }`}
          >
            {micMuted ? <MicOff size={18} /> : <Mic size={18} />}
          </button>

          {mode === 'video' && (
            <button
              type="button"
              onClick={() => setCamOff((c) => !c)}
              aria-label={camOff ? 'Turn camera on' : 'Turn camera off'}
              className={`p-3 rounded-full border transition-colors cursor-pointer ${
                camOff
                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                  : 'bg-panel-800 border-canvas/15 text-canvas hover:border-gold'
              }`}
            >
              {camOff ? <VideoOff size={18} /> : <Video size={18} />}
            </button>
          )}

          <button
            type="button"
            onClick={handleEnd}
            aria-label="End call"
            className="px-5 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <PhoneOff size={16} />
            <span>End Call</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

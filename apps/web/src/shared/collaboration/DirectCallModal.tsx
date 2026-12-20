import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Radio,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { Modal } from '@cabmora/ui';
import { collaborationApi } from '@cabmora/api-client';

export type DirectCallMode = 'audio' | 'video';

export function buildCallRoomId(projectId: string): string {
  const slug = projectId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20) || 'studio';
  return `cabmora-${slug}`;
}

export function buildCallRoomUrl(projectId: string, mode: DirectCallMode): string {
  const room = buildCallRoomId(projectId);
  return `cabmora-call://${room}?mode=${mode}`;
}

export function extractCallLink(body: string): { mode: DirectCallMode; url: string; roomId: string } | null {
  const nativeMatch = body.match(/cabmora-call:\/\/([a-zA-Z0-9_-]+)(?:\?mode=(audio|video))?/);
  if (nativeMatch) {
    const roomId = nativeMatch[1]!;
    const mode: DirectCallMode =
      nativeMatch[2] === 'video' || body.toLowerCase().includes('video call') ? 'video' : 'audio';
    return { mode, url: nativeMatch[0], roomId };
  }
  const legacyMatch = body.match(/https:\/\/meet\.jit\.si\/(cabmora-[a-zA-Z0-9]+)/);
  if (legacyMatch) {
    const mode: DirectCallMode =
      body.includes('startWithVideoMuted=true') || body.toLowerCase().includes('audio call')
        ? 'audio'
        : 'video';
    return { mode, url: legacyMatch[0], roomId: legacyMatch[1]! };
  }
  return null;
}

interface DirectCallModalProps {
  open: boolean;
  mode: DirectCallMode | null;
  projectId: string;
  projectTitle: string;
  participantName: string;
  localDisplayName?: string;
  onEndCall: (durationLabel: string) => void;
}

type ConnectionPhase = 'initializing' | 'waiting' | 'connecting' | 'connected' | 'error';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildSignalingWsUrl(roomId: string, peerId: string, name: string, mode: DirectCallMode): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({
    peer_id: peerId,
    name: name || 'Participant',
    mode,
  });
  return `${proto}//${window.location.host}/api/v1/calls/ws/${encodeURIComponent(roomId)}?${params.toString()}`;
}

/**
 * Built-in Cabmora Connect Peer-to-Peer WebRTC Audio & Video Call Modal.
 * Uses Cabmora API WebSockets for signaling — zero external Jitsi/login accounts required.
 */
export function DirectCallModal({
  open,
  mode,
  projectId,
  projectTitle,
  participantName,
  localDisplayName = 'Cabmora Member',
  onEndCall,
}: DirectCallModalProps) {
  const [seconds, setSeconds] = useState(0);
  const [phase, setPhase] = useState<ConnectionPhase>('initializing');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remoteName, setRemoteName] = useState<string>(participantName);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const secondsRef = useRef(0);

  useEffect(() => {
    secondsRef.current = seconds;
  }, [seconds]);

  useEffect(() => {
    if (!open || !mode) {
      setSeconds(0);
      setPhase('initializing');
      setErrorMsg(null);
      setHasRemoteVideo(false);
      return;
    }

    let cancelled = false;
    setSeconds(0);
    setMicMuted(false);
    setCamOff(mode === 'audio');
    setRemoteName(participantName);
    setPhase('initializing');
    setErrorMsg(null);
    setHasRemoteVideo(false);

    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    const roomId = buildCallRoomId(projectId);
    const peerId = `p-${Math.random().toString(36).slice(2, 10)}`;

    const cleanupMediaAndRtc = () => {
      try {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'hangup' }));
        }
        wsRef.current?.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
      try {
        pcRef.current?.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    };

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Your browser does not support WebRTC microphone/camera access.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: mode === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current && mode === 'video') {
          localVideoRef.current.srcObject = stream;
        }

        let activeIceServers = ICE_SERVERS;
        try {
          const iceRes = await collaborationApi.getCallIceServers();
          if (Array.isArray(iceRes.ice_servers) && iceRes.ice_servers.length > 0) {
            activeIceServers = iceRes.ice_servers;
          }
        } catch {
          // Keep default public STUN servers
        }

        const createPeerConnection = (ws: WebSocket, targetPeerId?: string) => {
          if (pcRef.current) {
            try {
              pcRef.current.close();
            } catch {
              // ignore
            }
          }
          const pc = new RTCPeerConnection({ iceServers: activeIceServers });
          pcRef.current = pc;

          for (const track of stream.getTracks()) {
            pc.addTrack(track, stream);
          }

          pc.onicecandidate = (ev) => {
            if (ev.candidate && ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'ice-candidate',
                  target: targetPeerId,
                  candidate: ev.candidate,
                }),
              );
            }
          };

          pc.ontrack = (ev) => {
            const remoteStream = ev.streams[0] ?? new MediaStream([ev.track]);
            if (remoteVideoRef.current) {
              remoteVideoRef.current.srcObject = remoteStream;
            }
            if (remoteAudioRef.current) {
              remoteAudioRef.current.srcObject = remoteStream;
              void remoteAudioRef.current.play().catch(() => undefined);
            }
            if (remoteStream.getVideoTracks().length > 0) {
              setHasRemoteVideo(true);
            }
            setPhase('connected');
          };

          pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'connected') {
              setPhase('connected');
            } else if (pc.connectionState === 'connecting') {
              setPhase('connecting');
            } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
              setPhase('waiting');
            }
          };

          return pc;
        };

        const ws = new WebSocket(buildSignalingWsUrl(roomId, peerId, localDisplayName, mode));
        wsRef.current = ws;

        const keepAlive = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);

        ws.onopen = () => {
          if (!cancelled) setPhase('waiting');
        };

        ws.onerror = () => {
          if (!cancelled) {
            setErrorMsg('Could not connect to Cabmora Call signaling server. Please retry.');
            setPhase('error');
          }
        };

        ws.onclose = () => {
          window.clearInterval(keepAlive);
        };

        ws.onmessage = async (event) => {
          if (cancelled) return;
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(String(event.data));
          } catch {
            return;
          }

          const type = String(msg.type || '');
          const from = typeof msg.from === 'string' ? msg.from : undefined;
          const fromName = typeof msg.from_name === 'string' ? msg.from_name : undefined;

          if (type === 'room-state') {
            const peers = Array.isArray(msg.peers) ? msg.peers : [];
            if (peers.length > 0) {
              const target = peers[0] as { peer_id?: string; name?: string };
              if (target.name) setRemoteName(target.name);
              setPhase('connecting');
              const pc = createPeerConnection(ws, target.peer_id);
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              ws.send(
                JSON.stringify({
                  type: 'offer',
                  target: target.peer_id,
                  sdp: offer,
                }),
              );
            } else {
              setPhase('waiting');
            }
          } else if (type === 'peer-joined') {
            if (typeof msg.name === 'string' && msg.name) setRemoteName(msg.name);
            setPhase('connecting');
          } else if (type === 'offer' && msg.sdp) {
            if (fromName) setRemoteName(fromName);
            setPhase('connecting');
            const pc = createPeerConnection(ws, from);
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            ws.send(
              JSON.stringify({
                type: 'answer',
                target: from,
                sdp: answer,
              }),
            );
          } else if (type === 'answer' && msg.sdp && pcRef.current) {
            await pcRef.current.setRemoteDescription(
              new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit),
            );
          } else if (type === 'ice-candidate' && msg.candidate && pcRef.current) {
            try {
              await pcRef.current.addIceCandidate(
                new RTCIceCandidate(msg.candidate as RTCIceCandidateInit),
              );
            } catch {
              // ignore late ICE candidate race
            }
          } else if (type === 'peer-left' || type === 'hangup') {
            setHasRemoteVideo(false);
            setPhase('waiting');
          }
        };
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Microphone/camera permission was denied. Allow access in your browser to call.',
          );
          setPhase('error');
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      cleanupMediaAndRtc();
    };
  }, [open, mode, projectId, participantName, localDisplayName]);

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
  };

  const toggleCamera = () => {
    const next = !camOff;
    setCamOff(next);
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = !next;
    });
  };

  if (!open || !mode) return null;

  const handleEnd = () => {
    onEndCall(formatDuration(secondsRef.current));
  };

  const statusText =
    phase === 'connected'
      ? `Connected • ${formatDuration(seconds)}`
      : phase === 'connecting'
        ? 'Connecting WebRTC audio/video…'
        : phase === 'waiting'
          ? `Waiting for ${remoteName} to join… (${formatDuration(seconds)})`
          : phase === 'error'
            ? 'Connection Issue'
            : 'Requesting microphone & camera…';

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) handleEnd();
      }}
      title={mode === 'video' ? `Cabmora Video Call — ${remoteName}` : `Cabmora Voice Call — ${remoteName}`}
      description={projectTitle}
      size={mode === 'video' ? 'lg' : 'md'}
      tone="dark"
    >
      <div className="space-y-5 py-1">
        {/* Hidden audio element ensures audio plays reliably on all browsers even in audio-only mode */}
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

        {mode === 'video' ? (
          <div className="relative rounded-2xl overflow-hidden bg-noir border border-canvas/15 aspect-video flex items-center justify-center">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover ${hasRemoteVideo ? 'block' : 'hidden'}`}
            />
            {!hasRemoteVideo && (
              <div className="text-center space-y-2.5 px-6">
                <div className="mx-auto w-20 h-20 rounded-full bg-gold/20 border-2 border-gold flex items-center justify-center text-gold">
                  <Video size={32} />
                </div>
                <div className="font-serif text-[20px] text-white">{remoteName}</div>
                <div className="text-[12.5px] text-canvas/65">{statusText}</div>
              </div>
            )}

            {/* Local Picture-in-Picture preview */}
            <div className="absolute bottom-3 right-3 w-36 sm:w-44 aspect-video rounded-xl overflow-hidden border border-gold/40 bg-forest-dark shadow-xl">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover ${camOff ? 'hidden' : 'block'}`}
              />
              {camOff && (
                <div className="w-full h-full flex items-center justify-center text-canvas/55 text-[11px]">
                  Camera Off
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="text-center space-y-4 py-4">
            <div className="relative mx-auto w-24 h-24 rounded-full bg-gold/20 border-2 border-gold flex items-center justify-center text-gold">
              {phase === 'connected' && (
                <span className="absolute inset-0 rounded-full border-2 border-emerald-400/60 animate-ping" />
              )}
              {phase === 'connected' ? <Volume2 size={36} /> : <Phone size={34} />}
            </div>
            <div className="space-y-1">
              <div className="font-serif text-[22px] text-white">{remoteName}</div>
              <div className="text-[12.5px] text-canvas/65">{projectTitle}</div>
            </div>
          </div>
        )}

        {/* Live Status Pill */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-[12px] font-mono ${
              phase === 'connected'
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : phase === 'error'
                  ? 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                  : 'bg-gold/15 border-gold/35 text-gold'
            }`}
          >
            <Radio size={13} className={phase === 'connected' ? 'animate-pulse' : ''} />
            <span>{statusText}</span>
          </div>

          {errorMsg ? (
            <p className="text-[12.5px] text-rose-300 max-w-md">{errorMsg}</p>
          ) : (
            <p className="text-[12px] text-canvas/60 max-w-md">
              Built-in Cabmora Connect WebRTC call — encrypted peer-to-peer with no external login.
              {phase === 'waiting' &&
                ` A join button was sent to ${participantName} in the project chat.`}
            </p>
          )}
        </div>

        {/* Call Controls */}
        <div className="flex items-center justify-center gap-3 pt-3 border-t border-canvas/10">
          <button
            type="button"
            onClick={toggleMic}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`p-3.5 rounded-full border transition-colors cursor-pointer ${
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
              onClick={toggleCamera}
              aria-label={camOff ? 'Turn camera on' : 'Turn camera off'}
              className={`p-3.5 rounded-full border transition-colors cursor-pointer ${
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
            className="px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <PhoneOff size={16} />
            <span>End Call</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

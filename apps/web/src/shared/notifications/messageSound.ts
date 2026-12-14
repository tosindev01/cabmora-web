import type { DirectMessageThreadDto } from '@cabmora/api-client';

const SOUND_PREF_KEY = 'cabmora_message_sound_enabled';

let audioCtx: AudioContext | null = null;
let unlockBound = false;
let initializedForUser: string | null = null;
const seenMessageIds = new Set<string>();
let lastChimeAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  return audioCtx;
}

/** Unlock Web Audio on first user interaction so incoming message tones play reliably. */
export function bindAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export function isMessageSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setMessageSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new Event('cabmora:sound-pref-changed'));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Play a warm, pleasant two-tone notification chime using Web Audio API.
 * Pass `force = true` when testing the tone directly from a user click.
 */
export function playMessageNotificationTone(force = false): void {
  if (!force && !isMessageSoundEnabled()) return;
  const nowMs = Date.now();
  if (!force && nowMs - lastChimeAt < 1200) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const triggerNotes = () => {
    lastChimeAt = Date.now();
    const start = ctx.currentTime + 0.01;

    // Two-note ascending chime (A5 -> E6) with gentle harmonic shimmer
    const notes: { freq: number; offset: number; duration: number; gain: number }[] = [
      { freq: 880, offset: 0, duration: 0.22, gain: 0.14 },
      { freq: 1318.51, offset: 0.11, duration: 0.34, gain: 0.16 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const amp = ctx.createGain();
      const harmAmp = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, start + note.offset);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(note.freq * 2, start + note.offset);

      amp.gain.setValueAtTime(0.0001, start + note.offset);
      amp.gain.exponentialRampToValueAtTime(note.gain, start + note.offset + 0.018);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.duration);

      harmAmp.gain.setValueAtTime(0.0001, start + note.offset);
      harmAmp.gain.exponentialRampToValueAtTime(note.gain * 0.18, start + note.offset + 0.015);
      harmAmp.gain.exponentialRampToValueAtTime(0.0001, start + note.offset + note.duration * 0.7);

      osc.connect(amp);
      harmonic.connect(harmAmp);
      amp.connect(ctx.destination);
      harmAmp.connect(ctx.destination);

      osc.start(start + note.offset);
      harmonic.start(start + note.offset);
      osc.stop(start + note.offset + note.duration + 0.02);
      harmonic.stop(start + note.offset + note.duration + 0.02);
    }
  };

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(triggerNotes)
      .catch(() => undefined);
  } else {
    triggerNotes();
  }
}

/**
 * Inspect polled direct message threads and play a tone once whenever any brand-new
 * incoming message arrives from the other party (shared deduplication across sidebar & pages).
 */
export function processIncomingMessageAlert(
  threads: DirectMessageThreadDto[],
  viewer: { id?: string | null; role?: string | null } | null | undefined,
): void {
  if (!viewer?.id) return;
  bindAudioUnlock();

  const viewerKey = `${viewer.id}:${viewer.role ?? ''}`;
  if (initializedForUser !== viewerKey) {
    initializedForUser = viewerKey;
    seenMessageIds.clear();
    for (const thread of threads) {
      for (const msg of thread.messages) {
        seenMessageIds.add(msg.id);
      }
    }
    return;
  }

  const isCustomerViewer = viewer.role === 'customer';
  let hasNewIncoming = false;

  for (const thread of threads) {
    for (const msg of thread.messages) {
      if (seenMessageIds.has(msg.id)) continue;
      seenMessageIds.add(msg.id);

      const isFromSelf =
        (msg.sender_id && viewer.id && msg.sender_id === viewer.id) ||
        (isCustomerViewer ? msg.sender_role === 'customer' : msg.sender_role !== 'customer');

      if (!isFromSelf) {
        hasNewIncoming = true;
      }
    }
  }

  if (hasNewIncoming) {
    playMessageNotificationTone(false);
  }
}

import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { ShieldAlert, Eye, Lock } from 'lucide-react';
import { collaborationApi } from '@cabmora/api-client';

interface ClientScreenSecurityShieldProps {
  children: ReactNode;
  clientLabel?: string;
  /** Controlled by project settings; defaults to true when omitted. */
  disableScreenshots?: boolean;
  /**
   * When true (gallery & shared link views), also instantly shields the screen
   * whenever the window loses focus (e.g. Snipping Tool / macOS Screenshot /
   * external capture overlay) or right-click is triggered anywhere outside inputs.
   */
  strictGalleryShield?: boolean;
}

const SESSION_TOKEN_KEY = 'cabmora_client_guard_session_v1';

function getOrCreateSessionToken(): string {
  if (typeof window === 'undefined') return 'client-guard-token';
  try {
    const existing = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (existing) return existing;
    const created = `cabmora-sec-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(SESSION_TOKEN_KEY, created);
    return created;
  } catch {
    return 'client-guard-token';
  }
}

function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return Boolean(
    el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable ||
      el.closest('input, textarea, select, [contenteditable="true"]'),
  );
}

/**
 * Multi-layer client & shared-link anti-screenshot protection shield:
 * - Instant 0ms privacy blackout on PrintScreen, macOS Cmd+Shift (pre-emptive
 *   before 3/4/5 reaches OS), Windows Win+Shift+S, Ctrl/Cmd+P, Ctrl/Cmd+S,
 *   and DevTools shortcuts.
 * - Instant blackout on window blur / tab hide / beforeprint so external
 *   snipping tools and app switchers capture only a solid black shield.
 * - Blocks right-click saving, drag-saving, print output, and iOS/Android
 *   long-press "Save to Photos" menus on all images & videos.
 */
export function ClientScreenSecurityShield({
  children,
  clientLabel,
  disableScreenshots = true,
  strictGalleryShield = false,
}: ClientScreenSecurityShieldProps) {
  const styleId = useId();
  const [sessionToken] = useState(getOrCreateSessionToken);
  const [isScreenBlackedOut, setIsScreenBlackedOut] = useState(false);
  const [isTransientVeil, setIsTransientVeil] = useState(false);
  const [lockoutReason, setLockoutReason] = useState<string>(
    'Screenshots and screen capture are disabled for this gallery.',
  );

  const triggerBlackout = useCallback(
    (eventType: 'screenshot_shortcut' | 'context_menu', reason: string) => {
      if (!disableScreenshots) return;
      setIsScreenBlackedOut(true);
      setLockoutReason(reason);

      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText('Protected content — screenshots are disabled by the studio.')
          .catch(() => undefined);
      }

      const route = typeof window !== 'undefined' ? window.location.pathname : '/client';
      void collaborationApi
        .recordScreenSecurityViolation({
          event_type: eventType,
          route,
          details: reason,
          session_token: sessionToken,
        })
        .catch(() => undefined);
    },
    [disableScreenshots, sessionToken],
  );

  useEffect(() => {
    if (!disableScreenshots) {
      setIsScreenBlackedOut(false);
      setIsTransientVeil(false);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const inInput = isEditableElement(e.target);

      // 1. PrintScreen (Windows / Linux)
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Screenshots are disabled for this gallery by the creator.',
        );
        return;
      }

      // 2. Pre-emptive instant veil when Meta+Shift (macOS Cmd+Shift / Win+Shift) is held
      //    This fires BEFORE macOS intercepts Cmd+Shift+3/4/5 or Windows intercepts Win+Shift+S!
      if (!inInput && e.metaKey && e.shiftKey) {
        setIsTransientVeil(true);
        if (['3', '4', '5', '6', 's'].includes(key)) {
          e.preventDefault();
          triggerBlackout(
            'screenshot_shortcut',
            'Screen capture shortcuts are disabled for this gallery.',
          );
          return;
        }
      }

      // 3. Print (Ctrl/Cmd+P), Save Page (Ctrl/Cmd+S), View Source (Ctrl/Cmd+U)
      if ((e.ctrlKey || e.metaKey) && ['p', 's', 'u'].includes(key)) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Saving, printing, and screen capture are disabled for this gallery.',
        );
        return;
      }

      // 4. Ctrl+Shift+S (Firefox/Edge/browser screenshot)
      if (e.ctrlKey && e.shiftKey && key === 's') {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Browser screenshot tools are disabled for this gallery.',
        );
        return;
      }

      // 5. DevTools inspection shortcuts (F12, Ctrl/Cmd+Shift+I/J/C, Cmd+Opt+I/J/C)
      if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        (e.metaKey && e.altKey && ['i', 'j', 'c'].includes(key))
      ) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Inspecting or extracting protected gallery media is disabled.',
        );
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Screenshots are disabled for this gallery by the creator.',
        );
        return;
      }
      if (!e.metaKey || !e.shiftKey) {
        setIsTransientVeil(false);
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableElement(e.target)) return;
      const target = e.target as HTMLElement | null;
      const onMedia = Boolean(
        target &&
          (target.tagName === 'IMG' || target.tagName === 'VIDEO' || target.closest('img, video')),
      );
      if (onMedia || strictGalleryShield) {
        e.preventDefault();
        if (onMedia) {
          triggerBlackout(
            'context_menu',
            'Right-clicking and saving gallery photographs is disabled.',
          );
        }
      }
    };

    const handleBeforePrint = () => {
      triggerBlackout(
        'screenshot_shortcut',
        'Printing protected gallery media is disabled.',
      );
    };

    // Instant shield when window loses focus (Snipping Tool, macOS Screenshot toolbar, app switcher)
    const handleBlur = () => {
      if (strictGalleryShield) {
        setIsTransientVeil(true);
      }
    };

    const handleFocus = () => {
      setIsTransientVeil(false);
    };

    const handleVisibilityChange = () => {
      if (document.hidden && strictGalleryShield) {
        setIsTransientVeil(true);
      } else if (!document.hidden) {
        setIsTransientVeil(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp, { capture: true });
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('contextmenu', handleContextMenu, { capture: true });

    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp, { capture: true });
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('contextmenu', handleContextMenu, { capture: true });
    };
  }, [disableScreenshots, strictGalleryShield, triggerBlackout]);

  if (!disableScreenshots) {
    return <>{children}</>;
  }

  const shieldActive = isScreenBlackedOut || isTransientVeil;

  return (
    <div
      className="relative cabmora-protected-surface"
      onCopy={(e) => {
        if (isEditableElement(e.target)) return;
        e.preventDefault();
      }}
      onDragStart={(e) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'IMG' || target.tagName === 'VIDEO')) {
          e.preventDefault();
        }
      }}
    >
      {/* Print, Drag & Mobile Long-Press Blocker Stylesheet */}
      <style id={styleId}>{`
        .cabmora-protected-surface img,
        .cabmora-protected-surface video {
          -webkit-touch-callout: none !important;
          -webkit-user-select: none !important;
          user-select: none !important;
          -webkit-user-drag: none !important;
        }
        @media print {
          html, body, body * {
            display: none !important;
            visibility: hidden !important;
          }
          body::after {
            content: "SCREENSHOTS & PRINTING DISABLED FOR THIS GALLERY";
            display: block !important;
            visibility: visible !important;
            padding: 4rem;
            font-size: 20px;
            text-align: center;
          }
        }
      `}</style>

      {/* Main Protected Content — 0ms instant blackout when triggered (no animation lag) */}
      <div
        className={
          shieldActive ? 'opacity-0 invisible pointer-events-none select-none' : 'relative'
        }
      >
        {children}
      </div>

      {/* Transient Instant Privacy Curtain (when window blurs or Cmd+Shift held) */}
      {isTransientVeil && !isScreenBlackedOut && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[190] bg-noir-deep text-canvas flex flex-col items-center justify-center p-6 text-center select-none"
        >
          <div className="max-w-sm space-y-3">
            <Lock size={28} className="mx-auto text-gold" />
            <div className="font-serif text-[20px] font-semibold text-white">
              Protected Gallery View
            </div>
            <p className="text-[13px] text-canvas/70">
              {clientLabel ? `${clientLabel} — ` : ''}Click back into this window to continue
              viewing. Screenshots and screen capture are disabled.
            </p>
          </div>
        </div>
      )}

      {/* Full Lockout Dialog (triggered on blocked screenshot/print/save/devtools attempt) */}
      {isScreenBlackedOut && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cabmora-screenshot-lockout-title"
          className="fixed inset-0 z-[200] bg-noir-deep text-canvas flex flex-col items-center justify-center p-6 text-center select-none"
        >
          <div className="max-w-md w-full bg-forest-dark border border-gold/35 rounded-3xl p-8 space-y-5 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-gold/15 border border-gold/35 text-gold flex items-center justify-center mx-auto">
              <ShieldAlert size={28} />
            </div>

            <div className="space-y-2">
              <h2
                id="cabmora-screenshot-lockout-title"
                className="font-serif text-[24px] font-bold text-white leading-snug"
              >
                Screenshots Disabled
              </h2>
              <p className="text-[13.5px] text-canvas/75 leading-relaxed">{lockoutReason}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsScreenBlackedOut(false);
                setIsTransientVeil(false);
              }}
              className="w-full py-3 px-6 rounded-xl bg-gold text-ink font-semibold text-[13.5px] hover:bg-gold-dark flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-colors"
            >
              <Eye size={16} />
              <span>Return to Gallery</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

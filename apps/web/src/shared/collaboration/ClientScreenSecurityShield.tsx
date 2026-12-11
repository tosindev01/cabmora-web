import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert, Eye, Lock } from 'lucide-react';
import { collaborationApi } from '@cabmora/api-client';

interface ClientScreenSecurityShieldProps {
  children: ReactNode;
  clientLabel?: string;
  /** Controlled by project settings; defaults to true when omitted. */
  disableScreenshots?: boolean;
  /**
   * When true (client portal & shared gallery views), also instantly shields the
   * screen whenever the window loses focus, the desktop cursor leaves the viewport
   * (e.g. moving to Taskbar / Dock / Menu Bar / Snipping Tool / browser extensions),
   * or right-click is triggered anywhere outside inputs.
   */
  strictGalleryShield?: boolean;
}

const SESSION_TOKEN_KEY = 'cabmora_client_guard_session_v1';
const LOCK_CLASS = 'cabmora-shield-locked';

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

function isFinePointerDevice(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(pointer: fine)').matches;
}

/**
 * Portal-proof, 0ms synchronous client & shared-link anti-screenshot shield:
 *
 * 1. Synchronous DOM blackout (`html.cabmora-shield-locked` + forced paint flush)
 *    runs immediately inside DOM event handlers BEFORE React re-renders, hiding
 *    every element in `document.body` (including Radix fullscreen lightbox modals).
 * 2. Instant blackout on `Meta` (Cmd / Win) keydown, and latches a full lockout
 *    on `Meta+Shift` (in either key order!) so macOS `Cmd+Shift+3/4/5` and
 *    Windows `Win+Shift+S` stay completely black even after releasing keys to
 *    drag a screenshot selection box.
 * 3. Instant blackout on `PrintScreen` (keydown + keyup), `Ctrl/Cmd+P/S/U`,
 *    `Ctrl+Shift+S`, DevTools (`F12`, `Cmd/Ctrl+Shift+I/J/C`, `Cmd+Opt+I/J/C`),
 *    `window.blur`, `visibilitychange`, `!document.hasFocus()`, `beforeprint`,
 *    and desktop cursor leaving the viewport (`mouseleave` toward Taskbar/Dock/
 *    Menu Bar/Snipping Tool/browser extensions).
 * 4. Blocks right-click saving, drag-saving, print output, and mobile long-press
 *    "Save to Photos" menus on all images & videos.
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

  const lockedRef = useRef(false);
  const metaReleaseTimerRef = useRef<number | null>(null);
  const syncVeilRef = useRef<HTMLDivElement | null>(null);

  /**
   * Synchronously hides the entire document (including fullscreen modal portals)
   * and flips the pre-mounted native veil visible in <1ms without waiting for React.
   */
  const applySyncDomShield = useCallback((show: boolean) => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle(LOCK_CLASS, show);
    if (syncVeilRef.current) {
      syncVeilRef.current.style.display = show ? 'flex' : 'none';
    }
    // Force synchronous style/layout flush so OS screen grabbers see the black frame immediately
    if (show) {
      void document.documentElement.offsetHeight;
    }
  }, []);

  const triggerBlackout = useCallback(
    (eventType: 'screenshot_shortcut' | 'context_menu', reason: string) => {
      if (!disableScreenshots) return;
      if (metaReleaseTimerRef.current !== null) {
        window.clearTimeout(metaReleaseTimerRef.current);
        metaReleaseTimerRef.current = null;
      }
      lockedRef.current = true;
      applySyncDomShield(true);
      setIsScreenBlackedOut(true);
      setIsTransientVeil(false);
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
    [applySyncDomShield, disableScreenshots, sessionToken],
  );

  const engageTransientVeil = useCallback(() => {
    if (!disableScreenshots) return;
    if (metaReleaseTimerRef.current !== null) {
      window.clearTimeout(metaReleaseTimerRef.current);
      metaReleaseTimerRef.current = null;
    }
    applySyncDomShield(true);
    setIsTransientVeil(true);
  }, [applySyncDomShield, disableScreenshots]);

  const releaseTransientVeil = useCallback(() => {
    if (lockedRef.current) return;
    if (typeof document !== 'undefined' && (!document.hasFocus() || document.hidden)) {
      return;
    }
    applySyncDomShield(false);
    setIsTransientVeil(false);
  }, [applySyncDomShield]);

  const dismissLockout = useCallback(() => {
    lockedRef.current = false;
    setIsScreenBlackedOut(false);
    setIsTransientVeil(false);
    applySyncDomShield(false);
  }, [applySyncDomShield]);

  useEffect(() => {
    if (!disableScreenshots) {
      lockedRef.current = false;
      applySyncDomShield(false);
      setIsScreenBlackedOut(false);
      setIsTransientVeil(false);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const inInput = isEditableElement(e.target);

      // 1. PrintScreen (Windows / Linux — single key, Alt+PrtScn, Win+PrtScn)
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Screenshots are disabled for this gallery by the creator.',
        );
        return;
      }

      // 2. Meta+Shift (macOS Cmd+Shift+3/4/5 & Windows Win+Shift+S) — LATCH FULL LOCKOUT!
      //    macOS/Windows swallow the final 3/4/5/S key at the OS level, so latching lockout
      //    on Meta+Shift guarantees the screen stays pitch black even after releasing keys
      //    to drag a screenshot selection crosshair.
      const isMetaKey = e.key === 'Meta' || e.key === 'OS' || e.metaKey;
      const isShiftKey = e.key === 'Shift' || e.shiftKey;

      if (isMetaKey && isShiftKey) {
        const isSafeTextEditKey =
          inInput &&
          ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'home', 'end', 'z'].includes(key);
        if (!isSafeTextEditKey) {
          e.preventDefault();
          triggerBlackout(
            'screenshot_shortcut',
            'Screen capture shortcuts are disabled for this gallery.',
          );
          return;
        }
      }

      // 3. Pre-emptive 0ms synchronous veil the instant Meta (Cmd or Win) is pressed down
      //    outside of a text input — blanks the screen BEFORE Shift+3/4/5/S arrives.
      if (!inInput && isMetaKey) {
        engageTransientVeil();
      }

      // 4. Print (Ctrl/Cmd+P), Save Page (Ctrl/Cmd+S), View Source (Ctrl/Cmd+U)
      if ((e.ctrlKey || e.metaKey) && ['p', 's', 'u'].includes(key)) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Saving, printing, and screen capture are disabled for this gallery.',
        );
        return;
      }

      // 5. Ctrl+Shift+S (Firefox / Edge / ShareX / browser screenshot) or Win+G (Xbox Game Bar)
      if (
        (e.ctrlKey && e.shiftKey && key === 's') ||
        (e.metaKey && !inInput && ['g', '3', '4', '5', '6'].includes(key))
      ) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Screen capture and recording tools are disabled for this gallery.',
        );
        return;
      }

      // 6. DevTools inspection shortcuts (F12, Ctrl/Cmd+Shift+I/J/C, Cmd+Opt+I/J/C)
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
      // If Meta alone was tapped (without Shift triggering a full lockout), briefly hold
      // the black veil for 350ms in case an OS shortcut is completing, then restore if focused.
      if ((e.key === 'Meta' || e.key === 'OS') && !lockedRef.current) {
        if (metaReleaseTimerRef.current !== null) {
          window.clearTimeout(metaReleaseTimerRef.current);
        }
        metaReleaseTimerRef.current = window.setTimeout(() => {
          metaReleaseTimerRef.current = null;
          releaseTransientVeil();
        }, 350);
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

    // Instant 0ms shield when window loses focus (Snipping Tool, macOS Screenshot toolbar,
    // Spotlight, mobile Control Center / Quick Settings / Recent Apps switcher / Screen Recorder)
    const handleBlur = () => {
      if (strictGalleryShield) {
        engageTransientVeil();
      }
    };

    const handleFocus = () => {
      releaseTransientVeil();
    };

    const handleVisibilityChange = () => {
      if (document.hidden && strictGalleryShield) {
        engageTransientVeil();
      } else if (!document.hidden) {
        releaseTransientVeil();
      }
    };

    // Mobile Page Lifecycle hooks: blacks out the Recents / App Switcher snapshot
    // and Chrome Android freeze/pagehide transitions in 0ms
    const handlePageHide = () => {
      if (strictGalleryShield) {
        engageTransientVeil();
      }
    };

    const handlePageShow = () => {
      releaseTransientVeil();
    };

    // Mobile 3-finger screenshot swipe (Android: Tecno, Infinix, Xiaomi, Oppo, OnePlus,
    // Realme, Vivo, Samsung) & Samsung Palm Swipe to Capture (large touch radius)
    const handleTouchGuard = (e: TouchEvent) => {
      if (e.touches.length >= 3) {
        if (e.cancelable) e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Multi-finger screenshot gestures are disabled for this gallery.',
        );
        return;
      }
      for (let i = 0; i < e.touches.length; i += 1) {
        const touch = e.touches[i];
        if (touch && (touch.radiusX > 48 || touch.radiusY > 48)) {
          if (e.cancelable) e.preventDefault();
          triggerBlackout(
            'screenshot_shortcut',
            'Palm-swipe and screen capture gestures are disabled for this gallery.',
          );
          return;
        }
      }
    };

    const handleSelectStart = (e: Event) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    };

    // Desktop cursor leaving the webpage viewport (e.g. moving to Windows Taskbar,
    // macOS Dock / Menu Bar, Chrome toolbar screenshot extensions, or external snipping apps)
    const handleMouseLeave = () => {
      if (!strictGalleryShield || !isFinePointerDevice()) return;
      if (isEditableElement(document.activeElement)) return;
      engageTransientVeil();
    };

    const handleMouseEnter = () => {
      if (!strictGalleryShield) return;
      releaseTransientVeil();
    };

    // Periodic focus guard: catches OS overlays (mobile Control Center / Quick Settings /
    // desktop snipping tools) that steal focus without emitting blur
    const focusPollId = strictGalleryShield
      ? window.setInterval(() => {
          if (!document.hasFocus() || document.hidden) {
            engageTransientVeil();
          }
        }, 200)
      : null;

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp, { capture: true });
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('freeze', handlePageHide);
    document.addEventListener('resume', handlePageShow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('contextmenu', handleContextMenu, { capture: true });
    document.addEventListener('touchstart', handleTouchGuard, { capture: true, passive: false });
    document.addEventListener('touchmove', handleTouchGuard, { capture: true, passive: false });
    document.addEventListener('selectstart', handleSelectStart, { capture: true });
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    document.documentElement.addEventListener('mouseenter', handleMouseEnter);

    return () => {
      if (focusPollId !== null) window.clearInterval(focusPollId);
      if (metaReleaseTimerRef.current !== null) {
        window.clearTimeout(metaReleaseTimerRef.current);
        metaReleaseTimerRef.current = null;
      }
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp, { capture: true });
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('freeze', handlePageHide);
      document.removeEventListener('resume', handlePageShow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('contextmenu', handleContextMenu, { capture: true });
      document.removeEventListener('touchstart', handleTouchGuard, { capture: true });
      document.removeEventListener('touchmove', handleTouchGuard, { capture: true });
      document.removeEventListener('selectstart', handleSelectStart, { capture: true });
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      document.documentElement.removeEventListener('mouseenter', handleMouseEnter);
      applySyncDomShield(false);
    };
  }, [
    applySyncDomShield,
    disableScreenshots,
    engageTransientVeil,
    releaseTransientVeil,
    strictGalleryShield,
    triggerBlackout,
  ]);

  if (!disableScreenshots) {
    return <>{children}</>;
  }

  const shieldActive = isScreenBlackedOut || isTransientVeil;

  const safeWatermarkLabel = (clientLabel || 'CABMORA')
    .slice(0, 22)
    .toUpperCase()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const mobileWatermarkSvg = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="190" viewBox="0 0 260 190">
      <g transform="rotate(-28 130 95)" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" letter-spacing="2">
        <text x="12" y="88" fill="rgba(255,255,255,0.22)" stroke="rgba(0,0,0,0.22)" stroke-width="0.6">PROTECTED · NO SCREENSHOTS</text>
        <text x="38" y="108" fill="rgba(255,255,255,0.18)" stroke="rgba(0,0,0,0.18)" stroke-width="0.5">${safeWatermarkLabel}</text>
      </g>
    </svg>`,
  )}")`;

  const portalOverlay =
    typeof document !== 'undefined'
      ? createPortal(
          <div data-cabmora-shield="true">
            {/* Subtle anti-leak proofing watermark on mobile touch devices (deters OS hardware button captures) */}
            {strictGalleryShield && !shieldActive && (
              <div
                aria-hidden="true"
                className="fixed inset-0 z-[2147483640] pointer-events-none select-none [@media(hover:hover)_and_(pointer:fine)]:hidden"
                style={{
                  backgroundImage: mobileWatermarkSvg,
                  backgroundRepeat: 'repeat',
                }}
              />
            )}

            {/* Synchronous 0ms Native DOM Privacy Veil (toggled directly via ref before React renders) */}
            <div
              ref={syncVeilRef}
              aria-hidden={!isTransientVeil || isScreenBlackedOut}
              onMouseMove={releaseTransientVeil}
              onPointerDown={releaseTransientVeil}
              style={{ display: isTransientVeil && !isScreenBlackedOut ? 'flex' : 'none' }}
              className="fixed inset-0 z-[2147483646] bg-[#06120f] text-canvas flex-col items-center justify-center p-6 text-center select-none"
            >
              <div className="max-w-sm space-y-3">
                <Lock size={28} className="mx-auto text-gold" />
                <div className="font-serif text-[20px] font-semibold text-white">
                  Protected Gallery View
                </div>
                <p className="text-[13px] text-canvas/70 leading-relaxed">
                  {clientLabel ? `${clientLabel} — ` : ''}Return to this gallery window to continue
                  viewing. Screenshots and screen capture are disabled.
                </p>
              </div>
            </div>

            {/* Full Lockout Dialog (latched on blocked screenshot/print/save/devtools shortcut) */}
            {isScreenBlackedOut && (
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="cabmora-screenshot-lockout-title"
                className="fixed inset-0 z-[2147483647] bg-[#06120f] text-canvas flex flex-col items-center justify-center p-6 text-center select-none"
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
                    onClick={dismissLockout}
                    className="w-full py-3 px-6 rounded-xl bg-gold text-ink font-semibold text-[13.5px] hover:bg-gold-dark flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-colors"
                  >
                    <Eye size={16} />
                    <span>Return to Gallery</span>
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )
      : null;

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
      {/* Global Portal-Proof Blackout, Drag, Print & Mobile Long-Press Blocker Stylesheet */}
      <style id={styleId}>{`
        html.${LOCK_CLASS} body > *:not([data-cabmora-shield="true"]) {
          visibility: hidden !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }
        html.${LOCK_CLASS},
        html.${LOCK_CLASS} body {
          background-color: #06120f !important;
        }
        .cabmora-protected-surface img,
        [role="dialog"] img {
          pointer-events: none !important;
          -webkit-touch-callout: none !important;
          -webkit-user-select: none !important;
          user-select: none !important;
          -webkit-user-drag: none !important;
        }
        .cabmora-protected-surface video,
        [role="dialog"] video {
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

      {/* Main Protected Content */}
      <div
        className={
          shieldActive ? 'opacity-0 invisible pointer-events-none select-none' : 'relative'
        }
      >
        {children}
      </div>

      {portalOverlay}
    </div>
  );
}

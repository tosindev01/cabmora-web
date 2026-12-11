import { useCallback, useEffect, useId, useState, type ReactNode } from 'react';
import { ShieldAlert, Eye } from 'lucide-react';
import { collaborationApi } from '@cabmora/api-client';

interface ClientScreenSecurityShieldProps {
  children: ReactNode;
  clientLabel?: string;
  /** Controlled by individual project settings; defaults to true when omitted. */
  disableScreenshots?: boolean;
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

/**
 * Silent client content-protection wrapper.
 *
 * All QR codes and anti-camera UI elements are deliberately hidden from the
 * client interface. When screenshot protection is enabled on a project, this
 * silently blocks screenshot/print shortcuts and media right-click saving
 * without displaying any security banners, QR overlays, or camera widgets.
 */
export function ClientScreenSecurityShield({
  children,
  disableScreenshots = true,
}: ClientScreenSecurityShieldProps) {
  const styleId = useId();
  const [sessionToken] = useState(getOrCreateSessionToken);
  const [isScreenBlackedOut, setIsScreenBlackedOut] = useState(false);
  const [lockoutReason, setLockoutReason] = useState<string>(
    'Screen capture is disabled for this protected gallery.',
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
    if (!disableScreenshots) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      // PrintScreen key
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Screenshots are disabled for this project by the creator.',
        );
        return;
      }
      // macOS Cmd+Shift+3 / 4 / 5 / 6 screenshot shortcuts
      if (e.metaKey && e.shiftKey && ['3', '4', '5', '6', 's'].includes(key)) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Screen capture shortcuts are disabled for this project by the creator.',
        );
        return;
      }
      // Windows Snipping Tool Win+Shift+S or Ctrl+Shift+S / Ctrl+P (Print)
      if ((e.ctrlKey || e.metaKey) && (key === 'p' || (e.shiftKey && key === 's'))) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Printing and screen capture are disabled for this project by the creator.',
        );
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44) {
        e.preventDefault();
        triggerBlackout(
          'screenshot_shortcut',
          'Screenshots are disabled for this project by the creator.',
        );
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'IMG' || target.tagName === 'VIDEO' || target.closest('img, video'))
      ) {
        e.preventDefault();
        triggerBlackout(
          'context_menu',
          'Direct saving of preview media is disabled for this project.',
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp, { capture: true });
    document.addEventListener('contextmenu', handleContextMenu);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp, { capture: true });
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [disableScreenshots, triggerBlackout]);

  if (!disableScreenshots) {
    return <>{children}</>;
  }

  return (
    <div
      className="relative"
      onCopy={(e) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.closest('input, textarea'))) {
          return;
        }
        e.preventDefault();
      }}
      onDragStart={(e) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'IMG' || target.tagName === 'VIDEO')) {
          e.preventDefault();
        }
      }}
    >
      {/* Print & Screen Capture Blocker Stylesheet */}
      <style id={styleId}>{`
        @media print {
          body * {
            display: none !important;
          }
          body::after {
            content: "SCREENSHOTS & PRINTING DISABLED FOR THIS PROJECT";
            display: block !important;
            padding: 4rem;
            font-size: 20px;
            text-align: center;
          }
        }
      `}</style>

      {/* Main Protected Client Content — zero visible QR or anti-camera overlays */}
      <div
        className={`relative transition-all duration-150 ${
          isScreenBlackedOut ? 'blur-2xl brightness-0 pointer-events-none select-none' : ''
        }`}
      >
        {children}
      </div>

      {/* Discreet Screenshot Protection Overlay (triggered only on blocked screenshot/save attempts) */}
      {isScreenBlackedOut && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cabmora-screenshot-lockout-title"
          className="fixed inset-0 z-[100] bg-noir-deep text-canvas flex flex-col items-center justify-center p-6 text-center select-none"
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
              onClick={() => setIsScreenBlackedOut(false)}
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

import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { collaborationApi } from '@cabmora/api-client';
import {
  bindAudioUnlock,
  processIncomingMessageAlert,
} from '@/shared/notifications/messageSound';

import LogoDark from '@/assets/cabmora_logo_dark.svg';
import LogoWhite from '@/assets/cabmora_white_logo.svg';
import {
  PORTAL_NAV,
  PORTAL_NAV_FOOTER,
  PORTAL_NAV_SECONDARY,
  type PortalNavItem,
} from '@/shared/portal/data';
import { useAuth } from '@/shared/auth';
import type { PortalVariant } from './variant';
import { SIDEBAR_CHROME, SIDEBAR_COLLAPSED } from './variant';

const BASE =
  'flex items-center gap-3.5 px-4 py-3 rounded-lg transition-all duration-200 text-[14.5px] font-medium tracking-[0.03em] group';
const IDLE_DARK = 'text-canvas/75 hover:bg-canvas/8 hover:text-canvas';
const IDLE_LIGHT = 'text-ink/75 hover:bg-[#F3F1EA] hover:text-ink';
const ACTIVE = 'bg-gold text-ink shadow-md font-semibold';

function isMessagesNav(to: string): boolean {
  return to === '/messages' || to === '/client/messages';
}

function NavLink({
  item,
  active,
  collapsed,
  isDark,
  badgeCount = 0,
}: {
  item: PortalNavItem;
  active: boolean;
  collapsed: boolean;
  isDark: boolean;
  badgeCount?: number;
}) {
  const { icon: Icon, label, to } = item;
  const showBadge = badgeCount > 0;
  const displayCount = badgeCount > 99 ? '99+' : String(badgeCount);

  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? (showBadge ? `${label} (${badgeCount} unread)` : label) : undefined}
      className={`${BASE} ${active ? ACTIVE : isDark ? IDLE_DARK : IDLE_LIGHT} relative ${
        collapsed ? 'justify-center px-0' : ''
      }`}
    >
      <span className="relative shrink-0 inline-flex items-center justify-center">
        <Icon
          size={19}
          className={`transition-colors ${
            active
              ? 'text-ink'
              : isDark
                ? 'text-gold group-hover:text-canvas'
                : 'text-gold-deep group-hover:text-ink'
          }`}
        />
        {showBadge && collapsed && (
          <span className="absolute -top-1.5 -right-2 flex items-center justify-center">
            <span className="animate-ping absolute inline-flex h-4 w-4 rounded-full bg-red-500 opacity-75" />
            <span className="relative inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9.5px] font-bold leading-none shadow-sm">
              {displayCount}
            </span>
          </span>
        )}
      </span>
      <span className={collapsed ? 'sr-only' : 'flex-1 truncate'}>{label}</span>
      {!showBadge && active && !collapsed && (
        <ChevronRight size={14} className="text-ink/70 shrink-0" />
      )}
      {showBadge && !collapsed && (
        <span className="ml-auto inline-flex items-center gap-1.5 shrink-0">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-85" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
          </span>
          <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[10.5px] font-bold tabular-nums shadow-sm animate-pulse">
            {displayCount}
          </span>
        </span>
      )}
    </Link>
  );
}

interface PortalSidebarProps {
  open: boolean;
  variant: PortalVariant;
  /** Icons only, on desktop. Ignored below `lg`, where the column is
   *  off-canvas and a narrow rail would save nothing. */
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  /** Main nav. Defaults to the creator portal's list. */
  items?: PortalNavItem[];
  /** Pinned to the bottom of the scrolling column. */
  secondary?: PortalNavItem[];
  /** Footer list, above sign-out. */
  footer?: PortalNavItem[];
}

/**
 * Creator portal navigation.
 *
 * Active state is derived from the current route rather than passed in by each
 * page — that was the reason ten near-identical copies of this markup existed,
 * each differing only in which link carried the highlight.
 *
 * The copies had also drifted apart: Billing was missing "Creator Profile" and
 * "View as Client" and called the media screen "Galleries", Project Details had
 * lost "Storage Vault", and seven of the ten pointed "Overview" at `/` — the
 * marketing landing page — instead of `/dashboard`. PORTAL_NAV is now the only
 * list, so that class of drift cannot come back.
 *
 * `variant` covers the only real difference between the two chrome styles:
 * the light screens use a 260px deep-teal column, the dark ones a 280px panel
 * column with a hairline border. Both are off-canvas below `lg` — the dark
 * pages previously dropped their nav entirely under `md:flex`, leaving mobile
 * users with no way to leave the screen.
 */
export function PortalSidebar({
  open,
  variant,
  collapsed = false,
  onToggleCollapsed,
  items = PORTAL_NAV,
  secondary = PORTAL_NAV_SECONDARY,
  footer = PORTAL_NAV_FOOTER,
}: PortalSidebarProps) {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const [unreadMessages, setUnreadMessages] = useState(0);
  const isActive = (to: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));

  const refreshUnread = useCallback(async () => {
    if (!user) {
      setUnreadMessages(0);
      return;
    }
    try {
      const threads = await collaborationApi.listMessageThreads();
      setUnreadMessages(threads.reduce((sum, t) => sum + (t.unread_count || 0), 0));
      processIncomingMessageAlert(threads, user);
    } catch {
      // Keep last known count on transient errors
    }
  }, [user]);

  useEffect(() => {
    bindAudioUnlock();
    void refreshUnread();
    const timer = window.setInterval(() => {
      void refreshUnread();
    }, 5000);
    const onUpdated = () => {
      void refreshUnread();
    };
    window.addEventListener('cabmora:messages-updated', onUpdated);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('cabmora:messages-updated', onUpdated);
    };
  }, [refreshUnread]);

  const isDark = variant === 'dark';

  return (
    <aside
      aria-label="Portal navigation"
      /* The collapsed width applies from `lg` only: below it the column is
         off-canvas and full width, so a rail would just be a smaller drawer.
         `transition-all`, not `transition-transform` — the width changes too. */
      className={`fixed inset-y-0 left-0 z-40 ${SIDEBAR_CHROME[variant]} ${
        collapsed ? SIDEBAR_COLLAPSED : ''
      } ${
        isDark ? 'text-canvas' : 'text-ink'
      } flex flex-col transform transition-all duration-300 ease-in-out lg:translate-x-0 ${
        open ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div
        className={`relative h-20 shrink-0 flex items-center border-b ${
          isDark ? 'border-canvas/10' : 'border-ink/10'
        } ${
          collapsed
            ? 'lg:px-1.5 lg:justify-center px-5 justify-between gap-2'
            : 'px-5 justify-between gap-2'
        }`}
      >
        <Link
          to="/dashboard"
          className={`flex items-center overflow-hidden ${
            collapsed ? 'lg:justify-center' : ''
          }`}
        >
          <img
            src={isDark ? LogoWhite : LogoDark}
            alt="Cabmora"
            className={`w-auto object-contain transition-all duration-300 ${
              collapsed
                ? 'h-[72px] lg:h-[64px] lg:max-w-[66px]'
                : 'h-[76px] max-w-[180px]'
            }`}
          />
        </Link>
        {onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand the menu' : 'Collapse the menu'}
            /* Desktop only: below `lg` the column is a drawer with its own
               close control. When collapsed, sits on the right rail edge so
               the logo stays large and centered in the 76px header. */
            className={`hidden lg:flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
              collapsed
                ? `absolute -right-3.5 top-1/2 -translate-y-1/2 z-50 w-7 h-7 rounded-full border shadow-md ${
                    isDark
                      ? 'bg-forest border-gold/40 text-gold hover:bg-forest-light hover:text-white'
                      : 'bg-white border-ink/15 text-ink/75 hover:border-gold hover:text-ink'
                  }`
                : `w-9 h-9 rounded-lg ${
                    isDark
                      ? 'text-canvas/50 hover:text-canvas hover:bg-canvas/8'
                      : 'text-ink/50 hover:text-ink hover:bg-ink/5'
                  }`
            }`}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={18} />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto no-scrollbar py-6 px-4 flex flex-col gap-1.5">
        {!collapsed && (
          <div
            className={`px-4 pb-2 text-[11.5px] tracking-[0.2em] uppercase font-bold ${
              isDark ? 'text-canvas/40' : 'text-ink/45'
            }`}
          >
            Studio Modules
          </div>
        )}
        {items.map((item) => (
          <NavLink
            key={item.to}
            item={item}
            active={isActive(item.to)}
            collapsed={collapsed}
            isDark={isDark}
            badgeCount={isMessagesNav(item.to) ? unreadMessages : 0}
          />
        ))}
        <div className="mt-auto flex flex-col gap-1.5">
          {secondary.map((item) => (
            <NavLink
              key={item.to}
              item={item}
              active={isActive(item.to)}
              collapsed={collapsed}
              isDark={isDark}
            />
          ))}
        </div>
      </nav>

      <div
        className={`p-4 border-t flex flex-col gap-2 ${
          isDark ? 'border-canvas/10' : 'border-ink/10'
        }`}
      >
        {footer.map((item) => (
          <NavLink
            key={item.label}
            item={item}
            active={isActive(item.to)}
            collapsed={collapsed}
            isDark={isDark}
          />
        ))}
        {/* A button, not a link: the session lives in an HttpOnly cookie that
            only the server can clear, so this has to be a request. */}
        <button
          type="button"
          onClick={() => void logout()}
          title={collapsed ? 'Log out' : undefined}
          className={`w-full flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-[13.5px] font-semibold tracking-[0.06em] uppercase border transition-colors duration-200 cursor-pointer ${
            isDark
              ? 'text-red-300 bg-red-950/40 border-red-900/40 hover:bg-red-900/60 hover:text-white'
              : 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100 hover:text-red-800'
          } ${collapsed ? 'justify-center px-0' : 'justify-center'}`}
        >
          <LogOut size={16} />
          <span className={collapsed ? 'sr-only' : undefined}>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}

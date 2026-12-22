import { Menu, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { useAuth } from '@/shared/auth';
import type { PortalVariant } from './variant';
import { DashboardThemeToggle, useDashboardTheme } from '@/shared/portal/theme';

const BAR: Record<PortalVariant, string> = {
  light: 'bg-white border-b border-ink/10',
  dark: 'bg-forest border-b border-canvas/10',
};

interface PortalTopbarProps {
  /** A node, not just a string — Project Details titles itself with the record. */
  title: ReactNode;
  /** Second line under the title, hidden on the narrowest screens. */
  subtitle?: string;
  /** Slot between the hamburger and the title — a back button, typically. */
  leading?: ReactNode;
  /** Optional glyph shown beside the title, as Storage and Media do. */
  icon?: LucideIcon;
  variant?: PortalVariant;
  /** Opens the off-canvas sidebar — comes from PortalShell's render prop. */
  onToggleSidebar: () => void;
  /** Right-hand cluster: search, filters, primary action, bell, avatar. */
  children?: ReactNode;
}

/**
 * The 80px bar every portal screen wears.
 *
 * Ten pages each carried this markup, including a hand-inlined 16-line
 * hamburger SVG that lucide already ships as `Menu`, and each wired its own
 * `setIsSidebarOpen` in the click handler.
 */
export function PortalTopbar({
  title,
  subtitle,
  leading,
  icon: Icon,
  variant: _variant,
  onToggleSidebar,
  children,
}: PortalTopbarProps) {
  const [theme] = useDashboardTheme();
  return (
    <header
      className={`h-20 shrink-0 flex items-center justify-between px-5 sm:px-6 lg:px-10 sticky top-0 z-30 gap-2 ${BAR[theme]}`}
    >
      {/* `min-w-0` on the row as well as the title. A flex child defaults to
          min-width:auto, so without it this side refuses to shrink below its
          content, the title never reaches its own `truncate`, and the cluster
          on the right is pushed off the screen — which is what happened to the
          avatar on every portal page at phone width. */}
      <div className="flex items-center gap-3 lg:gap-4 min-w-0 flex-1">
        <button
          type="button"
          aria-label="Open navigation"
          className="lg:hidden opacity-70 hover:opacity-100 transition-opacity shrink-0"
          onClick={onToggleSidebar}
        >
          <Menu size={24} />
        </button>
        {leading}
        <div className="flex items-center gap-2 min-w-0">
          {Icon && <Icon size={22} className="text-gold" />}
          <div className="min-w-0">
            <h1 className="font-sans text-[21px] lg:text-[26px] font-semibold tracking-[-0.015em] truncate leading-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[13px] font-medium opacity-70 hidden sm:block truncate">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Never squeezed, and tighter on a phone: these are the controls a
          cramped header must keep rather than the ones it may drop. */}
      <div className="flex items-center gap-3 lg:gap-5 shrink-0 ml-3">
        <DashboardThemeToggle />
        {children}
      </div>
    </header>
  );
}

/** Avatar button synced in real time with the logged-in user's database avatar. */
export function PortalAvatar({ src, alt = 'Your profile' }: { src?: string; alt?: string }) {
  const { user, refresh } = useAuth();
  const realSrc = user?.avatar_url || (src && !src.includes('unsplash.com') ? src : '');
  const [imgFailed, setImgFailed] = useState(false);
  const retriedRef = useRef(false);

  useEffect(() => {
    setImgFailed(false);
  }, [realSrc]);

  const initials = user
    ? `${user.first_name.charAt(0)}${user.last_name.charAt(0)}`.toUpperCase() ||
      user.email.charAt(0).toUpperCase()
    : 'U';
  const target = user?.role === 'customer' ? '/client/settings' : '/profile';

  return (
    <Link
      to={target}
      title={user?.full_name || alt}
      className="w-9 h-9 rounded-full overflow-hidden border border-gold/40 bg-gold/15 text-gold-deep flex items-center justify-center cursor-pointer shrink-0"
    >
      {realSrc && !imgFailed ? (
        <img
          src={realSrc}
          alt={alt}
          onError={() => {
            setImgFailed(true);
            if (!retriedRef.current) {
              retriedRef.current = true;
              void refresh();
            }
          }}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="font-sans text-[13.5px] font-bold leading-none">{initials}</span>
      )}
    </Link>
  );
}

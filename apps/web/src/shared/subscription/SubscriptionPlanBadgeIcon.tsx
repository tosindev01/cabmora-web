interface SubscriptionPlanBadgeIconProps {
  planCode?: string | null;
  planName?: string | null;
  status?: string | null;
  /** 'pill' renders crest + plan label; 'icon' renders a compact crest badge with hover tooltip. */
  variant?: 'pill' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

interface TierVisual {
  label: string;
  fillStart: string;
  fillEnd: string;
  stroke: string;
  innerColor: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
}

const TIER_VISUALS: Record<string, TierVisual> = {
  starter: {
    label: 'Starter',
    fillStart: '#94A3B8',
    fillEnd: '#475569',
    stroke: '#CBD5E1',
    innerColor: '#F8FAFC',
    pillBg: 'bg-slate-500/15',
    pillBorder: 'border-slate-400/45',
    pillText: 'text-slate-700',
  },
  professional: {
    label: 'Professional',
    fillStart: '#10B981',
    fillEnd: '#047857',
    stroke: '#6EE7B7',
    innerColor: '#ECFDF5',
    pillBg: 'bg-emerald-500/15',
    pillBorder: 'border-emerald-500/45',
    pillText: 'text-emerald-800',
  },
  business: {
    label: 'Business',
    fillStart: '#3B82F6',
    fillEnd: '#1D4ED8',
    stroke: '#93C5FD',
    innerColor: '#EFF6FF',
    pillBg: 'bg-blue-500/15',
    pillBorder: 'border-blue-500/45',
    pillText: 'text-blue-800',
  },
  studio: {
    label: 'Studio',
    fillStart: '#F59E0B',
    fillEnd: '#B45309',
    stroke: '#FDE68A',
    innerColor: '#FFFBEB',
    pillBg: 'bg-amber-500/20',
    pillBorder: 'border-amber-500/55',
    pillText: 'text-amber-900',
  },
};

/**
 * Unified Cabmora Flow subscription crest icon shared across all 4 plans,
 * differentiated cleanly by tier colour (Starter=Slate, Professional=Emerald,
 * Business=Sapphire Blue, Studio=Imperial Gold).
 */
export function SubscriptionPlanBadgeIcon({
  planCode,
  planName,
  status,
  variant = 'pill',
  size = 'sm',
  className = '',
}: SubscriptionPlanBadgeIconProps) {
  const key = (planCode || '').toLowerCase().trim();
  const visual = TIER_VISUALS[key] ?? TIER_VISUALS.starter!;
  if (!planCode && !planName) return null;

  const displayName = planName || visual.label;
  const trialSuffix = status === 'trialing' ? ' (Trial)' : '';
  const tooltip = `Cabmora Flow ${displayName} Plan${trialSuffix}`;
  const svgDim = size === 'lg' ? 28 : size === 'md' ? 22 : 18;
  const gradId = `cab-plan-${key || 'starter'}-${size}`;

  const crestSvg = (
    <svg
      width={svgDim}
      height={svgDim}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 drop-shadow-xs"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={visual.fillStart} />
          <stop offset="100%" stopColor={visual.fillEnd} />
        </linearGradient>
      </defs>
      {/* Unified luxury shield crest silhouette across all 4 subscription tiers */}
      <path
        d="M12 2.2L4.2 5.4V11.3C4.2 16.25 7.52 20.68 12 22C16.48 20.68 19.8 16.25 19.8 11.3V5.4L12 2.2Z"
        fill={`url(#${gradId})`}
        stroke={visual.stroke}
        strokeWidth="1.25"
      />
      {/* Cabmora Flow diamond / shutter star emblem */}
      <path
        d="M12 6.8L13.7 10.3L17.2 12L13.7 13.7L12 17.2L10.3 13.7L6.8 12L10.3 10.3L12 6.8Z"
        fill={visual.innerColor}
      />
    </svg>
  );

  if (variant === 'icon') {
    return (
      <span
        title={tooltip}
        aria-label={tooltip}
        className={`inline-flex items-center justify-center shrink-0 ${className}`.trim()}
      >
        {crestSvg}
      </span>
    );
  }

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-bold tracking-wide ${visual.pillBg} ${visual.pillBorder} ${visual.pillText} ${className}`.trim()}
    >
      {crestSvg}
      <span>
        {displayName}
        {trialSuffix}
      </span>
    </span>
  );
}

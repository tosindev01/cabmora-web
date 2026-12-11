import type { CSSProperties } from 'react';
import type {
  GalleryColorPalette,
  GalleryCoverStyle,
  GalleryCustomColorsDto,
  GalleryDesignDto,
  GalleryGridStyle,
  GalleryLookAndFeel,
  GallerySceneHeaderStyle,
} from '@cabmora/api-client';

export interface LookAndFeelPreset {
  id: GalleryLookAndFeel;
  label: string;
  isNew?: boolean;
  titleClass: string;
  subtitleClass: string;
  gapClass: string;
  radiusClass: string;
  defaultCover: GalleryCoverStyle;
  defaultGrid: GalleryGridStyle;
  defaultSceneHeader: GallerySceneHeaderStyle;
}

export const LOOK_AND_FEEL_PRESETS: LookAndFeelPreset[] = [
  {
    id: 'classic',
    label: 'Classic',
    titleClass: 'font-serif tracking-[0.14em] uppercase font-semibold',
    subtitleClass: 'text-[11px] tracking-[0.2em] uppercase',
    gapClass: 'gap-3',
    radiusClass: 'rounded-sm',
    defaultCover: 'framed',
    defaultGrid: 'editorial',
    defaultSceneHeader: 'centered',
  },
  {
    id: 'fine',
    label: 'Fine',
    titleClass: 'font-serif italic tracking-[0.06em] font-normal',
    subtitleClass: 'text-[11px] tracking-[0.24em] uppercase',
    gapClass: 'gap-4',
    radiusClass: 'rounded-none',
    defaultCover: 'framed',
    defaultGrid: 'uniform',
    defaultSceneHeader: 'minimal',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    titleClass: 'font-sans tracking-[0.22em] uppercase font-medium',
    subtitleClass: 'text-[10px] tracking-[0.26em] uppercase',
    gapClass: 'gap-2.5',
    radiusClass: 'rounded-none',
    defaultCover: 'minimal',
    defaultGrid: 'uniform',
    defaultSceneHeader: 'minimal',
  },
  {
    id: 'airy',
    label: 'Airy',
    titleClass: 'font-serif tracking-[0.08em] font-light',
    subtitleClass: 'text-[11px] tracking-[0.18em]',
    gapClass: 'gap-5',
    radiusClass: 'rounded-lg',
    defaultCover: 'framed',
    defaultGrid: 'masonry',
    defaultSceneHeader: 'centered',
  },
  {
    id: 'spotlight',
    label: 'Spotlight',
    titleClass: 'font-serif tracking-[0.1em] uppercase font-bold',
    subtitleClass: 'text-[11px] tracking-[0.22em] uppercase',
    gapClass: 'gap-3',
    radiusClass: 'rounded-md',
    defaultCover: 'full-bleed',
    defaultGrid: 'large',
    defaultSceneHeader: 'banner',
  },
  {
    id: 'editorial',
    label: 'Editorial',
    titleClass: 'font-serif tracking-[0.04em] font-semibold',
    subtitleClass: 'text-[10.5px] tracking-[0.24em] uppercase',
    gapClass: 'gap-3.5',
    radiusClass: 'rounded-sm',
    defaultCover: 'split',
    defaultGrid: 'editorial',
    defaultSceneHeader: 'editorial',
  },
  {
    id: 'expressive',
    label: 'Expressive',
    titleClass: 'font-serif italic font-bold tracking-[0.02em]',
    subtitleClass: 'text-[11px] tracking-[0.18em] uppercase',
    gapClass: 'gap-2',
    radiusClass: 'rounded-lg',
    defaultCover: 'full-bleed',
    defaultGrid: 'masonry',
    defaultSceneHeader: 'banner',
  },
  {
    id: 'folk',
    label: 'Folk',
    titleClass: 'font-serif tracking-[0.12em] font-medium',
    subtitleClass: 'text-[11px] tracking-[0.16em]',
    gapClass: 'gap-4',
    radiusClass: 'rounded-xl',
    defaultCover: 'framed',
    defaultGrid: 'masonry',
    defaultSceneHeader: 'centered',
  },
  {
    id: 'soft',
    label: 'Soft',
    titleClass: 'font-serif font-normal tracking-[0.06em]',
    subtitleClass: 'text-[11px] tracking-[0.18em]',
    gapClass: 'gap-4',
    radiusClass: 'rounded-2xl',
    defaultCover: 'framed',
    defaultGrid: 'uniform',
    defaultSceneHeader: 'centered',
  },
  {
    id: 'storyline',
    label: 'Storyline',
    isNew: true,
    titleClass: 'font-serif tracking-[0.08em] font-semibold',
    subtitleClass: 'text-[10.5px] tracking-[0.22em] uppercase',
    gapClass: 'gap-5',
    radiusClass: 'rounded-md',
    defaultCover: 'split',
    defaultGrid: 'large',
    defaultSceneHeader: 'editorial',
  },
  {
    id: 'organized',
    label: 'Organized',
    isNew: true,
    titleClass: 'font-sans tracking-[0.16em] uppercase font-semibold',
    subtitleClass: 'text-[10.5px] tracking-[0.2em] uppercase',
    gapClass: 'gap-3',
    radiusClass: 'rounded-lg',
    defaultCover: 'minimal',
    defaultGrid: 'uniform',
    defaultSceneHeader: 'editorial',
  },
  {
    id: 'curated',
    label: 'Curated',
    isNew: true,
    titleClass: 'font-serif tracking-[0.14em] uppercase font-semibold',
    subtitleClass: 'text-[10.5px] tracking-[0.24em] uppercase',
    gapClass: 'gap-4',
    radiusClass: 'rounded-sm',
    defaultCover: 'framed',
    defaultGrid: 'editorial',
    defaultSceneHeader: 'banner',
  },
];

export interface ColorPaletteSpec {
  id: GalleryColorPalette;
  label: string;
  /** Top half swatch class */
  swatchTop: string;
  /** Bottom half swatch class */
  swatchBottom: string;
  pageBg: string;
  surfaceBg: string;
  textPrimary: string;
  textMuted: string;
  accentText: string;
  accentBg: string;
  borderClass: string;
  isDark: boolean;
}

export const COLOR_PALETTES: ColorPaletteSpec[] = [
  {
    id: 'noir-gold',
    label: 'Noir & Gold',
    swatchTop: 'bg-noir',
    swatchBottom: 'bg-gold',
    pageBg: 'bg-noir',
    surfaceBg: 'bg-noir-deep',
    textPrimary: 'text-canvas',
    textMuted: 'text-canvas/65',
    accentText: 'text-gold',
    accentBg: 'bg-gold text-ink',
    borderClass: 'border-canvas/15',
    isDark: true,
  },
  {
    id: 'ivory-forest',
    label: 'Ivory & Forest',
    swatchTop: 'bg-canvas',
    swatchBottom: 'bg-forest',
    pageBg: 'bg-canvas',
    surfaceBg: 'bg-white',
    textPrimary: 'text-ink',
    textMuted: 'text-ink/60',
    accentText: 'text-forest',
    accentBg: 'bg-forest text-canvas',
    borderClass: 'border-ink/10',
    isDark: false,
  },
  {
    id: 'warm-sand',
    label: 'Warm Sand',
    swatchTop: 'bg-sand',
    swatchBottom: 'bg-gold-deep',
    pageBg: 'bg-sand',
    surfaceBg: 'bg-canvas',
    textPrimary: 'text-ink',
    textMuted: 'text-ink/65',
    accentText: 'text-gold-deep',
    accentBg: 'bg-gold-deep text-canvas',
    borderClass: 'border-ink/12',
    isDark: false,
  },
  {
    id: 'obsidian-silver',
    label: 'Obsidian',
    swatchTop: 'bg-panel-900',
    swatchBottom: 'bg-panel-700',
    pageBg: 'bg-panel-900',
    surfaceBg: 'bg-panel-800',
    textPrimary: 'text-white',
    textMuted: 'text-white/60',
    accentText: 'text-gold-tint',
    accentBg: 'bg-white text-ink',
    borderClass: 'border-white/12',
    isDark: true,
  },
  {
    id: 'espresso-cream',
    label: 'Forest Night',
    swatchTop: 'bg-forest-dark',
    swatchBottom: 'bg-gold-tint',
    pageBg: 'bg-forest-dark',
    surfaceBg: 'bg-forest',
    textPrimary: 'text-canvas',
    textMuted: 'text-canvas/65',
    accentText: 'text-gold',
    accentBg: 'bg-gold text-ink',
    borderClass: 'border-gold/25',
    isDark: true,
  },
  {
    id: 'slate-mist',
    label: 'Slate Mist',
    swatchTop: 'bg-white',
    swatchBottom: 'bg-ink',
    pageBg: 'bg-white',
    surfaceBg: 'bg-canvas',
    textPrimary: 'text-ink',
    textMuted: 'text-ink/55',
    accentText: 'text-gold-deep',
    accentBg: 'bg-ink text-canvas',
    borderClass: 'border-ink/10',
    isDark: false,
  },
  {
    id: 'champagne-noir',
    label: 'Champagne',
    swatchTop: 'bg-gold-tint',
    swatchBottom: 'bg-noir',
    pageBg: 'bg-canvas',
    surfaceBg: 'bg-sand',
    textPrimary: 'text-ink',
    textMuted: 'text-ink/60',
    accentText: 'text-gold-deep',
    accentBg: 'bg-gold text-ink',
    borderClass: 'border-gold/30',
    isDark: false,
  },
  {
    id: 'sage-linen',
    label: 'Forest Sage',
    swatchTop: 'bg-forest-light',
    swatchBottom: 'bg-canvas',
    pageBg: 'bg-forest',
    surfaceBg: 'bg-forest-light',
    textPrimary: 'text-canvas',
    textMuted: 'text-canvas/70',
    accentText: 'text-gold',
    accentBg: 'bg-gold text-ink',
    borderClass: 'border-canvas/15',
    isDark: true,
  },
  {
    id: 'pure-white',
    label: 'Pure Gallery',
    swatchTop: 'bg-white',
    swatchBottom: 'bg-sand',
    pageBg: 'bg-white',
    surfaceBg: 'bg-white',
    textPrimary: 'text-ink',
    textMuted: 'text-ink/50',
    accentText: 'text-ink',
    accentBg: 'bg-ink text-white',
    borderClass: 'border-ink/10',
    isDark: false,
  },
  {
    id: 'midnight-ink',
    label: 'Midnight Ink',
    swatchTop: 'bg-noir-deep',
    swatchBottom: 'bg-forest',
    pageBg: 'bg-noir-deep',
    surfaceBg: 'bg-noir',
    textPrimary: 'text-canvas',
    textMuted: 'text-canvas/60',
    accentText: 'text-gold',
    accentBg: 'bg-gold text-ink',
    borderClass: 'border-canvas/10',
    isDark: true,
  },
];

export const DEFAULT_CUSTOM_COLORS: GalleryCustomColorsDto = {
  background: '#18181b',
  surface: '#27272a',
  text: '#fafaf9',
  accent: '#c8a96e',
};

export const DEFAULT_GALLERY_DESIGN: Omit<GalleryDesignDto, 'project_id'> = {
  look_and_feel: 'classic',
  color_palette: 'noir-gold',
  custom_colors: DEFAULT_CUSTOM_COLORS,
  cover_style: 'framed',
  scene_header_style: 'centered',
  grid_style: 'editorial',
  cover_asset_id: null,
  gallery_title: '',
  gallery_subtitle: 'Gallery by Cabmora Media',
  event_date_label: '',
  welcome_note: '',
  status: 'offline',
  allow_guest_comments: true,
  allow_favorites: true,
  template_name: '',
};

function contrastTextOnHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#111111';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.58 ? '#111111' : '#ffffff';
}

export interface CustomPaletteInlineStyles {
  active: boolean;
  pageStyle?: CSSProperties;
  surfaceStyle?: CSSProperties;
  mutedStyle?: CSSProperties;
  accentTextStyle?: CSSProperties;
  accentBgStyle?: CSSProperties;
  borderStyle?: CSSProperties;
}

export function getCustomPaletteStyles(
  design?: Partial<Omit<GalleryDesignDto, 'project_id'>> | null,
): CustomPaletteInlineStyles {
  if (!design || design.color_palette !== 'custom') {
    return { active: false };
  }
  const c: GalleryCustomColorsDto = {
    ...DEFAULT_CUSTOM_COLORS,
    ...(design.custom_colors ?? {}),
  };
  return {
    active: true,
    pageStyle: { backgroundColor: c.background, color: c.text },
    surfaceStyle: { backgroundColor: c.surface, color: c.text },
    mutedStyle: { color: c.text, opacity: 0.72 },
    accentTextStyle: { color: c.accent },
    accentBgStyle: { backgroundColor: c.accent, color: contrastTextOnHex(c.accent) },
    borderStyle: { borderColor: `${c.text}24` },
  };
}

export function resolveLookPreset(id?: string): LookAndFeelPreset {
  return LOOK_AND_FEEL_PRESETS.find((p) => p.id === id) ?? LOOK_AND_FEEL_PRESETS[0]!;
}

export function resolveColorPalette(id?: string): ColorPaletteSpec {
  return COLOR_PALETTES.find((p) => p.id === id) ?? COLOR_PALETTES[0]!;
}

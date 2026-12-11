interface CenterImageWatermarkProps {
  /** Studio or creator name stamped across the center of the photograph. */
  text?: string | null;
  /** 'card' scales cleanly for gallery grid tiles; 'lightbox' scales for full-screen viewing. */
  size?: 'card' | 'lightbox';
}

/**
 * Centered editorial proof watermark placed directly over the center of each
 * photograph when the creator enables watermarks in Project Settings.
 *
 * Uses crisp white typography with a soft dark drop-shadow so it remains
 * clearly legible over both bright highlights and dark evening scenes without
 * blocking tap/click/swipe interactions (`pointer-events-none`).
 */
export function CenterImageWatermark({
  text,
  size = 'card',
}: CenterImageWatermarkProps) {
  const label = (text || 'CABMORA').trim().toUpperCase() || 'CABMORA';
  const isLightbox = size === 'lightbox';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden p-3"
    >
      <div
        className={`flex flex-col items-center justify-center text-center max-w-[90%] ${
          isLightbox ? 'gap-1.5 px-6 py-4' : 'gap-0.5 px-3 py-2'
        }`}
        style={{
          textShadow: '0 2px 12px rgba(0, 0, 0, 0.72), 0 0 2px rgba(0, 0, 0, 0.85)',
        }}
      >
        <div
          className={`flex items-center justify-center gap-2 opacity-80 ${
            isLightbox ? 'w-32' : 'w-14'
          }`}
        >
          <span className="h-px flex-1 bg-white/65 shadow-sm" />
          <span
            className={`rounded-full bg-white/75 ${isLightbox ? 'w-1.5 h-1.5' : 'w-1 h-1'}`}
          />
          <span className="h-px flex-1 bg-white/65 shadow-sm" />
        </div>

        <span
          className={`font-serif font-semibold text-white/60 tracking-[0.22em] leading-tight break-words ${
            isLightbox
              ? 'text-[22px] sm:text-[32px] md:text-[38px]'
              : 'text-[11px] sm:text-[13px]'
          }`}
        >
          {label}
        </span>

        <span
          className={`font-sans uppercase font-semibold text-white/55 tracking-[0.28em] ${
            isLightbox ? 'text-[10px] sm:text-[12px]' : 'text-[7px] sm:text-[8px]'
          }`}
        >
          PROOF · PROTECTED
        </span>
      </div>
    </div>
  );
}

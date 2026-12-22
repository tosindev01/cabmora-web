import { useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Image as ImageIcon, MessageSquare, Play, X } from 'lucide-react';
import type { GalleryDesignDto } from '@cabmora/api-client';
import {
  DEFAULT_GALLERY_DESIGN,
  getCustomPaletteStyles,
  resolveColorPalette,
  resolveLookPreset,
} from './galleryDesignPresets';
import { CenterImageWatermark } from './CenterImageWatermark';

export interface PreviewPhotoItem {
  id: string;
  filename: string;
  url: string | null;
  content_type?: string | null;
  folder_id?: string | null;
  commentCount?: number;
}

export interface PreviewFolderItem {
  id: string;
  name: string;
  position: number;
}

interface GalleryCanvasPreviewProps {
  design: Omit<GalleryDesignDto, 'project_id'>;
  fallbackTitle: string;
  photos: PreviewPhotoItem[];
  folders: PreviewFolderItem[];
  viewport?: 'desktop' | 'mobile';
  /** True when rendered inside the narrow studio preview pane so column count matches the pane width. */
  embedded?: boolean;
  interactive?: boolean;
  favorites?: Set<string>;
  onToggleFavorite?: (photoId: string) => void;
  onAddFavorite?: (photoId: string) => void;
  onSelectPhoto?: (photo: PreviewPhotoItem) => void;
  onOpenComments?: () => void;
  onMediaError?: () => void;
  totalCommentsCount?: number;
  watermarkEnabled?: boolean;
  watermarkText?: string;
}

function isVideoItem(item: PreviewPhotoItem): boolean {
  return (
    (item.content_type ?? '').startsWith('video/') ||
    /\.(mp4|mov|webm|m4v|ogg|ogv|mkv|avi|3gp)$/i.test(item.filename)
  );
}

export function GalleryCanvasPreview({
  design: rawDesign,
  fallbackTitle,
  photos,
  folders,
  viewport = 'desktop',
  embedded = false,
  interactive = false,
  favorites,
  onToggleFavorite,
  onAddFavorite,
  onSelectPhoto,
  onOpenComments,
  onMediaError,
  totalCommentsCount = 0,
  watermarkEnabled = false,
  watermarkText,
}: GalleryCanvasPreviewProps) {
  const design = { ...DEFAULT_GALLERY_DESIGN, ...rawDesign };
  const look = resolveLookPreset(design.look_and_feel);
  const palette = resolveColorPalette(design.color_palette);
  const custom = getCustomPaletteStyles(design);

  const [activeSceneId, setActiveSceneId] = useState<string>('all');
  const [burst, setBurst] = useState<{ id: string; key: number } | null>(null);
  const [inlineVideo, setInlineVideo] = useState<PreviewPhotoItem | null>(null);
  const [inlineVideoFailed, setInlineVideoFailed] = useState(false);
  const clickTimerRef = useRef<number | null>(null);
  const lastCardTapRef = useRef<{ id: string; time: number } | null>(null);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current);
    };
  }, []);

  const canDoubleTapFavorite = Boolean(
    interactive && design.allow_favorites && (onAddFavorite || onToggleFavorite),
  );

  const handlePhotoCardClick = (photo: PreviewPhotoItem) => {
    const isVid = isVideoItem(photo);
    // Videos are always playable on click even inside embedded previews when no external lightbox is bound.
    if (isVid && !onSelectPhoto) {
      setInlineVideo(photo);
      return;
    }
    if (!interactive) return;
    if (!canDoubleTapFavorite) {
      if (onSelectPhoto) {
        onSelectPhoto(photo);
      } else if (isVid) {
        setInlineVideo(photo);
      }
      return;
    }

    const now = Date.now();
    const prev = lastCardTapRef.current;
    if (prev && prev.id === photo.id && now - prev.time < 280) {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      lastCardTapRef.current = null;
      if (onAddFavorite) {
        onAddFavorite(photo.id);
      } else if (onToggleFavorite && !favorites?.has(photo.id)) {
        onToggleFavorite(photo.id);
      }
      setBurst({ id: photo.id, key: now });
      return;
    }

    lastCardTapRef.current = { id: photo.id, time: now };
    if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = window.setTimeout(() => {
      lastCardTapRef.current = null;
      clickTimerRef.current = null;
      if (onSelectPhoto) {
        onSelectPhoto(photo);
      } else if (isVid) {
        setInlineVideo(photo);
      }
    }, 260);
  };

  const visiblePhotos = useMemo(() => photos.filter((p) => Boolean(p.url)), [photos]);

  const coverPhoto = useMemo(() => {
    if (design.cover_asset_id) {
      const picked = visiblePhotos.find((p) => p.id === design.cover_asset_id);
      if (picked) return picked;
    }
    return visiblePhotos.find((p) => !isVideoItem(p)) ?? visiblePhotos[0] ?? null;
  }, [design.cover_asset_id, visiblePhotos]);

  const displayTitle = design.gallery_title.trim() || fallbackTitle || 'Untitled Gallery';
  const displaySubtitle = design.gallery_subtitle.trim() || 'Gallery by Cabmora Media';
  const displayDate = design.event_date_label.trim();

  // Group into scenes if folders exist, else a single "Highlights" scene
  const scenes = useMemo(() => {
    if (folders.length === 0) {
      return [{ id: 'all', name: 'Gallery', items: visiblePhotos }];
    }
    const ordered = [...folders].sort((a, b) => a.position - b.position);
    const groups = ordered
      .map((folder) => ({
        id: folder.id,
        name: folder.name,
        items: visiblePhotos.filter((p) => p.folder_id === folder.id),
      }))
      .filter((g) => g.items.length > 0);
    const unfiled = visiblePhotos.filter(
      (p) => !p.folder_id || !ordered.some((f) => f.id === p.folder_id),
    );
    if (unfiled.length > 0) {
      groups.push({ id: 'unfiled', name: 'All Moments', items: unfiled });
    }
    return groups.length > 0 ? groups : [{ id: 'all', name: 'Gallery', items: visiblePhotos }];
  }, [folders, visiblePhotos]);

  const shownScenes =
    activeSceneId === 'all' ? scenes : scenes.filter((s) => s.id === activeSceneId);

  const masonryColsClass =
    viewport === 'mobile'
      ? design.grid_style === 'large'
        ? 'columns-1'
        : 'columns-2'
      : embedded
        ? design.grid_style === 'large'
          ? 'columns-1 sm:columns-2'
          : 'columns-2 sm:columns-3'
        : design.grid_style === 'large'
          ? 'columns-1 sm:columns-2'
          : design.grid_style === 'uniform'
            ? 'columns-2 sm:columns-3 lg:columns-4'
            : 'columns-2 sm:columns-3 lg:columns-4 xl:columns-5';

  const columnGapClass =
    design.look_and_feel === 'airy' || design.look_and_feel === 'storyline'
      ? 'gap-4'
      : 'gap-2.5';

  const itemMarginClass =
    design.look_and_feel === 'airy' || design.look_and_feel === 'storyline'
      ? 'mb-4'
      : 'mb-2.5';

  return (
    <div
      className={`gallery-canvas-preview ${custom.active ? '' : `${palette.pageBg} ${palette.textPrimary}`} w-full transition-colors duration-300`}
      style={custom.pageStyle}
    >
      {/* ── COVER HERO ── */}
      {design.cover_style === 'full-bleed' ? (
        <div className="relative min-h-[340px] sm:min-h-[420px] flex flex-col items-center justify-center text-center overflow-hidden">
          {coverPhoto?.url ? (
            <img
              src={coverPhoto.url}
              alt={displayTitle}
              onError={onMediaError}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className={`absolute inset-0 ${custom.active ? '' : palette.surfaceBg}`} style={custom.surfaceStyle} />
          )}
          <div className="absolute inset-0 bg-noir/55" />
          <div className="relative z-10 px-6 py-12 max-w-2xl space-y-3 text-white">
            <p className={`${look.subtitleClass} text-white/80`}>{displaySubtitle}</p>
            <h1 className={`${look.titleClass} text-[28px] sm:text-[42px] leading-tight`}>
              {displayTitle}
            </h1>
            {displayDate && (
              <p className="text-[12px] tracking-[0.16em] uppercase text-white/75">
                {displayDate}
              </p>
            )}
          </div>
        </div>
      ) : design.cover_style === 'split' ? (
        <div
          className={`grid ${viewport === 'mobile' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'} border-b ${custom.active ? '' : palette.borderClass}`}
          style={custom.borderStyle}
        >
          <div className="p-8 sm:p-12 flex flex-col justify-center space-y-3">
            <p className={`${look.subtitleClass} ${custom.active ? '' : palette.accentText}`} style={custom.accentTextStyle}>
              {displaySubtitle}
            </p>
            <h1 className={`${look.titleClass} text-[26px] sm:text-[36px] leading-tight`}>
              {displayTitle}
            </h1>
            {displayDate && (
              <p className={`text-[12px] tracking-[0.14em] uppercase ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
                {displayDate}
              </p>
            )}
            {design.welcome_note && (
              <p className={`text-[13.5px] leading-relaxed pt-2 ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
                {design.welcome_note}
              </p>
            )}
          </div>
          <div className={`aspect-[4/3] md:aspect-auto md:min-h-[320px] ${custom.active ? '' : palette.surfaceBg}`} style={custom.surfaceStyle}>
            {coverPhoto?.url ? (
              isVideoItem(coverPhoto) ? (
                <button
                  type="button"
                  onClick={() => handlePhotoCardClick(coverPhoto)}
                  className="relative w-full h-full bg-black block cursor-pointer group"
                >
                  <video
                    src={coverPhoto.url}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-noir/30 group-hover:bg-noir/15 transition-colors">
                    <span className="w-12 h-12 rounded-full bg-noir/75 text-white flex items-center justify-center shadow-lg">
                      <Play size={20} className="fill-white ml-0.5" />
                    </span>
                  </span>
                </button>
              ) : (
                <img
                  src={coverPhoto.url}
                  alt={displayTitle}
                  onError={onMediaError}
                  className="w-full h-full object-cover"
                />
              )
            ) : (
              <div className="w-full h-full flex items-center justify-center opacity-35">
                <ImageIcon size={40} />
              </div>
            )}
          </div>
        </div>
      ) : design.cover_style === 'minimal' ? (
        <div className={`px-6 py-12 text-center border-b ${custom.active ? '' : palette.borderClass} space-y-2.5`} style={custom.borderStyle}>
          <p className={`${look.subtitleClass} ${custom.active ? '' : palette.accentText}`} style={custom.accentTextStyle}>
            {displaySubtitle}
          </p>
          <h1 className={`${look.titleClass} text-[26px] sm:text-[34px] leading-tight`}>
            {displayTitle}
          </h1>
          {displayDate && (
            <p className={`text-[12px] tracking-[0.14em] uppercase ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
              {displayDate}
            </p>
          )}
          {design.welcome_note && (
            <p className={`text-[13.5px] max-w-xl mx-auto pt-2 leading-relaxed ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
              {design.welcome_note}
            </p>
          )}
        </div>
      ) : (
        /* Default 'framed' cover — matches the Pic-Time screenshot */
        <div className={`px-6 sm:px-12 pt-10 pb-12 text-center border-b ${custom.active ? '' : palette.borderClass}`} style={custom.borderStyle}>
          <p className={`text-[10px] tracking-[0.2em] uppercase mb-5 ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
            {displaySubtitle}
          </p>
          <div className="max-w-[680px] mx-auto mb-6 flex justify-center">
            {coverPhoto?.url ? (
              <div className={`relative inline-block overflow-hidden ${look.radiusClass} shadow-xl border ${custom.active ? '' : palette.borderClass}`} style={custom.borderStyle}>
                {isVideoItem(coverPhoto) ? (
                  <button
                    type="button"
                    onClick={() => handlePhotoCardClick(coverPhoto)}
                    className="relative block bg-black cursor-pointer group"
                  >
                    <video
                      src={coverPhoto.url}
                      muted
                      playsInline
                      preload="metadata"
                      className="max-h-[460px] w-auto max-w-full object-contain block"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-noir/30 group-hover:bg-noir/15 transition-colors">
                      <span className="w-12 h-12 rounded-full bg-noir/75 text-white flex items-center justify-center shadow-lg">
                        <Play size={20} className="fill-white ml-0.5" />
                      </span>
                    </span>
                  </button>
                ) : (
                  <>
                    <img
                      src={coverPhoto.url}
                      alt={displayTitle}
                      onError={onMediaError}
                      className="max-h-[460px] w-auto max-w-full object-contain block"
                    />
                    {watermarkEnabled && <CenterImageWatermark text={watermarkText} size="card" />}
                  </>
                )}
              </div>
            ) : (
              <div
                className={`w-full aspect-[16/10] ${custom.active ? '' : `${palette.surfaceBg} ${palette.borderClass} ${palette.textMuted}`} border ${look.radiusClass} flex flex-col items-center justify-center gap-2`}
                style={custom.active ? { ...custom.surfaceStyle, ...custom.borderStyle } : undefined}
              >
                <ImageIcon size={32} className="opacity-45" />
                <span className="text-[12px]">Upload photos to set your gallery cover</span>
              </div>
            )}
          </div>
          <h1 className={`${look.titleClass} text-[22px] sm:text-[30px] leading-tight`}>
            {displayTitle}
          </h1>
          {displayDate && (
            <p className={`text-[12px] mt-1.5 tracking-wide ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
              {displayDate}
            </p>
          )}
          {design.welcome_note && (
            <p className={`text-[13px] max-w-lg mx-auto mt-3 leading-relaxed ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
              {design.welcome_note}
            </p>
          )}
        </div>
      )}

      {/* ── SCENE NAVIGATION BAR & COMMENT CTA ── */}
      <div
        className={`sticky top-0 z-10 px-5 sm:px-8 py-3 border-b ${custom.active ? '' : `${palette.borderClass} ${palette.pageBg}/95`} backdrop-blur-md flex flex-wrap items-center justify-between gap-3`}
        style={custom.active ? { ...custom.pageStyle, ...custom.borderStyle } : undefined}
      >
        <div className="flex items-center gap-2 overflow-x-auto">
          {scenes.length > 1 && (
            <button
              type="button"
              onClick={() => setActiveSceneId('all')}
              style={activeSceneId === 'all' ? custom.accentBgStyle : custom.mutedStyle}
              className={`px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer shrink-0 ${
                activeSceneId === 'all'
                  ? custom.active
                    ? ''
                    : palette.accentBg
                  : `${custom.active ? '' : palette.textMuted} hover:opacity-100`
              }`}
            >
              All ({visiblePhotos.length})
            </button>
          )}
          {scenes.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => setActiveSceneId(sc.id)}
              style={activeSceneId === sc.id ? custom.accentBgStyle : custom.mutedStyle}
              className={`px-3 py-1 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer shrink-0 ${
                activeSceneId === sc.id
                  ? custom.active
                    ? ''
                    : palette.accentBg
                  : `${custom.active ? '' : palette.textMuted} hover:opacity-100`
              }`}
            >
              {sc.name} ({sc.items.length})
            </button>
          ))}
        </div>

        {interactive && design.allow_guest_comments && onOpenComments && (
          <button
            type="button"
            onClick={onOpenComments}
            style={custom.accentBgStyle}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${custom.active ? '' : palette.accentBg}`}
          >
            <MessageSquare size={13} />
            <span>Comments ({totalCommentsCount})</span>
          </button>
        )}
      </div>

      {/* ── SCENES & PHOTO GRID ── */}
      <div className="px-5 sm:px-8 py-8 space-y-10">
        {visiblePhotos.length === 0 ? (
          <div className={`py-16 text-center space-y-2 ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
            <ImageIcon size={34} className="mx-auto opacity-35" />
            <p className="text-[13.5px]">
              No photos uploaded to this gallery yet. Add photos in the Photos &amp; Media step to
              preview them live here.
            </p>
          </div>
        ) : (
          shownScenes.map((scene) => (
            <section key={scene.id} className="space-y-4">
              {/* Scene Header */}
              {design.scene_header_style === 'banner' ? (
                <div
                  className={`px-4 py-3 ${look.radiusClass} ${custom.active ? '' : `${palette.surfaceBg} ${palette.borderClass}`} border flex items-center justify-between`}
                  style={custom.active ? { ...custom.surfaceStyle, ...custom.borderStyle } : undefined}
                >
                  <h2 className={`${look.titleClass} text-[14px]`}>{scene.name}</h2>
                  <span className={`text-[11px] ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
                    {scene.items.length} {scene.items.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
              ) : design.scene_header_style === 'centered' ? (
                <div className="text-center space-y-1 py-1">
                  <h2 className={`${look.titleClass} text-[15px]`}>{scene.name}</h2>
                  <div
                    className="w-8 h-px mx-auto opacity-75 bg-gold"
                    style={custom.active ? { backgroundColor: design.custom_colors?.accent } : undefined}
                  />
                </div>
              ) : design.scene_header_style === 'minimal' ? (
                <h2 className={`text-[11px] tracking-[0.22em] uppercase ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
                  {scene.name}
                </h2>
              ) : (
                <div className={`flex items-baseline justify-between border-b ${custom.active ? '' : palette.borderClass} pb-2`} style={custom.borderStyle}>
                  <h2 className={`${look.titleClass} text-[15px]`}>{scene.name}</h2>
                  <span className={`text-[11px] ${custom.active ? '' : palette.textMuted}`} style={custom.mutedStyle}>
                    {scene.items.length}
                  </span>
                </div>
              )}

              {/* Natural Uncropped Masonry Grid (Pic-Time style — zero head/body cropping) */}
              <div className={`${masonryColsClass} ${columnGapClass}`}>
                {scene.items.map((photo) => {
                  const isVid = isVideoItem(photo);
                  const isFav = favorites?.has(photo.id) ?? false;

                  return (
                    <div
                      key={photo.id}
                      className={`break-inside-avoid ${itemMarginClass} group relative overflow-hidden ${look.radiusClass} ${custom.active ? '' : palette.surfaceBg}`}
                      style={custom.surfaceStyle}
                    >
                      <button
                        type="button"
                        onClick={() => handlePhotoCardClick(photo)}
                        className={`block w-full touch-manipulation ${interactive || isVid ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        {isVid ? (
                          <div className="relative w-full bg-black min-h-[140px]">
                            <video
                              src={photo.url ?? ''}
                              preload="metadata"
                              muted
                              playsInline
                              onError={onMediaError}
                              className="w-full h-auto block"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-noir/25 group-hover:bg-noir/10 transition-colors">
                              <span className="w-11 h-11 rounded-full bg-noir/75 text-white flex items-center justify-center shadow-lg">
                                <Play size={18} className="fill-white ml-0.5" />
                              </span>
                            </span>
                          </div>
                        ) : (
                          <div className="relative w-full">
                            <img
                              src={photo.url ?? ''}
                              alt={photo.filename}
                              loading="lazy"
                              onError={onMediaError}
                              draggable={false}
                              className="w-full h-auto block transition-transform duration-500 group-hover:scale-[1.02]"
                            />
                            {watermarkEnabled && (
                              <CenterImageWatermark text={watermarkText} size="card" />
                            )}
                          </div>
                        )}
                      </button>

                      {/* Double-click / double-tap heart burst overlay */}
                      {burst?.id === photo.id && (
                        <div
                          key={burst.key}
                          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                        >
                          <Heart
                            size={56}
                            className="fill-danger text-danger drop-shadow-[0_6px_18px_rgba(220,38,38,0.45)] animate-heart-burst"
                          />
                        </div>
                      )}

                      {/* Clean Hover Toolbar (Pic-Time style top-left pill on hover + comment badge) */}
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        {interactive && design.allow_favorites && onToggleFavorite && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(photo.id);
                            }}
                            aria-label={isFav ? 'Remove favorite' : 'Favorite photograph'}
                            className={`w-8 h-8 rounded-md flex items-center justify-center shadow-sm transition-all cursor-pointer ${
                              isFav
                                ? 'bg-danger text-white opacity-100'
                                : 'bg-white/95 text-ink opacity-0 pointer-events-none [@media(hover:hover)]:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 hover:bg-white'
                            }`}
                          >
                            <Heart size={14} className={isFav ? 'fill-white' : ''} />
                          </button>
                        )}
                        {interactive && design.allow_guest_comments && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectPhoto?.(photo);
                            }}
                            aria-label="Comment on photograph"
                            className={`h-8 px-2.5 rounded-md inline-flex items-center gap-1 text-[11px] font-semibold shadow-sm transition-all cursor-pointer ${
                              (photo.commentCount ?? 0) > 0
                                ? 'bg-white/95 text-ink opacity-100'
                                : 'bg-white/95 text-ink opacity-0 pointer-events-none [@media(hover:hover)]:pointer-events-auto [@media(hover:hover)]:group-hover:opacity-100 hover:bg-white'
                            }`}
                          >
                            <MessageSquare size={12} className="text-gold-deep" />
                            {(photo.commentCount ?? 0) > 0 && <span>{photo.commentCount}</span>}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Built-in Video Player Lightbox when no external onSelectPhoto handler is wired */}
      {inlineVideo && inlineVideo.url && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            setInlineVideo(null);
            setInlineVideoFailed(false);
          }}
        >
          <button
            type="button"
            onClick={() => {
              setInlineVideo(null);
              setInlineVideoFailed(false);
            }}
            aria-label="Close video player"
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X size={20} />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/15"
          >
            {inlineVideoFailed ? (
              <div className="p-8 text-center text-white space-y-3">
                <p className="text-[14px]">
                  This video is still finishing web optimization or uses an unsupported raw camera codec.
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setInlineVideoFailed(false);
                      onMediaError?.();
                    }}
                    className="px-4 py-2 rounded-lg bg-white text-noir text-[12px] font-semibold cursor-pointer"
                  >
                    Retry playback
                  </button>
                  <a
                    href={inlineVideo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 rounded-lg border border-white/25 text-white text-[12px] font-semibold hover:bg-white/10"
                  >
                    Open video file
                  </a>
                </div>
              </div>
            ) : (
              <video
                key={`${inlineVideo.id}-${inlineVideo.url}`}
                src={inlineVideo.url}
                controls
                autoPlay
                playsInline
                preload="metadata"
                onError={() => {
                  setInlineVideoFailed(true);
                  onMediaError?.();
                }}
                className="w-full max-h-[82vh] bg-black block"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

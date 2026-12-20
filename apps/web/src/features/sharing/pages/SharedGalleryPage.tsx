import { isVideo } from '@/shared/media';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { useParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Link as LinkIcon,
  Lock,
  MessageSquare,
  Send,
  User,
  X,
} from 'lucide-react';
import { ApiError, collaborationApi, type GalleryDesignDto } from '@cabmora/api-client';
import { SwipeArea, VideoStage, useArrowSteps } from '@cabmora/ui';
import { useKeyboardInset } from '@/features/client/hooks/useKeyboardInset';
import { ClientScreenSecurityShield } from '@/shared/collaboration/ClientScreenSecurityShield';
import {
  DEFAULT_GALLERY_DESIGN,
  getCustomPaletteStyles,
  resolveColorPalette,
} from '@/shared/gallery/galleryDesignPresets';
import {
  GalleryCanvasPreview,
  type PreviewPhotoItem,
} from '@/shared/gallery/GalleryCanvasPreview';
import { CenterImageWatermark } from '@/shared/gallery/CenterImageWatermark';
import {
  addSharedGalleryComment,
  viewSharedGallery,
  formatDate,
  type SharedComment,
  type SharedGallery,
  type SharedPhotograph,
} from '@/features/client/api';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  return parts
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatCommentTimestamp(iso?: string): string {
  if (!iso) return 'Just now';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d`;
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * Client-facing shared gallery (/s/:token).
 * Renders the creator's exact saved Gallery Design (Look & Feel, Color Palette,
 * Cover Style, Scenes, Grid) and allows the customer to view, favorite, and
 * leave live comments on the gallery or on individual photographs.
 */
export default function SharedGalleryPage() {
  const { token = '' } = useParams();
  const [gallery, setGallery] = useState<SharedGallery | null>(null);
  const [comments, setComments] = useState<SharedComment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<SharedPhotograph | null>(null);
  const [lightboxCommentsOpen, setLightboxCommentsOpen] = useState(false);
  const [commentsDrawerOpen, setCommentsDrawerOpen] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const saved = window.localStorage.getItem(`cabmora_gallery_favorites_${token}`);
      if (!saved) return new Set();
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
    } catch {
      return new Set();
    }
  });
  const [heartBurstKey, setHeartBurstKey] = useState(0);
  const [favoriteToast, setFavoriteToast] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const sheetDragStartRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const lastBurstAtRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);
  const keyboardInset = useKeyboardInset();

  const [guestKey] = useState<string>(() => {
    try {
      const k = window.localStorage.getItem('cabmora_gallery_guest_key');
      if (k) return k;
      const generated = `g-${Math.random().toString(36).slice(2, 12)}`;
      window.localStorage.setItem('cabmora_gallery_guest_key', generated);
      return generated;
    } catch {
      return 'g-anon';
    }
  });

  useEffect(() => {
    if (!token) return;
    let active = true;
    collaborationApi
      .listSharedGalleryFavorites(token, guestKey)
      .then((res) => {
        if (!active) return;
        setFavorites(new Set(res.my_favorite_asset_ids ?? []));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token, guestKey]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        `cabmora_gallery_favorites_${token}`,
        JSON.stringify([...favorites]),
      );
    } catch {
      // ignore storage errors
    }
  }, [favorites, token]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Comment composer state (works for both general gallery & per-photo comments)
  const [guestName, setGuestName] = useState(() => {
    try {
      return window.localStorage.getItem('cabmora_guest_comment_name') || '';
    } catch {
      return '';
    }
  });
  const [commentText, setCommentText] = useState('');
  const [commentKind, setCommentKind] = useState<'comment' | 'amendment'>('comment');
  const [postingComment, setPostingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  const photographs = gallery?.photographs ?? [];
  const step = (by: 1 | -1) => {
    if (!lightbox || photographs.length === 0) return;
    const at = photographs.findIndex((photo) => photo.id === lightbox.id);
    if (at === -1) return;
    setLightbox(photographs[(at + by + photographs.length) % photographs.length]!);
  };

  useArrowSteps(Boolean(lightbox), step);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  const lastRefreshRef = useRef<number>(0);

  const refreshGallery = useCallback(() => {
    const now = Date.now();
    if (now - lastRefreshRef.current < 10_000) return;
    lastRefreshRef.current = now;
    void viewSharedGallery(token)
      .then((result) => {
        setGallery(result);
        setComments(result.comments ?? []);
      })
      .catch(() => undefined);
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    viewSharedGallery(token)
      .then((result) => {
        if (cancelled) return;
        setGallery(result);
        setComments(result.comments ?? []);
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof ApiError ? err.message : 'This link is no longer available.');
      });
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshGallery();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token, refreshGallery]);

  const design = useMemo<Omit<GalleryDesignDto, 'project_id'>>(() => {
    return {
      ...DEFAULT_GALLERY_DESIGN,
      ...((gallery?.design ?? {}) as Partial<Omit<GalleryDesignDto, 'project_id'>>),
    };
  }, [gallery?.design]);

  const palette = resolveColorPalette(design.color_palette);
  const custom = getCustomPaletteStyles(design);

  const commentCountsByAsset = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of comments) {
      if (c.asset_id) counts[c.asset_id] = (counts[c.asset_id] ?? 0) + 1;
    }
    return counts;
  }, [comments]);

  const previewPhotos: PreviewPhotoItem[] = useMemo(
    () =>
      photographs.map((p) => ({
        id: p.id,
        filename: p.filename,
        url: p.url,
        content_type: p.content_type,
        folder_id: p.folder_id,
        commentCount: commentCountsByAsset[p.id] ?? 0,
      })),
    [photographs, commentCountsByAsset],
  );

  const toggleFavorite = useCallback(
    (photoId: string) => {
      setFavorites((prev) => {
        const next = new Set(prev);
        if (next.has(photoId)) next.delete(photoId);
        else next.add(photoId);
        return next;
      });
      if (token) {
        void collaborationApi
          .toggleSharedGalleryFavorite(token, photoId, guestKey, guestName || 'Gallery Guest')
          .then((res) => setFavorites(new Set(res.my_favorite_asset_ids ?? [])))
          .catch(() => undefined);
      }
    },
    [token, guestKey, guestName],
  );

  const addFavorite = useCallback(
    (photoId: string) => {
      let needsSync = false;
      setFavorites((prev) => {
        if (prev.has(photoId)) return prev;
        needsSync = true;
        const next = new Set(prev);
        next.add(photoId);
        return next;
      });
      if (token && needsSync) {
        void collaborationApi
          .toggleSharedGalleryFavorite(token, photoId, guestKey, guestName || 'Gallery Guest')
          .then((res) => setFavorites(new Set(res.my_favorite_asset_ids ?? [])))
          .catch(() => undefined);
      }
    },
    [token, guestKey, guestName],
  );

  const triggerLightboxFavoriteBurst = useCallback(
    (photoId: string) => {
      if (design.allow_favorites === false) return;
      const now = Date.now();
      if (now - lastBurstAtRef.current < 260) return;
      lastBurstAtRef.current = now;
      addFavorite(photoId);
      setHeartBurstKey((k) => k + 1);
      setFavoriteToast(true);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setFavoriteToast(false), 1400);
    },
    [addFavorite, design.allow_favorites],
  );

  const handleLightboxPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, photoId: string) => {
      if (e.pointerType !== 'touch') return;
      const now = Date.now();
      const prev = lastTapRef.current;
      if (
        prev &&
        now - prev.time < 320 &&
        Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 28
      ) {
        lastTapRef.current = null;
        triggerLightboxFavoriteBurst(photoId);
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
    },
    [triggerLightboxFavoriteBurst],
  );

  const handleSheetTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    sheetDragStartRef.current = e.touches[0]?.clientY ?? null;
    setSheetDragY(0);
  };

  const handleSheetTouchMove = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (sheetDragStartRef.current === null) return;
    const delta = (e.touches[0]?.clientY ?? 0) - sheetDragStartRef.current;
    if (delta > 0) setSheetDragY(delta);
  };

  const handleSheetTouchEnd = (onClose: () => void) => {
    if (sheetDragY > 75) {
      onClose();
    }
    sheetDragStartRef.current = null;
    setSheetDragY(0);
  };

  const handleSubmitComment = async (e: FormEvent, assetId?: string | null) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    const author = guestName.trim() || 'Client';
    try {
      window.localStorage.setItem('cabmora_guest_comment_name', author);
    } catch {
      // ignore
    }
    setPostingComment(true);
    setCommentError(null);
    try {
      const created = await addSharedGalleryComment(token, {
        author_name: author,
        body: trimmed,
        asset_id: assetId ?? null,
        kind: commentKind,
      });
      setComments((prev) => [...prev, created]);
      setCommentText('');
    } catch (err) {
      setCommentError(
        err instanceof ApiError ? err.message : 'Could not post comment. Please try again.',
      );
    } finally {
      setPostingComment(false);
    }
  };

  const lightboxComments = useMemo(
    () => (lightbox ? comments.filter((c) => c.asset_id === lightbox.id) : []),
    [comments, lightbox],
  );

  if (error) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="max-w-[420px] text-center">
          <Lock size={28} className="mx-auto mb-4 text-gold" strokeWidth={1.5} />
          <h1 className="font-serif text-[24px] mb-2">This link has expired</h1>
          <p className="text-[14px] text-ink/55 leading-relaxed">
            Links to a gallery stop working after a while, and whoever sent it can turn one off at
            any time. Ask them for a new one.
          </p>
        </div>
      </main>
    );
  }

  if (!gallery) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center">
        <p className="text-ink/50 text-[14px]">Loading gallery…</p>
      </main>
    );
  }

  const allowComments = gallery.allow_comments !== false;
  const showWatermark = gallery.enable_watermarks !== false;
  const watermarkLabel = gallery.watermark_text || 'CABMORA';

  const renderFacebookCommentFeed = (items: SharedComment[], emptyCopy: string) => (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 space-y-3.5 overscroll-contain">
      {items.length === 0 ? (
        <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-6 py-8">
          <div className="w-12 h-12 rounded-full bg-[#F0F2F5] flex items-center justify-center mb-3 text-ink/40">
            <MessageSquare size={22} />
          </div>
          <p className="text-[14px] font-semibold text-ink/80">No comments yet</p>
          <p className="text-[12.5px] text-ink/50 mt-1 max-w-[260px] leading-relaxed">{emptyCopy}</p>
        </div>
      ) : (
        items.map((cm) => (
          <div key={cm.id} className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-full bg-ink text-white text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 select-none">
              {getInitials(cm.author_name)}
            </div>
            <div className="flex-1 min-w-0">
              <div className="inline-block max-w-full bg-[#F0F2F5] rounded-[18px] px-3.5 py-2">
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                  <span className="text-[13px] font-semibold text-ink leading-tight">
                    {cm.author_name}
                  </span>
                  {cm.kind === 'amendment' && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-gold/25 text-ink">
                      Edit Request
                    </span>
                  )}
                </div>
                <p className="text-[13.5px] text-ink/90 leading-[1.4] break-words whitespace-pre-wrap">
                  {cm.body}
                </p>
              </div>
              <div className="flex items-center gap-3 px-2.5 mt-1 text-[11px] font-medium text-ink/45">
                <span>{formatCommentTimestamp(cm.created_at)}</span>
                <span>{cm.kind === 'amendment' ? 'Edit request' : 'Comment'}</span>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );

  const renderFacebookCommentComposer = (assetId: string | null, placeholder: string) => (
    <form
      onSubmit={(e) => void handleSubmitComment(e, assetId)}
      className="shrink-0 border-t border-ink/10 bg-white px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2"
    >
      {/* Compact top bar: commenter name + Comment / Edit Request pills */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        {editingName || !guestName.trim() ? (
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <User size={13} className="text-ink/45 shrink-0" />
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              onBlur={() => {
                if (guestName.trim()) setEditingName(false);
              }}
              placeholder="Your name"
              className="w-full min-w-0 bg-[#F0F2F5] rounded-full px-3 py-1 text-[13px] text-ink placeholder:text-ink/45 outline-none focus:ring-1 focus:ring-ink/25"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            className="inline-flex items-center gap-1.5 text-[11.5px] text-ink/60 hover:text-ink truncate max-w-[46%] cursor-pointer"
          >
            <User size={12} className="shrink-0 text-ink/45" />
            <span className="truncate font-medium">{guestName}</span>
            <span className="text-ink/40 underline shrink-0">Edit</span>
          </button>
        )}

        <div className="inline-flex items-center bg-[#F0F2F5] p-0.5 rounded-full shrink-0">
          <button
            type="button"
            onClick={() => setCommentKind('comment')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
              commentKind === 'comment' ? 'bg-white text-ink shadow-xs' : 'text-ink/55'
            }`}
          >
            Comment
          </button>
          <button
            type="button"
            onClick={() => setCommentKind('amendment')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
              commentKind === 'amendment' ? 'bg-white text-ink shadow-xs' : 'text-ink/55'
            }`}
          >
            Edit Request
          </button>
        </div>
      </div>

      {/* Facebook-style rounded pill input + circular send button */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-8 h-8 rounded-full bg-ink text-white text-[11px] font-semibold flex items-center justify-center shrink-0 select-none">
          {getInitials(guestName || 'Client')}
        </div>
        <div className="flex-1 min-w-0 flex items-center gap-1.5 bg-[#F0F2F5] rounded-full pl-3.5 pr-1.5 py-1 border border-transparent focus-within:border-ink/20 focus-within:bg-white transition-colors">
          <input
            type="text"
            required
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder={
              commentKind === 'amendment' ? 'Describe the edit you want…' : placeholder
            }
            className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-[13.5px] text-ink placeholder:text-ink/45 outline-none py-1"
          />
          <button
            type="submit"
            aria-label="Post comment"
            disabled={postingComment || !commentText.trim()}
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              commentText.trim() && !postingComment
                ? 'bg-ink text-white hover:bg-gold hover:text-ink'
                : 'text-ink/30 cursor-not-allowed'
            }`}
          >
            <Send size={14} />
          </button>
        </div>
      </div>
      {commentError && <p className="text-[11.5px] text-danger px-1">{commentError}</p>}
    </form>
  );

  return (
    <ClientScreenSecurityShield
      clientLabel={gallery.project_title}
      disableScreenshots={gallery.disable_screenshots !== false}
      strictGalleryShield
    >
      <main
        className={`min-h-screen ${custom.active ? '' : `${palette.pageBg} ${palette.textPrimary}`}`}
        style={custom.pageStyle}
      >
        <GalleryCanvasPreview
          design={design}
          fallbackTitle={gallery.project_title}
          photos={previewPhotos}
          folders={gallery.folders ?? []}
          viewport="desktop"
          interactive
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          onAddFavorite={addFavorite}
          onSelectPhoto={(photo) => {
            const match = photographs.find((p) => p.id === photo.id);
            if (match) setLightbox(match);
          }}
          onOpenComments={allowComments ? () => setCommentsDrawerOpen(true) : undefined}
          onMediaError={refreshGallery}
          totalCommentsCount={comments.length}
          watermarkEnabled={showWatermark}
          watermarkText={watermarkLabel}
        />

        {/* Footer metadata */}
        <footer
          className={`max-w-[1200px] mx-auto px-6 py-8 border-t ${custom.active ? '' : `${palette.borderClass} ${palette.textMuted}`} flex flex-wrap items-center justify-between gap-4 text-[12.5px]`}
          style={custom.active ? { ...custom.borderStyle, ...custom.mutedStyle } : undefined}
        >
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <span className="flex items-center gap-1.5">
              <LinkIcon size={13} className="text-gold" />
              Link expires {formatDate(gallery.expires_at)}
            </span>
            {!gallery.hands_over_originals && (
              <span>These are preview copies and carry our mark.</span>
            )}
          </div>
          {favorites.size > 0 && (
            <span className="font-medium text-gold">
              {favorites.size} favorite{favorites.size === 1 ? '' : 's'} selected
            </span>
          )}
        </footer>

        {/* Gallery-Wide Comments — Facebook-style bottom sheet on mobile, centered card on desktop */}
        {commentsDrawerOpen && allowComments && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gallery comments"
            className="fixed inset-0 z-50 flex items-end md:items-center justify-center"
          >
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
              onClick={() => setCommentsDrawerOpen(false)}
            />
            <div
              className="relative z-10 w-full md:max-w-[500px] h-[78dvh] md:h-[70vh] max-h-[88dvh] bg-white text-ink rounded-t-[24px] md:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-fb-sheet-up md:animate-none"
              style={{
                transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
                bottom: keyboardInset > 0 ? `${keyboardInset}px` : undefined,
              }}
            >
              {/* Mobile drag handle */}
              <div
                className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0 touch-none"
                onTouchStart={handleSheetTouchStart}
                onTouchMove={handleSheetTouchMove}
                onTouchEnd={() => handleSheetTouchEnd(() => setCommentsDrawerOpen(false))}
              >
                <div className="w-10 h-1 rounded-full bg-ink/20" />
              </div>

              <div className="px-4 py-3 border-b border-ink/10 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[15px] font-bold text-ink truncate">Comments</h2>
                  <span className="px-2 py-0.5 rounded-full bg-[#F0F2F5] text-[11.5px] font-semibold text-ink/70 tabular-nums">
                    {comments.length}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Close comments"
                  onClick={() => setCommentsDrawerOpen(false)}
                  className="w-8 h-8 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink/70 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              {renderFacebookCommentFeed(
                comments,
                'Leave your thoughts or edit requests for your photographer below.',
              )}
              {renderFacebookCommentComposer(null, 'Write a comment…')}
            </div>
          </div>
        )}

        {/* Full-Screen Pic-Time Style Clean White Lightbox Viewer */}
        {lightbox && (() => {
          const currentIdx = photographs.findIndex((p) => p.id === lightbox.id);
          const isFav = favorites.has(lightbox.id);
          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={lightbox.filename}
              className="fixed inset-0 z-50 bg-white text-ink flex flex-col select-none"
            >
              {/* Minimal Clean Top Bar */}
              <div className="h-14 px-3.5 sm:px-8 flex items-center justify-between gap-2 border-b border-ink/8 bg-white shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[12.5px] font-medium text-ink/50 tabular-nums shrink-0">
                    {currentIdx + 1} / {photographs.length}
                  </span>
                  <span className="text-[13px] text-ink/75 truncate hidden sm:inline">
                    {lightbox.filename}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {design.allow_favorites && (
                    <button
                      type="button"
                      onClick={() => toggleFavorite(lightbox.id)}
                      aria-label={isFav ? 'Remove favorite' : 'Favorite photograph'}
                      className={`h-9 px-2.5 sm:px-3 rounded-full border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isFav
                          ? 'border-danger/30 bg-danger/10 text-danger'
                          : 'border-ink/12 bg-white text-ink/75 hover:border-ink/30 hover:text-ink'
                      }`}
                    >
                      <Heart size={14} className={isFav ? 'fill-danger text-danger' : ''} />
                      <span className="hidden sm:inline">{isFav ? 'Favorited' : 'Favorite'}</span>
                    </button>
                  )}

                  {allowComments && (
                    <button
                      type="button"
                      onClick={() => setLightboxCommentsOpen((v) => !v)}
                      className={`h-9 px-3 sm:px-3.5 rounded-full border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        lightboxCommentsOpen
                          ? 'border-ink bg-ink text-white'
                          : 'border-ink/12 bg-white text-ink/75 hover:border-ink/30 hover:text-ink'
                      }`}
                    >
                      <MessageSquare size={14} />
                      <span>Comments ({lightboxComments.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Close viewer"
                    onClick={() => {
                      setLightbox(null);
                      setLightboxCommentsOpen(false);
                    }}
                    className="w-9 h-9 rounded-full border border-ink/12 hover:border-ink/30 text-ink/70 hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              {/* Full-Screen Photo Canvas + Desktop Side Panel / Mobile Facebook Bottom Sheet */}
              <div className="flex-1 min-h-0 flex relative overflow-hidden bg-white">
                {/* Main Unobstructed Full-View Photo Stage */}
                <div
                  className="flex-1 relative flex items-center justify-center p-3 sm:p-10 min-w-0 w-full touch-manipulation"
                  onDoubleClick={() => triggerLightboxFavoriteBurst(lightbox.id)}
                  onPointerUp={(e) => handleLightboxPointerUp(e, lightbox.id)}
                >
                  {isVideo(lightbox) ? (
                    <VideoStage
                      src={lightbox.url}
                      className="max-h-[calc(100dvh-96px)] max-w-full sm:max-w-[85vw]"
                      onSwipe={(direction) => step(direction === 'next' ? 1 : -1)}
                    />
                  ) : (
                    <SwipeArea
                      onSwipe={(direction) => step(direction === 'next' ? 1 : -1)}
                      className="flex items-center justify-center max-w-full max-h-full"
                    >
                      <div className="relative inline-flex items-center justify-center max-w-full max-h-full">
                        <img
                          src={lightbox.url}
                          alt={lightbox.filename}
                          className="max-h-[calc(100dvh-96px)] max-w-full sm:max-w-[82vw] w-auto h-auto object-contain mx-auto shadow-sm"
                          draggable={false}
                        />
                        {showWatermark && (
                          <CenterImageWatermark text={watermarkLabel} size="lightbox" />
                        )}
                      </div>
                    </SwipeArea>
                  )}

                  {/* Double-tap / double-click floating heart burst overlay */}
                  {heartBurstKey > 0 && (
                    <div
                      key={heartBurstKey}
                      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                    >
                      <Heart
                        size={92}
                        className="fill-danger text-danger drop-shadow-[0_8px_24px_rgba(220,38,38,0.45)] animate-heart-burst"
                      />
                    </div>
                  )}

                  {/* Brief non-intrusive favorite confirmation pill */}
                  {favoriteToast && (
                    <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-noir/85 text-white text-[12px] font-medium inline-flex items-center gap-1.5 shadow-lg">
                      <Heart size={13} className="fill-danger text-danger" />
                      <span>Added to Favorites</span>
                    </div>
                  )}

                  {/* Left / Right Clean Circular Arrows (Pic-Time style) */}
                  {photographs.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous photograph"
                        onClick={(e) => {
                          e.stopPropagation();
                          step(-1);
                        }}
                        onDoubleClick={(e) => e.stopPropagation()}
                        className="absolute left-2.5 sm:left-8 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/95 hover:bg-canvas border border-ink/12 text-ink/75 hover:text-ink flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        aria-label="Next photograph"
                        onClick={(e) => {
                          e.stopPropagation();
                          step(1);
                        }}
                        onDoubleClick={(e) => e.stopPropagation()}
                        className="absolute right-2.5 sm:right-8 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/95 hover:bg-canvas border border-ink/12 text-ink/75 hover:text-ink flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </div>

                {/* Facebook-Style Bottom Sheet on Mobile (< md) + Clean Side Panel on Desktop (md+) */}
                {allowComments && lightboxCommentsOpen && (
                  <>
                    {/* Mobile dimmed backdrop */}
                    <div
                      className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] md:hidden"
                      onClick={() => setLightboxCommentsOpen(false)}
                    />
                    <aside
                      className="fixed inset-x-0 bottom-0 z-50 h-[74dvh] max-h-[85dvh] rounded-t-[24px] bg-white shadow-[0_-12px_40px_rgba(0,0,0,0.22)] flex flex-col overflow-hidden animate-fb-sheet-up md:animate-none md:static md:inset-auto md:z-auto md:h-full md:max-h-none md:w-[380px] md:shrink-0 md:rounded-none md:shadow-none md:border-l md:border-ink/10"
                      style={{
                        transform: sheetDragY > 0 ? `translateY(${sheetDragY}px)` : undefined,
                        paddingBottom: keyboardInset > 0 ? `${keyboardInset}px` : undefined,
                      }}
                    >
                      {/* Mobile Facebook-style grab handle (swipe down to dismiss) */}
                      <div
                        className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0 touch-none"
                        onTouchStart={handleSheetTouchStart}
                        onTouchMove={handleSheetTouchMove}
                        onTouchEnd={() => handleSheetTouchEnd(() => setLightboxCommentsOpen(false))}
                      >
                        <div className="w-10 h-1 rounded-full bg-ink/20" />
                      </div>

                      {/* Facebook-style Reactions & Comments Header */}
                      <div className="px-4 py-2.5 border-b border-ink/10 flex items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {design.allow_favorites && (
                            <button
                              type="button"
                              onClick={() => toggleFavorite(lightbox.id)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-semibold transition-colors cursor-pointer shrink-0 ${
                                isFav
                                  ? 'bg-danger/12 text-danger'
                                  : 'bg-[#F0F2F5] text-ink/65 hover:text-ink'
                              }`}
                            >
                              <Heart size={12} className={isFav ? 'fill-danger text-danger' : ''} />
                              <span>{isFav ? 'Favorited' : 'Like'}</span>
                            </button>
                          )}
                          <div className="min-w-0">
                            <div className="text-[14px] font-bold text-ink truncate">
                              Comments ({lightboxComments.length})
                            </div>
                            <div className="text-[11px] text-ink/45 truncate">
                              {lightbox.filename}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label="Hide comments"
                          onClick={() => setLightboxCommentsOpen(false)}
                          className="w-8 h-8 rounded-full bg-[#F0F2F5] hover:bg-[#E4E6EB] text-ink/70 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        >
                          <X size={16} />
                        </button>
                      </div>

                      {renderFacebookCommentFeed(
                        lightboxComments,
                        'Be the first to comment on this photo or request a retouch below.',
                      )}
                      {renderFacebookCommentComposer(lightbox.id, 'Write a comment…')}
                    </aside>
                  </>
                )}
              </div>
            </div>
          );
        })()}
      </main>
    </ClientScreenSecurityShield>
  );
}

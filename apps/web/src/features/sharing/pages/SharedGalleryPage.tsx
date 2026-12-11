import { isVideo } from '@/shared/media';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Link as LinkIcon,
  Lock,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';
import { ApiError, type GalleryDesignDto } from '@cabmora/api-client';
import { Modal, SwipeArea, VideoStage, useArrowSteps } from '@cabmora/ui';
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
import {
  addSharedGalleryComment,
  viewSharedGallery,
  formatDate,
  type SharedComment,
  type SharedGallery,
  type SharedPhotograph,
} from '@/features/client/api';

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
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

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

  const toggleFavorite = (photoId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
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
          onSelectPhoto={(photo) => {
            const match = photographs.find((p) => p.id === photo.id);
            if (match) setLightbox(match);
          }}
          onOpenComments={allowComments ? () => setCommentsDrawerOpen(true) : undefined}
          onMediaError={refreshGallery}
          totalCommentsCount={comments.length}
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

        {/* Gallery-Wide Comments Modal */}
        {commentsDrawerOpen && allowComments && (
          <Modal
            open
            onOpenChange={(next) => !next && setCommentsDrawerOpen(false)}
            size="md"
            title={`Gallery Comments (${comments.length})`}
          >
            <div className="space-y-4">
              <div className="space-y-2.5 max-h-[45vh] overflow-y-auto pr-1">
                {comments.length === 0 ? (
                  <p className="text-[13px] text-ink/55 text-center py-6">
                    No comments yet. Leave your thoughts or edit requests for your photographer
                    below.
                  </p>
                ) : (
                  comments.map((cm) => (
                    <div
                      key={cm.id}
                      className="p-3 rounded-xl bg-canvas border border-ink/10 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12.5px] font-semibold text-ink">
                          {cm.author_name}
                        </span>
                        <span className="text-[10.5px] uppercase tracking-wider text-ink/45">
                          {cm.kind === 'amendment' ? 'Edit Request' : 'Comment'}
                        </span>
                      </div>
                      <p className="text-[13px] text-ink/80 leading-relaxed">{cm.body}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={(e) => void handleSubmitComment(e, null)} className="space-y-3 pt-2 border-t border-ink/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your name"
                    className="bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-gold"
                  />
                  <select
                    value={commentKind}
                    onChange={(e) => setCommentKind(e.target.value as 'comment' | 'amendment')}
                    className="bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-gold"
                  >
                    <option value="comment">General Comment</option>
                    <option value="amendment">Request an Edit</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write a comment for your photographer..."
                  className="w-full bg-canvas border border-ink/15 rounded-lg px-3 py-2 text-[13px] outline-none focus:border-gold"
                />
                {commentError && <p className="text-[12px] text-danger">{commentError}</p>}
                <button
                  type="submit"
                  disabled={postingComment || !commentText.trim()}
                  className="w-full py-2.5 rounded-lg bg-ink text-canvas text-[13px] font-semibold hover:bg-gold hover:text-ink transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send size={14} />
                  <span>{postingComment ? 'Posting…' : 'Post Comment'}</span>
                </button>
              </form>
            </div>
          </Modal>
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
              <div className="h-14 px-5 sm:px-8 flex items-center justify-between gap-4 border-b border-ink/8 bg-white shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[12.5px] font-medium text-ink/50 tabular-nums">
                    {currentIdx + 1} / {photographs.length}
                  </span>
                  <span className="text-[13px] text-ink/75 truncate hidden sm:inline">
                    {lightbox.filename}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {design.allow_favorites && (
                    <button
                      type="button"
                      onClick={() => toggleFavorite(lightbox.id)}
                      aria-label={isFav ? 'Remove favorite' : 'Favorite photograph'}
                      className={`h-9 px-3 rounded-full border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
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
                      className={`h-9 px-3.5 rounded-full border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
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

              {/* Full-Screen Photo Canvas + Optional Slide-Over Comment Drawer */}
              <div className="flex-1 min-h-0 flex relative overflow-hidden bg-white">
                {/* Main Unobstructed Full-View Photo Stage */}
                <div className="flex-1 relative flex items-center justify-center p-6 sm:p-10 min-w-0">
                  {isVideo(lightbox) ? (
                    <VideoStage
                      src={lightbox.url}
                      className="max-h-[calc(100vh-110px)] max-w-[85vw]"
                      onSwipe={(direction) => step(direction === 'next' ? 1 : -1)}
                    />
                  ) : (
                    <SwipeArea onSwipe={(direction) => step(direction === 'next' ? 1 : -1)}>
                      <img
                        src={lightbox.url}
                        alt={lightbox.filename}
                        className="max-h-[calc(100vh-110px)] max-w-[82vw] w-auto h-auto object-contain mx-auto shadow-sm"
                        draggable={false}
                      />
                    </SwipeArea>
                  )}

                  {/* Left / Right Clean Circular Arrows (Pic-Time style) */}
                  {photographs.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous photograph"
                        onClick={() => step(-1)}
                        className="absolute left-4 sm:left-8 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white hover:bg-canvas border border-ink/12 text-ink/75 hover:text-ink flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        aria-label="Next photograph"
                        onClick={() => step(1)}
                        className="absolute right-4 sm:right-8 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white hover:bg-canvas border border-ink/12 text-ink/75 hover:text-ink flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </div>

                {/* Slide-Over Per-Photo Comment Panel (opens only when toggled) */}
                {allowComments && lightboxCommentsOpen && (
                  <aside className="w-full sm:w-[360px] shrink-0 bg-white border-l border-ink/10 flex flex-col justify-between h-full">
                    <div className="p-4 border-b border-ink/10 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-ink truncate">
                          Comments on this frame
                        </div>
                        <div className="text-[11px] text-ink/50 truncate">
                          {lightbox.filename}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Hide comments"
                        onClick={() => setLightboxCommentsOpen(false)}
                        className="p-1.5 rounded-lg text-ink/50 hover:text-ink cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                      {lightboxComments.length === 0 ? (
                        <p className="text-[12.5px] text-ink/50 text-center py-8">
                          No comments on this photo yet. Share feedback or request a retouch below.
                        </p>
                      ) : (
                        lightboxComments.map((cm) => (
                          <div
                            key={cm.id}
                            className="p-3 rounded-xl bg-canvas border border-ink/10 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-ink">
                                {cm.author_name}
                              </span>
                              <span className="text-[10px] uppercase tracking-wider text-gold-deep font-semibold">
                                {cm.kind === 'amendment' ? 'Edit Request' : 'Note'}
                              </span>
                            </div>
                            <p className="text-[12.5px] text-ink/80 leading-relaxed">{cm.body}</p>
                          </div>
                        ))
                      )}
                    </div>

                    <form
                      onSubmit={(e) => void handleSubmitComment(e, lightbox.id)}
                      className="p-4 border-t border-ink/10 bg-canvas/60 space-y-2.5"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          placeholder="Your name"
                          className="bg-white border border-ink/15 rounded-lg px-2.5 py-1.5 text-[12px] outline-none focus:border-gold"
                        />
                        <select
                          value={commentKind}
                          onChange={(e) =>
                            setCommentKind(e.target.value as 'comment' | 'amendment')
                          }
                          className="bg-white border border-ink/15 rounded-lg px-2.5 py-1.5 text-[12px] outline-none focus:border-gold"
                        >
                          <option value="comment">Comment</option>
                          <option value="amendment">Edit Request</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder="Comment on this photo…"
                          className="flex-1 bg-white border border-ink/15 rounded-lg px-3 py-2 text-[12.5px] outline-none focus:border-gold"
                        />
                        <button
                          type="submit"
                          disabled={postingComment || !commentText.trim()}
                          className="px-3.5 py-2 rounded-lg bg-ink text-canvas hover:bg-gold hover:text-ink transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <Send size={14} />
                        </button>
                      </div>
                      {commentError && <p className="text-[11.5px] text-danger">{commentError}</p>}
                    </form>
                  </aside>
                )}
              </div>
            </div>
          );
        })()}
      </main>
    </ClientScreenSecurityShield>
  );
}

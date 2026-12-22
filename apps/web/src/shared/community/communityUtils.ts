/**
 * Shared helpers for Cabmora Community timestamps, photo/video media detection,
 * and presigned URL stabilization so background polling never interrupts video
 * playback or forces images to reload.
 */
import type { CommunityFeedDto } from '@cabmora/api-client';

const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|ogg|ogv|mkv|avi|3gp)$/i;
const VIDEO_FRAG_RE = /#ext=\.?(mp4|mov|webm|m4v|ogg|ogv|mkv|avi|3gp)\b/i;

export function isVideoMediaUrl(url: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (VIDEO_FRAG_RE.test(lower)) return true;
  if (/response-content-type=video/i.test(lower)) return true;
  const withoutQuery = lower.split('?')[0]?.split('#')[0] ?? lower;
  return VIDEO_EXT_RE.test(withoutQuery);
}

/**
 * Strip internal `#ext=...` hints before passing a URL to `<img src>` or `<video src>`.
 * Keeps the URL clean for HTML5 Media Fragment parsers on Safari/iOS/Chrome.
 */
export function stripMediaFragment(url: string): string {
  if (!url) return '';
  const hashIdx = url.indexOf('#');
  return hashIdx === -1 ? url : url.slice(0, hashIdx);
}

/**
 * Derive a stable identity key for a media URL independent of rotating query
 * parameters (`?expires=...&signature=...` or `?X-Amz-Date=...&X-Amz-Signature=...`).
 */
export function canonicalMediaKey(url: string): string {
  if (!url) return '';
  const [beforeHash, hash = ''] = url.split('#');
  const [pathOnly] = (beforeHash ?? '').split('?');
  return hash ? `${pathOnly}#${hash}` : (pathOnly ?? url);
}

function stabilizeUrl(
  nextUrl: string,
  prevByCanonical: Map<string, string>,
): string {
  if (!nextUrl) return nextUrl;
  const key = canonicalMediaKey(nextUrl);
  const existing = prevByCanonical.get(key);
  if (existing) return existing;
  prevByCanonical.set(key, nextUrl);
  return nextUrl;
}

/**
 * Merge an incoming polled CommunityFeedDto into the previous state while keeping
 * identical object-URL references whenever the underlying storage key hasn't changed.
 * This prevents `<video>` playback resets and `<img>` reloads during background sync.
 */
export function mergeFeedPreservingMediaUrls(
  prev: CommunityFeedDto,
  next: CommunityFeedDto,
): CommunityFeedDto {
  const prevUrlMap = new Map<string, string>();
  const remember = (u?: string | null) => {
    if (u) prevUrlMap.set(canonicalMediaKey(u), u);
  };

  for (const p of prev.posts) {
    remember(p.creator_avatar);
    for (const u of p.media_urls) remember(u);
    for (const c of p.comments) remember(c.author_avatar);
  }
  for (const f of prev.followers) remember(f.avatar);
  for (const col of prev.collaborations) remember(col.requester_avatar);

  const stabilized: CommunityFeedDto = {
    ...next,
    posts: next.posts.map((post) => ({
      ...post,
      creator_avatar: stabilizeUrl(post.creator_avatar, prevUrlMap),
      media_urls: post.media_urls.map((u) => stabilizeUrl(u, prevUrlMap)),
      comments: post.comments.map((cm) => ({
        ...cm,
        author_avatar: stabilizeUrl(cm.author_avatar, prevUrlMap),
      })),
    })),
    followers: next.followers.map((f) => ({
      ...f,
      avatar: stabilizeUrl(f.avatar, prevUrlMap),
    })),
    collaborations: next.collaborations.map((col) => ({
      ...col,
      requester_avatar: stabilizeUrl(col.requester_avatar, prevUrlMap),
    })),
  };

  // Avoid triggering any React re-render if nothing meaningful changed
  if (
    prev.posts.length === stabilized.posts.length &&
    prev.followers_count === stabilized.followers_count &&
    prev.collaborations.length === stabilized.collaborations.length &&
    prev.auto_followed_creator_ids.length === stabilized.auto_followed_creator_ids.length
  ) {
    try {
      if (JSON.stringify(prev) === JSON.stringify(stabilized)) {
        return prev;
      }
    } catch {
      // fall through
    }
  }

  return stabilized;
}

export function formatRelativeTime(iso?: string | null, fallback = 'Just now'): string {
  if (!iso) return fallback || 'Just now';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return fallback || 'Just now';

  const now = new Date();
  const diffSec = Math.max(0, Math.floor((now.getTime() - parsed.getTime()) / 1000));
  if (diffSec < 45) return 'Just now';

  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return mins === 1 ? '1 minute ago' : `${mins} minutes ago`;

  const hours = Math.floor(mins / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;

  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThen = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
  const calDays = Math.round((startToday - startThen) / 86_400_000);
  if (calDays <= 1) return 'Yesterday';
  if (calDays < 7) return `${calDays} days ago`;

  return parsed.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Shared helpers for Cabmora Community timestamps and photo/video media detection.
 */

export function isVideoMediaUrl(url: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (/#ext=\.(mp4|mov|webm|m4v|ogg|ogv|mkv|avi|3gp)\b/.test(lower)) return true;
  const withoutQuery = lower.split('?')[0]?.split('#')[0] ?? lower;
  return /\.(mp4|mov|webm|m4v|ogg|ogv|mkv|avi|3gp)$/.test(withoutQuery);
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

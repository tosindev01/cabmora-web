export { PORTRAIT_BIAS, focalStyle } from './focal';

/**
 * What kind of file is behind a link.
 *
 * In `shared/` because three features ask it — the client gallery, the public
 * share page and the project screens — and a `.endsWith('.mp4')` in each is
 * how a `.mov` ends up inside an `<img>` tag.
 *
 * Reads the media type the API sends rather than the filename. `final.mov` can
 * be H.264 or ProRes and the extension says nothing about it; the server knows
 * what was uploaded.
 */
const VIDEO_EXT_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  '3gp': 'video/3gpp',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
};

const IMAGE_EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
};

/**
 * Resolve a reliable MIME type for uploads even when a browser leaves `file.type`
 * blank (very common for `.mov`, `.mkv`, `.m4v`, and camera video files).
 */
export function inferMediaContentType(file: { name: string; type?: string | null }): string {
  const rawType = (file.type || '').trim().toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext && ext in VIDEO_EXT_MIME) {
    return rawType.startsWith('video/') ? rawType : VIDEO_EXT_MIME[ext]!;
  }
  if (rawType.startsWith('image/') || rawType.startsWith('video/')) {
    return rawType;
  }
  if (ext && ext in IMAGE_EXT_MIME) {
    return IMAGE_EXT_MIME[ext]!;
  }
  return rawType || 'image/jpeg';
}

export function isVideo(media: {
  content_type?: string | null;
  filename?: string | null;
}): boolean {
  if (media.content_type?.toLowerCase().startsWith('video/')) return true;
  if (media.filename && /\.(mp4|mov|webm|m4v|ogg|ogv|mkv|avi|3gp)$/i.test(media.filename)) {
    return true;
  }
  return false;
}

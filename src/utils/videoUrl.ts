export type VideoPlayKind = 'embed' | 'video' | 'external';

export interface ResolvedVideoSource {
  kind: VideoPlayKind;
  platform: string;
  originalUrl: string;
  normalizedUrl: string;
  embedUrl?: string;
  streamUrl?: string;
  autoThumbnailUrl?: string;
  isVertical?: boolean;
  needsServerResolve?: boolean;
}

const DIRECT_VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv|ogg|3gp|mkv)(?:[?#].*)?$/i;

function decodeBasicHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

/**
 * Normalizes admin/user video input:
 * - Extracts `src="..."` safely if an `<iframe ...>` or `<video ...>` embed snippet was pasted
 * - Prepends `https://` when a bare domain like `youtube.com/...` or `tiktok.com/...` was pasted
 * - Blocks unsafe schemes like `javascript:` or `data:text/html`
 */
export function extractVideoUrlInput(raw: string): string {
  let trimmed = (raw || '').trim();
  if (!trimmed) return '';

  // Safely extract src from pasted HTML embed snippet without rendering HTML
  if (/<(iframe|video|source|embed)\b/i.test(trimmed)) {
    const srcMatch = trimmed.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const extracted = srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || '';
    if (extracted) {
      trimmed = decodeBasicHtmlEntities(extracted.trim());
    }
  }

  // Handle protocol-relative URLs
  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`;
  }

  // Allow relative app assets and safe data:video/* uploads
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  if (/^data:video\/[a-zA-Z0-9.+-]+;base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^(javascript|vbscript|data):/i.test(trimmed)) {
    return '';
  }

  // Auto-prepend https:// for pasted schemeless domains (e.g., "youtu.be/xyz", "www.tiktok.com/...")
  if (!/^https?:\/\//i.test(trimmed) && /^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  return trimmed;
}

export function isSafeHttpWebUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeVideoStreamUrl(raw: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('/') && !raw.startsWith('//')) return true;
  if (/^data:video\/[a-zA-Z0-9.+-]+;base64,/i.test(raw)) return true;
  return isSafeHttpWebUrl(raw);
}

function parseYouTubeTimestamp(rawTime: string | null): number | null {
  if (!rawTime) return null;
  if (/^\d+$/.test(rawTime)) return Number(rawTime);
  const match = rawTime.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return null;
  const h = Number(match[1] || 0);
  const m = Number(match[2] || 0);
  const s = Number(match[3] || 0);
  const total = h * 3600 + m * 60 + s;
  return total > 0 ? total : null;
}

function formatHostnameLabel(hostname: string): string {
  const clean = hostname.replace(/^(www|m|web|clips)\./i, '');
  const primary = clean.split('.')[0] || clean;
  if (!primary) return 'External Video';
  return primary.charAt(0).toUpperCase() + primary.slice(1);
}

/**
 * Synchronously resolves any video URL into an embeddable iframe URL,
 * a direct HTML5 `<video>` stream URL, or flags `needsServerResolve` for
 * shortened links (vt.tiktok.com, fb.watch, bit.ly) and arbitrary video pages.
 */
export function resolveClientVideoSource(rawInput: string): ResolvedVideoSource {
  const normalized = extractVideoUrlInput(rawInput);
  if (!normalized) {
    return {
      kind: 'external',
      platform: 'Video Link',
      originalUrl: rawInput,
      normalizedUrl: '',
    };
  }

  // 1. Uploaded / local relative video files or base64 video data URIs
  if (
    /^data:video\//i.test(normalized) ||
    normalized.startsWith('/assets/uploads/') ||
    (normalized.startsWith('/') && !normalized.startsWith('//'))
  ) {
    return {
      kind: 'video',
      platform: 'Uploaded Video',
      originalUrl: rawInput,
      normalizedUrl: normalized,
      streamUrl: normalized,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return {
      kind: 'external',
      platform: 'Video Link',
      originalUrl: rawInput,
      normalizedUrl: normalized,
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      kind: 'external',
      platform: 'Video Link',
      originalUrl: rawInput,
      normalizedUrl: normalized,
    };
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  // 2. Dropbox direct stream transformation (?raw=1)
  if (host === 'dropbox.com' || host.endsWith('.dropbox.com') || host === 'dl.dropboxusercontent.com') {
    const rawUrl = new URL(normalized);
    if (host !== 'dl.dropboxusercontent.com') {
      rawUrl.searchParams.delete('dl');
      rawUrl.searchParams.set('raw', '1');
    }
    return {
      kind: 'video',
      platform: 'Dropbox',
      originalUrl: rawInput,
      normalizedUrl: normalized,
      streamUrl: rawUrl.toString(),
    };
  }

  // 3. Direct media files (.mp4, .webm, .mov, etc.) or Supabase storage public files
  if (DIRECT_VIDEO_EXT_RE.test(pathname) || DIRECT_VIDEO_EXT_RE.test(normalized)) {
    return {
      kind: 'video',
      platform: 'Direct Video',
      originalUrl: rawInput,
      normalizedUrl: normalized,
      streamUrl: normalized,
    };
  }

  // 4. YouTube (watch, shorts, live, embed, v, youtu.be, youtube-nocookie)
  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtube-nocookie.com' ||
    host.endsWith('.youtube-nocookie.com')
  ) {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = pathname.replace(/^\/+/, '').split('/')[0] || '';
    } else if (pathname.startsWith('/watch')) {
      videoId = parsed.searchParams.get('v') || '';
    } else {
      const segMatch = pathname.match(/^\/(?:shorts|live|embed|v)\/([a-zA-Z0-9_-]{6,})/);
      if (segMatch?.[1]) {
        videoId = segMatch[1];
      } else {
        videoId = parsed.searchParams.get('v') || '';
      }
    }

    if (videoId && /^[a-zA-Z0-9_-]{6,}$/.test(videoId)) {
      const startSec = parseYouTubeTimestamp(
        parsed.searchParams.get('t') || parsed.searchParams.get('start')
      );
      const embedParams = new URLSearchParams({ rel: '0' });
      if (startSec) embedParams.set('start', String(startSec));
      return {
        kind: 'embed',
        platform: pathname.startsWith('/shorts/') ? 'YouTube Shorts' : 'YouTube',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://www.youtube.com/embed/${videoId}?${embedParams.toString()}`,
        autoThumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    }
  }

  // 5. Vimeo (public + unlisted hash e.g. vimeo.com/123456/abcdef)
  if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
    if (host === 'player.vimeo.com' && pathname.includes('/video/')) {
      return {
        kind: 'embed',
        platform: 'Vimeo',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: normalized,
      };
    }
    const vimeoUnlisted = pathname.match(/\/(\d+)(?:\/([a-zA-Z0-9]+))?/);
    if (vimeoUnlisted?.[1]) {
      const hash = vimeoUnlisted[2];
      return {
        kind: 'embed',
        platform: 'Vimeo',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://player.vimeo.com/video/${vimeoUnlisted[1]}${hash ? `?h=${hash}` : ''}`,
      };
    }
  }

  // 6. TikTok
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const tiktokMatch =
      pathname.match(/\/@[^/]+\/(?:video|photo)\/(\d+)/) ||
      pathname.match(/\/embed\/(?:v2\/)?(\d+)/) ||
      pathname.match(/\/v\/(\d+)/);
    if (tiktokMatch?.[1]) {
      return {
        kind: 'embed',
        platform: 'TikTok',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://www.tiktok.com/embed/v2/${tiktokMatch[1]}`,
        isVertical: true,
      };
    }
    // Short links like vt.tiktok.com / vm.tiktok.com / tiktok.com/t/...
    return {
      kind: 'external',
      platform: 'TikTok',
      originalUrl: rawInput,
      normalizedUrl: normalized,
      isVertical: true,
      needsServerResolve: true,
    };
  }

  // 7. Instagram (Reels, Posts, IGTV)
  if (host === 'instagram.com' || host.endsWith('.instagram.com') || host === 'instagr.am') {
    const igMatch = pathname.match(/^\/(?:[^/]+\/)?(reel|reels|p|tv)\/([a-zA-Z0-9_-]+)/);
    if (igMatch?.[2]) {
      const kindSeg = igMatch[1].toLowerCase() === 'p' ? 'p' : 'reel';
      return {
        kind: 'embed',
        platform: kindSeg === 'reel' ? 'Instagram Reel' : 'Instagram',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://www.instagram.com/${kindSeg}/${igMatch[2]}/embed/`,
        isVertical: kindSeg === 'reel',
      };
    }
    return {
      kind: 'external',
      platform: 'Instagram',
      originalUrl: rawInput,
      normalizedUrl: normalized,
      needsServerResolve: true,
    };
  }

  // 8. Facebook (videos, reels, watch, fb.watch, share links)
  if (
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.watch' ||
    host === 'fb.com' ||
    host.endsWith('.fb.com')
  ) {
    if (pathname.includes('/plugins/video.php')) {
      return {
        kind: 'embed',
        platform: 'Facebook',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: normalized,
      };
    }
    const isShortOrShare = host === 'fb.watch' || pathname.startsWith('/share/');
    const isReel = pathname.includes('/reel/');
    const pluginUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
      normalized
    )}&show_text=false&width=560`;
    return {
      kind: 'embed',
      platform: isReel ? 'Facebook Reel' : 'Facebook',
      originalUrl: rawInput,
      normalizedUrl: normalized,
      embedUrl: pluginUrl,
      isVertical: isReel,
      needsServerResolve: isShortOrShare,
    };
  }

  // 9. Dailymotion
  if (host === 'dailymotion.com' || host.endsWith('.dailymotion.com') || host === 'dai.ly') {
    const dmMatch =
      host === 'dai.ly'
        ? pathname.match(/^\/([a-zA-Z0-9]+)/)
        : pathname.match(/^\/(?:embed\/)?video\/([a-zA-Z0-9]+)/);
    if (dmMatch?.[1]) {
      return {
        kind: 'embed',
        platform: 'Dailymotion',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://www.dailymotion.com/embed/video/${dmMatch[1]}`,
      };
    }
  }

  // 10. Google Drive
  if (host === 'drive.google.com') {
    const fileMatch = pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get('id');
    const driveId = fileMatch?.[1] || idParam;
    if (driveId && /^[a-zA-Z0-9_-]+$/.test(driveId)) {
      return {
        kind: 'embed',
        platform: 'Google Drive',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      };
    }
  }

  // 11. Streamable
  if (host === 'streamable.com' || host.endsWith('.streamable.com')) {
    const stMatch = pathname.match(/^\/(?:e\/|o\/)?([a-zA-Z0-9]+)/);
    if (stMatch?.[1]) {
      return {
        kind: 'embed',
        platform: 'Streamable',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://streamable.com/e/${stMatch[1]}`,
      };
    }
  }

  // 12. Loom
  if (host === 'loom.com' || host.endsWith('.loom.com')) {
    const loomMatch = pathname.match(/^\/(?:share|embed)\/([a-zA-Z0-9]+)/);
    if (loomMatch?.[1]) {
      return {
        kind: 'embed',
        platform: 'Loom',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://www.loom.com/embed/${loomMatch[1]}`,
      };
    }
  }

  // 13. Wistia
  if (host === 'wistia.com' || host.endsWith('.wistia.com') || host.endsWith('.wistia.net')) {
    const wistiaMatch = pathname.match(/\/(?:medias|iframe)\/([a-zA-Z0-9]+)/);
    if (wistiaMatch?.[1]) {
      return {
        kind: 'embed',
        platform: 'Wistia',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://fast.wistia.net/embed/iframe/${wistiaMatch[1]}`,
      };
    }
  }

  // 14. Twitch clips & VODs
  if (host === 'twitch.tv' || host.endsWith('.twitch.tv')) {
    const parentHost =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'localhost';
    const videoMatch = pathname.match(/^\/videos\/(\d+)/);
    if (videoMatch?.[1]) {
      return {
        kind: 'embed',
        platform: 'Twitch',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://player.twitch.tv/?video=${videoMatch[1]}&parent=${encodeURIComponent(parentHost)}&autoplay=false`,
      };
    }
    const clipMatch =
      host === 'clips.twitch.tv'
        ? pathname.match(/^\/([a-zA-Z0-9_-]+)/)
        : pathname.match(/\/clip\/([a-zA-Z0-9_-]+)/);
    if (clipMatch?.[1]) {
      return {
        kind: 'embed',
        platform: 'Twitch Clip',
        originalUrl: rawInput,
        normalizedUrl: normalized,
        embedUrl: `https://clips.twitch.tv/embed?clip=${clipMatch[1]}&parent=${encodeURIComponent(parentHost)}&autoplay=false`,
      };
    }
  }

  // 15. Any generic embed player URL (`player.*`, `/embed/`, `/player/`)
  if (
    host.startsWith('player.') ||
    /\/embed(?:\/|$)/i.test(pathname) ||
    /\/player(?:\/|$)/i.test(pathname)
  ) {
    return {
      kind: 'embed',
      platform: formatHostnameLabel(host),
      originalUrl: rawInput,
      normalizedUrl: normalized,
      embedUrl: normalized,
    };
  }

  // 16. Unknown external link (could be a raw CDN video URL without extension, a shortened link, or an HTML page with og:video)
  return {
    kind: 'video',
    platform: formatHostnameLabel(host),
    originalUrl: rawInput,
    normalizedUrl: normalized,
    streamUrl: normalized,
    needsServerResolve: true,
  };
}

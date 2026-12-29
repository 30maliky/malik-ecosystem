import type { DownloadFormat, DownloadQuality } from "@malik/shared";

export type DetectedMediaKind = "video" | "audio" | "image" | "file";

/**
 * Canonicalizes noisy platform URLs so yt-dlp (especially on Mobile) never trips over
 * YouTube Music auth/radio-mix quirks or Instagram/TikTok tracking query strings.
 * Note: Call `detectMediaFromUrl()` on the original URL FIRST so `music.youtube.com`
 * is still recognized as Audio (MP3), then pass `normalizeDownloadUrl()` to the engine.
 */
export function normalizeDownloadUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();

  // YouTube Music / Mobile YouTube / Standard YouTube -> canonical watch URL (strips RD radio mix & tracking)
  if (host === "music.youtube.com" || host === "m.youtube.com" || host === "youtube.com") {
    const vid = parsed.searchParams.get("v");
    if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
      return `https://www.youtube.com/watch?v=${vid}`;
    }
    if (parsed.pathname.startsWith("/shorts/")) {
      const shortId = parsed.pathname.split("/")[2];
      if (shortId && /^[a-zA-Z0-9_-]{6,20}$/.test(shortId)) {
        return `https://www.youtube.com/watch?v=${shortId}`;
      }
    }
  }

  if (host === "youtu.be") {
    const id = parsed.pathname.replace(/^\/+/, "").split("/")[0];
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return `https://www.youtube.com/watch?v=${id}`;
    }
  }

  // Strip Instagram / TikTok tracking query params that can trigger rate-limits or extractor glitches
  if (host === "instagram.com" || host === "m.instagram.com") {
    parsed.search = "";
    return parsed.toString();
  }

  if (host === "tiktok.com" || host === "m.tiktok.com") {
    parsed.search = "";
    return parsed.toString();
  }

  return trimmed;
}

export interface DetectedMediaInfo {
  kind: DetectedMediaKind;
  label: string;
  platform: string;
  format: DownloadFormat;
  suggestedQuality: DownloadQuality;
  suggestedFileName?: string;
}

const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".svg", ".bmp", ".heic", ".ico"]);
const AUDIO_EXTS = new Set([".mp3", ".m4a", ".wav", ".flac", ".ogg", ".opus", ".aac"]);
const VIDEO_EXTS = new Set([".mp4", ".mkv", ".webm", ".mov", ".m4v", ".avi"]);
const FILE_EXTS = new Set([
  ".pdf",
  ".zip",
  ".rar",
  ".7z",
  ".tar",
  ".gz",
  ".docx",
  ".xlsx",
  ".pptx",
  ".csv",
  ".json",
  ".txt",
  ".apk",
  ".exe",
  ".msi"
]);

const AUDIO_HOSTS = [
  "music.youtube.com",
  "soundcloud.com",
  "on.soundcloud.com",
  "bandcamp.com",
  "mixcloud.com",
  "audiomack.com",
  "vocaroo.com",
  "voca.ro"
];

const IMAGE_HOSTS = [
  "pbs.twimg.com",
  "i.redd.it",
  "i.imgur.com",
  "images.unsplash.com",
  "images.pexels.com",
  "i.pinimg.com"
];

function extractExt(url: URL): string {
  const pathname = url.pathname || "";
  const dot = pathname.lastIndexOf(".");
  if (dot > pathname.lastIndexOf("/")) {
    const ext = pathname.slice(dot).toLowerCase();
    if (ext.length >= 2 && ext.length <= 6) return ext;
  }
  const fmtParam = (url.searchParams.get("format") || url.searchParams.get("ext") || "").toLowerCase();
  if (fmtParam && /^[a-z0-9]{2,5}$/.test(fmtParam)) {
    return `.${fmtParam}`;
  }
  return "";
}

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function detectPlatformName(host: string): string {
  const h = host.replace(/^www\./, "").toLowerCase();
  if (h === "music.youtube.com") return "YouTube Music";
  if (hostMatches(h, "youtube.com") || h === "youtu.be") return "YouTube";
  if (h === "x.com" || hostMatches(h, "twitter.com") || h === "pbs.twimg.com") return "X";
  if (hostMatches(h, "instagram.com")) return "Instagram";
  if (hostMatches(h, "tiktok.com")) return "TikTok";
  if (hostMatches(h, "soundcloud.com")) return "SoundCloud";
  if (hostMatches(h, "reddit.com") || h === "i.redd.it" || h === "v.redd.it" || h === "redd.it") return "Reddit";
  if (hostMatches(h, "twitch.tv")) return "Twitch";
  if (hostMatches(h, "vimeo.com")) return "Vimeo";
  if (hostMatches(h, "facebook.com") || h === "fb.watch") return "Facebook";
  if (hostMatches(h, "pinterest.com") || h === "i.pinimg.com") return "Pinterest";
  if (hostMatches(h, "imgur.com")) return "Imgur";
  if (hostMatches(h, "unsplash.com")) return "Unsplash";
  const parts = h.split(".");
  const label = parts.length >= 3 && parts[parts.length - 2]!.length <= 3 ? parts[parts.length - 3] : parts[parts.length - 2];
  return label?.replace(/^./, (c) => c.toUpperCase()) || "Web";
}

function buildDirectFileName(url: URL, fallbackExt: string): string {
  const rawSeg = (url.pathname || "").split("/").filter(Boolean).pop() || "";
  let seg = rawSeg;
  try {
    seg = decodeURIComponent(rawSeg);
  } catch {
    seg = rawSeg;
  }
  const cleanSeg = seg.replace(/[<>:"/\\|?*]+/g, "_").trim();
  if (cleanSeg) {
    if (fallbackExt && !cleanSeg.toLowerCase().endsWith(fallbackExt)) {
      return `${cleanSeg}${fallbackExt}`;
    }
    return cleanSeg;
  }
  return `medya-${Date.now()}${fallbackExt || ""}`;
}

/**
 * Automatically classifies any HTTP(S) URL into Image, Audio, Video, or File
 * and picks the optimal download format + quality without asking the user.
 */
export function detectMediaFromUrl(
  rawUrl: string,
  preferredVideoQuality: DownloadQuality = "1080",
  preferredAudioQuality: DownloadQuality = "192"
): DetectedMediaInfo | null {
  const trimmed = rawUrl.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  const ext = extractExt(parsed);
  const platform = detectPlatformName(host);

  const videoQ: DownloadQuality =
    preferredVideoQuality === "best" ||
    preferredVideoQuality === "1080" ||
    preferredVideoQuality === "720" ||
    preferredVideoQuality === "480"
      ? preferredVideoQuality
      : "1080";

  const audioQ: DownloadQuality =
    preferredAudioQuality === "320" ||
    preferredAudioQuality === "192" ||
    preferredAudioQuality === "128"
      ? preferredAudioQuality
      : "192";

  // 1. Direct image URL or known image CDN
  if (IMAGE_EXTS.has(ext) || IMAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    const finalExt = IMAGE_EXTS.has(ext) ? ext : ".jpg";
    return {
      kind: "image",
      label: "Resim",
      platform,
      format: "direct",
      suggestedQuality: videoQ,
      suggestedFileName: buildDirectFileName(parsed, finalExt)
    };
  }

  // 2. Direct audio file
  if (AUDIO_EXTS.has(ext)) {
    return {
      kind: "audio",
      label: `Ses (${ext.slice(1).toUpperCase()})`,
      platform,
      format: "direct",
      suggestedQuality: audioQ,
      suggestedFileName: buildDirectFileName(parsed, ext)
    };
  }

  // 3. Direct video file
  if (VIDEO_EXTS.has(ext)) {
    return {
      kind: "video",
      label: `Video (${ext.slice(1).toUpperCase()})`,
      platform,
      format: "direct",
      suggestedQuality: videoQ,
      suggestedFileName: buildDirectFileName(parsed, ext)
    };
  }

  // 4. Direct document / archive / binary file
  if (FILE_EXTS.has(ext)) {
    return {
      kind: "file",
      label: `Dosya (${ext.slice(1).toUpperCase()})`,
      platform,
      format: "direct",
      suggestedQuality: videoQ,
      suggestedFileName: buildDirectFileName(parsed, ext)
    };
  }

  // 5. Audio-first streaming platforms (YouTube Music, SoundCloud, Bandcamp, etc.)
  if (AUDIO_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    return {
      kind: "audio",
      label: "Ses · MP3",
      platform,
      format: "mp3",
      suggestedQuality: audioQ
    };
  }

  // 6. Default: Video streaming platform (YouTube, X, Instagram, TikTok, Reddit, Twitch, etc.)
  return {
    kind: "video",
    label: "Video · MP4",
    platform,
    format: "mp4",
    suggestedQuality: videoQ
  };
}

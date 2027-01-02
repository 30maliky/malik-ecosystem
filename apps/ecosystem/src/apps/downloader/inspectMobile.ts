import { resolveSocialMedia, upgradeOriginalImageUrl, type DownloadFormat, type ResolverHttpFetch } from "@malik/shared";
import { detectMediaFromUrl, normalizeDownloadUrl, type DetectedMediaKind } from "./detectMedia";
import { nativeHttpFetch } from "./nativeBridge";

export interface MobileInspectResult {
  ok: boolean;
  error?: string;
  url?: string;
  directUrl?: string;
  photos?: string[];
  title?: string;
  uploader?: string;
  platform?: string;
  thumbnail?: string;
  format?: DownloadFormat;
  kind?: "video" | "audio" | "image";
  isDirectFile?: boolean;
}

const KNOWN_MEDIA_DOMAINS = [
  "youtube.com",
  "youtu.be",
  "music.youtube.com",
  "instagram.com",
  "tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
  "x.com",
  "twitter.com",
  "reddit.com",
  "redd.it",
  "v.redd.it",
  "soundcloud.com",
  "on.soundcloud.com",
  "vimeo.com",
  "twitch.tv",
  "clips.twitch.tv",
  "facebook.com",
  "fb.watch",
  "pinterest.com",
  "pin.it",
  "bandcamp.com",
  "dailymotion.com",
  "imgur.com"
];

function hostMatchesAny(host: string, domains: string[]): boolean {
  const clean = host.replace(/^www\./i, "").toLowerCase();
  return domains.some((d) => clean === d || clean.endsWith(`.${d}`));
}

const browserFallbackFetch: ResolverHttpFetch = async ({ url, headers, timeoutMs }) => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs ?? 10_000);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers,
      signal: controller.signal
    });
    const body = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      finalUrl: res.url || url,
      contentType: res.headers.get("content-type") || undefined,
      body
    };
  } catch {
    return { ok: false, status: 0, finalUrl: url, body: "" };
  } finally {
    window.clearTimeout(timer);
  }
};

async function fetchJsonSafe(
  httpFetch: ResolverHttpFetch,
  url: string
): Promise<Record<string, unknown> | null> {
  try {
    const res = await httpFetch({
      url,
      headers: { Accept: "application/json" },
      timeoutMs: 8_000
    });
    if (!res.ok || !res.body) return null;
    const parsed = JSON.parse(res.body) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function getOEmbedUrl(parsed: URL, canonicalUrl: string): string | null {
  const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtu.be") {
    return `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
  }
  if (host === "tiktok.com" || host === "m.tiktok.com") {
    return `https://www.tiktok.com/oembed?url=${encodeURIComponent(canonicalUrl)}`;
  }
  if (host === "soundcloud.com" || host.endsWith(".soundcloud.com")) {
    return `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(canonicalUrl)}`;
  }
  if (host === "vimeo.com") {
    return `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(canonicalUrl)}`;
  }
  return null;
}

function extractOgMeta(html: string): { title?: string; image?: string } {
  const getMeta = (prop: string): string | undefined => {
    const esc = prop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const r1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${esc}["'][^>]+content=(?:"([^"]*)"|'([^']*)')`,
      "i"
    );
    const r2 = new RegExp(
      `<meta[^>]+content=(?:"([^"]*)"|'([^']*)')[^>]+(?:property|name)=["']${esc}["']`,
      "i"
    );
    const m = html.match(r1) || html.match(r2);
    const val = m?.[1] ?? m?.[2];
    return val
      ? val
          .replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
          .replace(/&#x([0-9a-f]+);/gi, (match, hex: string) => {
            const code = Number.parseInt(hex, 16);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
          })
          .replace(/&#(\d+);/g, (match, dec: string) => {
            const code = Number.parseInt(dec, 10);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
          })
          .trim()
      : undefined;
  };
  return {
    title: getMeta("og:title") || getMeta("twitter:title"),
    image: getMeta("og:image") || getMeta("twitter:image")
  };
}

/**
 * Strictly validates that a URL points to a Video, Audio, or Image resource
 * and resolves real preview metadata (cover thumbnail, title, uploader) on Mobile/Web.
 */
export async function inspectMobileMedia(
  rawUrl: string,
  useNativeHttp: boolean
): Promise<MobileInspectResult> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Geçerli bir bağlantı gir (https://...)." };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Sadece http:// veya https:// bağlantıları desteklenir." };
  }

  const base = detectMediaFromUrl(trimmed, "best", "320");
  if (!base) {
    return { ok: false, error: "Geçerli bir medya bağlantısı bulunamadı." };
  }

  // Reject non-media binary/document files (.pdf, .zip, .exe, .docx, etc.)
  if (base.kind === "file") {
    return { ok: false, error: "Sadece video, ses veya resim bağlantıları desteklenir." };
  }

  const httpFetch: ResolverHttpFetch = useNativeHttp ? nativeHttpFetch : browserFallbackFetch;
  const canonicalUrl = normalizeDownloadUrl(trimmed);

  // 1. Direct Image / Audio / Video file URL
  if (base.format === "direct" && (base.kind === "image" || base.kind === "audio" || base.kind === "video")) {
    const upgradedUrl = base.kind === "image" ? upgradeOriginalImageUrl(trimmed) : trimmed;
    return {
      ok: true,
      url: trimmed,
      directUrl: upgradedUrl,
      title: base.suggestedFileName || base.platform,
      platform: base.platform,
      thumbnail: base.kind === "image" ? upgradedUrl : undefined,
      format: "direct",
      kind: base.kind,
      isDirectFile: true
    };
  }

  // 2. Reject random web pages that aren't known media platforms (e.g. google.com, news articles)
  if (!hostMatchesAny(parsed.hostname, KNOWN_MEDIA_DOMAINS)) {
    return {
      ok: false,
      error: "Bu bağlantı video, ses veya resim içermiyor."
    };
  }

  // 3. Social media resolver (Instagram Reels/Posts, X/Twitter, Reddit) — extracts real cover + direct media
  const social = await resolveSocialMedia(canonicalUrl, httpFetch).catch(() => null);
  if (social?.ok) {
    const kind: "video" | "image" = social.mediaKind === "image" ? "image" : "video";
    return {
      ok: true,
      url: trimmed,
      directUrl: kind === "image" ? social.directUrl : undefined,
      photos: social.photos,
      title: social.title || `${base.platform} içeriği`,
      uploader: social.uploader,
      platform: social.platform || base.platform,
      thumbnail: social.thumbnail || (kind === "image" ? social.directUrl : undefined),
      format: kind === "image" ? "direct" : base.format,
      kind,
      isDirectFile: kind === "image"
    };
  }

  // 4. Official oEmbed metadata (YouTube, YouTube Music, TikTok, SoundCloud, Vimeo)
  const oembedUrl = getOEmbedUrl(parsed, canonicalUrl);
  if (oembedUrl) {
    const oe = await fetchJsonSafe(httpFetch, oembedUrl);
    if (oe && typeof oe.title === "string" && oe.title.trim()) {
      const kind: "video" | "audio" = base.kind === "audio" ? "audio" : "video";
      return {
        ok: true,
        url: trimmed,
        title: oe.title.trim(),
        uploader: typeof oe.author_name === "string" ? oe.author_name.trim() : undefined,
        platform: base.platform,
        thumbnail: typeof oe.thumbnail_url === "string" ? oe.thumbnail_url.trim() : undefined,
        format: kind === "audio" ? "mp3" : "mp4",
        kind,
        isDirectFile: false
      };
    }
  }

  // 5. OpenGraph fallback for known media platforms (e.g. Instagram Reels/Stories, Facebook, Twitch, Pinterest)
  if (useNativeHttp) {
    try {
      const page = await httpFetch({
        url: canonicalUrl,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
          Accept: "text/html,application/xhtml+xml"
        },
        timeoutMs: 8_000
      });
      if (page.ok && page.body) {
        const og = extractOgMeta(page.body);
        if (og.image || og.title) {
          const kind: "video" | "audio" | "image" =
            base.kind === "audio" ? "audio" : base.kind === "image" ? "image" : "video";
          return {
            ok: true,
            url: trimmed,
            title: og.title || `${base.platform} içeriği`,
            platform: base.platform,
            thumbnail: og.image,
            format: kind === "audio" ? "mp3" : kind === "image" ? "direct" : "mp4",
            kind,
            isDirectFile: kind === "image"
          };
        }
      }
    } catch {
      // fall through to clean platform metadata
    }
  }

  // 6. Known media platform (e.g. private/rate-limited Reel or TikTok shortlink)
  const fallbackKind: DetectedMediaKind = base.kind === "audio" ? "audio" : "video";
  return {
    ok: true,
    url: trimmed,
    title: `${base.platform} ${fallbackKind === "audio" ? "sesi" : "videosu"}`,
    platform: base.platform,
    format: fallbackKind === "audio" ? "mp3" : "mp4",
    kind: fallbackKind,
    isDirectFile: false
  };
}

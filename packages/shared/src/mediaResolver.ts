/**
 * Platform-agnostic, multi-tier resilient social & direct media resolver.
 * Shared identically by Desktop (Node fetch) and Mobile (Android nativeHttpFetch),
 * so every fallback improvement ships to all devices in a single OTA update.
 */

export interface ResolverHttpResponse {
  ok: boolean;
  status: number;
  finalUrl?: string;
  contentType?: string;
  body: string;
}

export type ResolverHttpFetch = (options: {
  url: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
}) => Promise<ResolverHttpResponse>;

export interface ResolvedSocialMedia {
  ok: true;
  sourceUrl: string;
  provider: string;
  platform: string;
  title: string;
  uploader?: string;
  mediaKind: "image" | "video";
  directUrl: string;
  thumbnail?: string;
  durationSec?: number;
  photos?: string[];
  mimeType?: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    })
    .replace(/&#(\d+);/g, (match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    })
    .replace(/\\u0026/gi, "&")
    .replace(/\\u003d/gi, "=")
    .replace(/\\u0025/gi, "%")
    .replace(/\\\//g, "/");
}

function sanitizeTitle(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[\\/:*?"<>|\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sliced = Array.from(cleaned).slice(0, 80).join("").replace(/[\s.]+$/g, "");
  return sliced || fallback;
}

function isHttpUrl(value: unknown): value is string {
  return typeof value === "string" && /^https?:\/\//i.test(value.trim());
}

export function upgradeOriginalImageUrl(url: string): string {
  // 1. X / Twitter pbs.twimg.com: always request full uncropped original (`name=orig`)
  if (/^https?:\/\/pbs\.twimg\.com\/media\//i.test(url)) {
    try {
      const parsed = new URL(url);
      if (!parsed.searchParams.has("format")) {
        const extMatch = parsed.pathname.match(/\.(jpg|jpeg|png|webp)$/i);
        if (extMatch?.[1]) {
          parsed.pathname = parsed.pathname.replace(/\.(jpg|jpeg|png|webp)$/i, "");
          parsed.searchParams.set("format", extMatch[1].toLowerCase() === "jpeg" ? "jpg" : extMatch[1].toLowerCase());
        }
      }
      parsed.searchParams.set("name", "orig");
      return parsed.toString();
    } catch {
      return url;
    }
  }

  // 2. Pinterest i.pinimg.com: upgrade resized thumbnails to `/originals/`
  if (/^https?:\/\/i\.pinimg\.com\/\d+x\//i.test(url)) {
    return url.replace(/\/\d+x\//i, "/originals/");
  }

  return url;
}

function dedupeUrls(urls: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of urls) {
    if (!isHttpUrl(raw)) continue;
    const clean = upgradeOriginalImageUrl(decodeHtmlEntities(raw.trim()));
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function extractMetaTag(html: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=(?:"([^"]*)"|'([^']*)')`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]+content=(?:"([^"]*)"|'([^']*)')[^>]+(?:property|name)=["']${escaped}["']`,
    "i"
  );
  const match = html.match(re1) || html.match(re2);
  const raw = match?.[1] ?? match?.[2];
  return raw ? decodeHtmlEntities(raw.trim()) : null;
}

/**
 * Deterministic token formula used by X's official public syndication embed endpoint.
 */
function computeTwitterSyndicationToken(tweetId: string): string {
  const num = Number(tweetId);
  if (!Number.isFinite(num)) return "0";
  return ((num / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

// ---------------------------------------------------------------------------
// 1. X / Twitter 3-Tier Cascade: FxTwitter -> VxTwitter -> Official Syndication
// ---------------------------------------------------------------------------

async function resolveTwitterViaFx(
  tweetId: string,
  sourceUrl: string,
  httpFetch: ResolverHttpFetch
): Promise<ResolvedSocialMedia | null> {
  try {
    const res = await httpFetch({
      url: `https://api.fxtwitter.com/status/${tweetId}`,
      headers: { Accept: "application/json", "User-Agent": "MalikEcosystem/2.0" },
      timeoutMs: 10_000
    });
    if (!res.ok || !res.body) return null;
    const data = JSON.parse(res.body) as {
      tweet?: {
        text?: string;
        author?: { name?: string; screen_name?: string };
        media?: {
          photos?: Array<{ url?: string }>;
          videos?: Array<{ url?: string; thumbnail_url?: string; duration?: number }>;
        };
      };
    };
    const tweet = data?.tweet;
    if (!tweet) return null;

    const uploader =
      tweet.author?.name || (tweet.author?.screen_name ? `@${tweet.author.screen_name}` : undefined);
    const title = sanitizeTitle(tweet.text, uploader ? `${uploader} - X` : `x_${tweetId}`);

    const photos = dedupeUrls((tweet.media?.photos ?? []).map((p) => p.url));
    if (photos.length > 0) {
      return {
        ok: true,
        sourceUrl,
        provider: "fxtwitter",
        platform: "X / Twitter",
        title,
        uploader,
        mediaKind: "image",
        directUrl: photos[0]!,
        thumbnail: photos[0],
        photos,
        mimeType: "image/jpeg"
      };
    }

    const firstVideo = (tweet.media?.videos ?? []).find((v) => isHttpUrl(v.url));
    if (firstVideo?.url) {
      return {
        ok: true,
        sourceUrl,
        provider: "fxtwitter",
        platform: "X / Twitter",
        title,
        uploader,
        mediaKind: "video",
        directUrl: firstVideo.url,
        thumbnail: firstVideo.thumbnail_url,
        durationSec: typeof firstVideo.duration === "number" ? Math.round(firstVideo.duration) : undefined,
        mimeType: "video/mp4"
      };
    }
  } catch {
    // fall through to next tier
  }
  return null;
}

async function resolveTwitterViaVx(
  tweetId: string,
  sourceUrl: string,
  httpFetch: ResolverHttpFetch
): Promise<ResolvedSocialMedia | null> {
  try {
    const res = await httpFetch({
      url: `https://api.vxtwitter.com/Twitter/status/${tweetId}`,
      headers: { Accept: "application/json", "User-Agent": "MalikEcosystem/2.0" },
      timeoutMs: 10_000
    });
    if (!res.ok || !res.body) return null;
    const data = JSON.parse(res.body) as {
      text?: string;
      user_name?: string;
      user_screen_name?: string;
      media_extended?: Array<{
        type?: string;
        url?: string;
        thumbnail_url?: string;
        duration_millis?: number;
      }>;
    };

    const uploader = data.user_name || (data.user_screen_name ? `@${data.user_screen_name}` : undefined);
    const title = sanitizeTitle(data.text, uploader ? `${uploader} - X` : `x_${tweetId}`);
    const media = Array.isArray(data.media_extended) ? data.media_extended : [];

    const photos = dedupeUrls(
      media.filter((m) => m.type === "image").map((m) => m.url)
    );
    if (photos.length > 0) {
      return {
        ok: true,
        sourceUrl,
        provider: "vxtwitter",
        platform: "X / Twitter",
        title,
        uploader,
        mediaKind: "image",
        directUrl: photos[0]!,
        thumbnail: photos[0],
        photos,
        mimeType: "image/jpeg"
      };
    }

    const video = media.find((m) => (m.type === "video" || m.type === "gif") && isHttpUrl(m.url));
    if (video?.url) {
      return {
        ok: true,
        sourceUrl,
        provider: "vxtwitter",
        platform: "X / Twitter",
        title,
        uploader,
        mediaKind: "video",
        directUrl: video.url,
        thumbnail: video.thumbnail_url,
        durationSec:
          typeof video.duration_millis === "number" ? Math.round(video.duration_millis / 1000) : undefined,
        mimeType: "video/mp4"
      };
    }
  } catch {
    // fall through to next tier
  }
  return null;
}

async function resolveTwitterViaOfficialSyndication(
  tweetId: string,
  sourceUrl: string,
  httpFetch: ResolverHttpFetch
): Promise<ResolvedSocialMedia | null> {
  try {
    const token = computeTwitterSyndicationToken(tweetId);
    const res = await httpFetch({
      url: `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&lang=en&token=${token}`,
      headers: {
        Accept: "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
      },
      timeoutMs: 10_000
    });
    if (!res.ok || !res.body) return null;
    const data = JSON.parse(res.body) as {
      text?: string;
      user?: { name?: string; screen_name?: string };
      photos?: Array<{ url?: string }>;
      mediaDetails?: Array<{
        type?: string;
        media_url_https?: string;
        video_info?: {
          duration_millis?: number;
          variants?: Array<{ content_type?: string; bitrate?: number; url?: string }>;
        };
      }>;
    };

    const uploader = data.user?.name || (data.user?.screen_name ? `@${data.user.screen_name}` : undefined);
    const title = sanitizeTitle(data.text, uploader ? `${uploader} - X` : `x_${tweetId}`);

    const details = Array.isArray(data.mediaDetails) ? data.mediaDetails : [];
    const videoDetail = details.find(
      (d) => (d.type === "video" || d.type === "animated_gif") && Array.isArray(d.video_info?.variants)
    );
    if (videoDetail?.video_info?.variants) {
      const mp4s = videoDetail.video_info.variants
        .filter((v) => v.content_type === "video/mp4" && isHttpUrl(v.url))
        .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
      const best = mp4s[0];
      if (best?.url) {
        return {
          ok: true,
          sourceUrl,
          provider: "x-syndication",
          platform: "X / Twitter",
          title,
          uploader,
          mediaKind: "video",
          directUrl: best.url,
          thumbnail: videoDetail.media_url_https,
          durationSec:
            typeof videoDetail.video_info.duration_millis === "number"
              ? Math.round(videoDetail.video_info.duration_millis / 1000)
              : undefined,
          mimeType: "video/mp4"
        };
      }
    }

    const photos = dedupeUrls([
      ...(data.photos ?? []).map((p) => p.url),
      ...details.filter((d) => d.type === "photo").map((d) => d.media_url_https)
    ]);
    if (photos.length > 0) {
      return {
        ok: true,
        sourceUrl,
        provider: "x-syndication",
        platform: "X / Twitter",
        title,
        uploader,
        mediaKind: "image",
        directUrl: photos[0]!,
        thumbnail: photos[0],
        photos,
        mimeType: "image/jpeg"
      };
    }
  } catch {
    // all X tiers exhausted
  }
  return null;
}

function isCroppedOrLowResIgUrl(url: string): boolean {
  // Catch Instagram square-crop & low-res markers BOTH in path (`/c0.180...`) AND in `?stp=c0.180.1440.1440a_dst-jpg_e35_s640x640`
  return /(?:\/|[?&_=])(?:s150x150|s320x320|s480x480|s640x640|p150x150|p320x320|p480x480|p640x640|c\d+\.\d+\.\d+\.\d+a?)/i.test(
    url
  );
}

function unescapeEmbeddedJsonUrl(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/\\\\\//g, "/")
      .replace(/\\\//g, "/")
      .replace(/\\\\u0026/gi, "&")
      .replace(/\\u0026/gi, "&")
      .replace(/\\\\u003d/gi, "=")
      .replace(/\\u003d/gi, "=")
      .replace(/\\\\u0025/gi, "%")
      .replace(/\\u0025/gi, "%")
  );
}

function extractEmbeddedInstagramFieldUrls(html: string, fieldName: string): string[] {
  // Matches both raw JSON `"display_url":"https://..."` and escaped JS-string JSON `\"display_url\":\"https:\\/\\/...\"`
  const re = new RegExp(
    `(?:\\\\)?"${fieldName}(?:\\\\)?"\\s*:\\s*(?:\\\\)?"(https?:[^"\\\\]*(?:\\\\.[^"\\\\]*)*)(?:\\\\)?"`,
    "gi"
  );
  const out: string[] = [];
  for (const m of html.matchAll(re)) {
    if (m[1]) {
      const cleaned = unescapeEmbeddedJsonUrl(m[1]).replace(/\\+$/g, "");
      if (isHttpUrl(cleaned)) out.push(cleaned);
    }
  }
  return out;
}

function pickBestSrcsetUrl(srcset: string): string | null {
  let bestUrl: string | null = null;
  let bestWidth = -1;
  for (const part of srcset.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const pieces = trimmed.split(/\s+/);
    const url = pieces[0];
    if (!isHttpUrl(url)) continue;
    const widthMatch = pieces[1]?.match(/^(\d+)w$/i);
    const width = widthMatch?.[1] ? Number.parseInt(widthMatch[1], 10) : 0;
    if (width >= bestWidth) {
      bestWidth = width;
      bestUrl = decodeHtmlEntities(url);
    }
  }
  return bestUrl;
}

function rankInstagramImages(urls: Array<string | undefined | null>): string[] {
  const unique = dedupeUrls(urls).filter((u) => !/\/s150x150\//i.test(u));
  // Always prefer full-aspect uncropped images over cropped square thumbnails
  const uncropped = unique.filter((u) => !isCroppedOrLowResIgUrl(u));
  const cropped = unique.filter((u) => isCroppedOrLowResIgUrl(u));
  return [...uncropped, ...cropped];
}

// ---------------------------------------------------------------------------
// 2. Instagram 3-Tier Cascade: Official Embed -> OpenGraph -> Direct /media/
// ---------------------------------------------------------------------------

async function fetchInstagramEmbedHtml(
  shortcode: string,
  httpFetch: ResolverHttpFetch
): Promise<string | null> {
  // Desktop Chrome UA triggers Instagram's empty 480KB React SPA login shell.
  // Mobile iOS Safari & curl UAs receive the full SSR embed HTML with uncropped original CDN URLs.
  const userAgents = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    "curl/8.5.0"
  ];
  for (const ua of userAgents) {
    try {
      const res = await httpFetch({
        url: `https://www.instagram.com/p/${shortcode}/embed/captioned/`,
        headers: {
          "User-Agent": ua,
          Accept: "text/html,application/xhtml+xml,*/*"
        },
        timeoutMs: 10_000
      });
      if (res.ok && res.body && (/EmbeddedMediaImage/i.test(res.body) || /display_url/i.test(res.body))) {
        return res.body;
      }
    } catch {
      // try next UA
    }
  }
  return null;
}

async function resolveInstagram(
  shortcode: string,
  sourceUrl: string,
  httpFetch: ResolverHttpFetch
): Promise<ResolvedSocialMedia | null> {
  const fallbackTitle = `instagram_${shortcode}`;

  // Tier 1: Official Instagram captioned SSR embed page (no login required, full uncropped display_url / EmbeddedMediaImage)
  try {
    const html = await fetchInstagramEmbedHtml(shortcode, httpFetch);
    if (html) {
      const videoUrl = extractEmbeddedInstagramFieldUrls(html, "video_url")[0];

      // 1a. Full-resolution uncropped display_url values from raw OR escaped embedded JSON (supports carousels too)
      const displayMatches = extractEmbeddedInstagramFieldUrls(html, "display_url");

      // 1b. Highest-width candidate from EmbeddedMediaImage srcset / src
      const imgTagMatch = html.match(/<img[^>]+class=["'][^"']*EmbeddedMediaImage[^"']*["'][^>]*>/i)?.[0] ?? "";
      const srcsetAttr = imgTagMatch.match(/srcset=["']([^"']+)["']/i)?.[1];
      const bestFromSrcset = srcsetAttr ? pickBestSrcsetUrl(srcsetAttr) : null;
      const embedImgMatch = imgTagMatch.match(/src=["']([^"']+)["']/i)?.[1];

      const captionMatch = html.match(/class=["']Caption["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]?.replace(/<[^>]+>/g, " ");
      const title = sanitizeTitle(captionMatch, fallbackTitle);

      if (videoUrl) {
        const thumb = rankInstagramImages([...displayMatches, bestFromSrcset, embedImgMatch])[0];
        return {
          ok: true,
          sourceUrl,
          provider: "instagram-embed",
          platform: "Instagram",
          title,
          mediaKind: "video",
          directUrl: videoUrl,
          thumbnail: thumb,
          mimeType: "video/mp4"
        };
      }

      const photos = rankInstagramImages([...displayMatches, bestFromSrcset, embedImgMatch]);
      // If we got at least one genuinely uncropped image, return immediately!
      if (photos.length > 0 && !isCroppedOrLowResIgUrl(photos[0]!)) {
        return {
          ok: true,
          sourceUrl,
          provider: "instagram-embed",
          platform: "Instagram",
          title,
          mediaKind: "image",
          directUrl: photos[0]!,
          thumbnail: photos[0],
          photos,
          mimeType: "image/jpeg"
        };
      }

      // 1c. If embed only returned a square-cropped thumbnail, try Instagram GraphQL for full original aspect ratio
      try {
        const gqlVars = encodeURIComponent(JSON.stringify({ shortcode }));
        const gqlRes = await httpFetch({
          url: `https://www.instagram.com/graphql/query/?query_hash=b3055c01b4b222b8a47dc12b090e4e64&variables=${gqlVars}`,
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            "X-IG-App-ID": "936619743392459",
            Accept: "application/json"
          },
          timeoutMs: 8_000
        });
        if (gqlRes.ok && gqlRes.body) {
          const gql = JSON.parse(gqlRes.body) as {
            data?: {
              shortcode_media?: {
                is_video?: boolean;
                video_url?: string;
                display_url?: string;
                edge_sidecar_to_children?: {
                  edges?: Array<{ node?: { display_url?: string; is_video?: boolean; video_url?: string } }>;
                };
              };
            };
          };
          const media = gql.data?.shortcode_media;
          if (media) {
            if (media.is_video && isHttpUrl(media.video_url)) {
              return {
                ok: true,
                sourceUrl,
                provider: "instagram-graphql",
                platform: "Instagram",
                title,
                mediaKind: "video",
                directUrl: media.video_url,
                thumbnail: isHttpUrl(media.display_url) ? media.display_url : photos[0],
                mimeType: "video/mp4"
              };
            }
            const sidecar = (media.edge_sidecar_to_children?.edges ?? [])
              .map((e) => e.node?.display_url)
              .filter(isHttpUrl);
            const gqlPhotos = rankInstagramImages(sidecar.length > 0 ? sidecar : [media.display_url]);
            if (gqlPhotos.length > 0) {
              return {
                ok: true,
                sourceUrl,
                provider: "instagram-graphql",
                platform: "Instagram",
                title,
                mediaKind: "image",
                directUrl: gqlPhotos[0]!,
                thumbnail: gqlPhotos[0],
                photos: gqlPhotos,
                mimeType: "image/jpeg"
              };
            }
          }
        }
      } catch {
        // fall back to embed photos below
      }

      if (photos.length > 0) {
        return {
          ok: true,
          sourceUrl,
          provider: "instagram-embed",
          platform: "Instagram",
          title,
          mediaKind: "image",
          directUrl: photos[0]!,
          thumbnail: photos[0],
          photos,
          mimeType: "image/jpeg"
        };
      }
    }
  } catch {
    // fall through to Tier 2
  }

  // Tier 2: OpenGraph / crawler HTML metadata
  try {
    const res = await httpFetch({
      url: `https://www.instagram.com/p/${shortcode}/`,
      headers: {
        "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        Accept: "text/html,application/xhtml+xml"
      },
      timeoutMs: 10_000
    });
    if (res.ok && res.body) {
      const ogVideo = extractMetaTag(res.body, "og:video") || extractMetaTag(res.body, "og:video:secure_url");
      const ogImg = extractMetaTag(res.body, "og:image") || extractMetaTag(res.body, "twitter:image");
      const ogTitle = extractMetaTag(res.body, "og:title");
      const title = sanitizeTitle(ogTitle ?? undefined, fallbackTitle);

      if (isHttpUrl(ogVideo)) {
        return {
          ok: true,
          sourceUrl,
          provider: "instagram-og",
          platform: "Instagram",
          title,
          mediaKind: "video",
          directUrl: ogVideo,
          thumbnail: isHttpUrl(ogImg) ? ogImg : undefined,
          mimeType: "video/mp4"
        };
      }
      const rankedOg = rankInstagramImages([ogImg]);
      if (rankedOg[0]) {
        return {
          ok: true,
          sourceUrl,
          provider: "instagram-og",
          platform: "Instagram",
          title,
          mediaKind: "image",
          directUrl: rankedOg[0],
          thumbnail: rankedOg[0],
          photos: rankedOg,
          mimeType: "image/jpeg"
        };
      }
    }
  } catch {
    // fall through to Tier 3
  }

  // Tier 3: Direct /media/?size=l redirect (returns raw image directly)
  return {
    ok: true,
    sourceUrl,
    provider: "instagram-direct-media",
    platform: "Instagram",
    title: fallbackTitle,
    mediaKind: "image",
    directUrl: `https://www.instagram.com/p/${shortcode}/media/?size=l`,
    thumbnail: `https://www.instagram.com/p/${shortcode}/media/?size=l`,
    photos: [`https://www.instagram.com/p/${shortcode}/media/?size=l`],
    mimeType: "image/jpeg"
  };
}

// ---------------------------------------------------------------------------
// 3. Reddit Official JSON API (Gallery Photos + Video)
// ---------------------------------------------------------------------------

async function resolveReddit(
  parsed: URL,
  sourceUrl: string,
  httpFetch: ResolverHttpFetch
): Promise<ResolvedSocialMedia | null> {
  try {
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    const res = await httpFetch({
      url: `https://www.reddit.com${cleanPath}.json?raw_json=1`,
      headers: {
        Accept: "application/json",
        "User-Agent": "MalikEcosystem/2.0 (Personal Media Saver)"
      },
      timeoutMs: 10_000
    });
    if (!res.ok || !res.body) return null;
    const json = JSON.parse(res.body) as Array<{
      data?: {
        children?: Array<{
          data?: {
            title?: string;
            author?: string;
            url_overridden_by_dest?: string;
            is_video?: boolean;
            secure_media?: { reddit_video?: { fallback_url?: string; duration?: number } };
            gallery_data?: { items?: Array<{ media_id?: string }> };
            media_metadata?: Record<string, { s?: { u?: string; gif?: string } }>;
          };
        }>;
      };
    }>;

    const post = json?.[0]?.data?.children?.[0]?.data;
    if (!post) return null;

    const title = sanitizeTitle(post.title, "reddit_post");
    const uploader = post.author ? `u/${post.author}` : undefined;

    const videoUrl = post.secure_media?.reddit_video?.fallback_url;
    if (post.is_video && isHttpUrl(videoUrl)) {
      return {
        ok: true,
        sourceUrl,
        provider: "reddit-json",
        platform: "Reddit",
        title,
        uploader,
        mediaKind: "video",
        directUrl: videoUrl,
        durationSec: post.secure_media?.reddit_video?.duration,
        mimeType: "video/mp4"
      };
    }

    if (post.gallery_data?.items && post.media_metadata) {
      const photos = dedupeUrls(
        post.gallery_data.items.map((item) => {
          const meta = item.media_id ? post.media_metadata?.[item.media_id] : undefined;
          return meta?.s?.u || meta?.s?.gif;
        })
      );
      if (photos.length > 0) {
        return {
          ok: true,
          sourceUrl,
          provider: "reddit-json",
          platform: "Reddit",
          title,
          uploader,
          mediaKind: "image",
          directUrl: photos[0]!,
          thumbnail: photos[0],
          photos,
          mimeType: "image/jpeg"
        };
      }
    }

    const directImg = post.url_overridden_by_dest;
    if (isHttpUrl(directImg) && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(directImg)) {
      return {
        ok: true,
        sourceUrl,
        provider: "reddit-json",
        platform: "Reddit",
        title,
        uploader,
        mediaKind: "image",
        directUrl: directImg,
        thumbnail: directImg,
        photos: [directImg],
        mimeType: "image/jpeg"
      };
    }
  } catch {
    // fall through
  }
  return null;
}

// ---------------------------------------------------------------------------
// Unified Entrypoint
// ---------------------------------------------------------------------------

export async function resolveSocialMedia(
  rawUrl: string,
  httpFetch: ResolverHttpFetch
): Promise<ResolvedSocialMedia | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();

  // 1. X / Twitter (3-tier cascade)
  if (host === "x.com" || host === "twitter.com" || host === "mobile.twitter.com" || host === "mobile.x.com") {
    const m = parsed.pathname.match(/\/status\/(\d+)/i);
    if (m?.[1]) {
      const tweetId = m[1];
      return (
        (await resolveTwitterViaFx(tweetId, parsed.toString(), httpFetch)) ??
        (await resolveTwitterViaVx(tweetId, parsed.toString(), httpFetch)) ??
        (await resolveTwitterViaOfficialSyndication(tweetId, parsed.toString(), httpFetch))
      );
    }
  }

  // 2. Instagram (3-tier cascade, including /share/p/... and /share/reel/... shortlinks)
  if (host === "instagram.com" || host === "m.instagram.com") {
    let targetParsed = parsed;
    if (/^\/share\/(?:p|reel|reels|tv)?\/?/i.test(parsed.pathname)) {
      try {
        const redir = await httpFetch({
          url: parsed.toString(),
          headers: {
            "User-Agent": "curl/8.5.0",
            Accept: "text/html,*/*"
          },
          timeoutMs: 8_000
        });
        if (redir.finalUrl && /^https?:\/\//i.test(redir.finalUrl)) {
          targetParsed = new URL(redir.finalUrl);
        }
      } catch {
        // continue with original URL
      }
    }
    const m = targetParsed.pathname
      .replace(/\/+$/, "")
      .match(/^\/(?:(?:[^/]+\/)?(?:p|reel|reels|tv))\/([A-Za-z0-9_-]+)$/i);
    if (m?.[1]) {
      return resolveInstagram(m[1], targetParsed.toString(), httpFetch);
    }
  }

  // 3. Reddit (Official JSON)
  if (host === "reddit.com" || host === "old.reddit.com" || host.endsWith(".reddit.com")) {
    if (/\/comments\//i.test(parsed.pathname)) {
      return resolveReddit(parsed, parsed.toString(), httpFetch);
    }
  }

  return null;
}

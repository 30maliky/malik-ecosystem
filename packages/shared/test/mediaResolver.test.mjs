import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveSocialMedia } from "../dist/index.js";

describe("@malik/shared multi-tier mediaResolver", () => {
  it("falls back across X tiers: FxTwitter -> VxTwitter -> Official X Syndication", async () => {
    const calls = [];

    // Tier 1 fails, Tier 2 (vxtwitter) succeeds
    const resVx = await resolveSocialMedia("https://x.com/user/status/1234567890", async ({ url }) => {
      calls.push(url);
      if (url.includes("fxtwitter")) {
        return { ok: false, status: 503, body: "" };
      }
      if (url.includes("vxtwitter")) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify({
            text: "Harika bir fotoğraf https://t.co/xyz",
            user_name: "Malik",
            media_extended: [
              { type: "image", url: "https://pbs.twimg.com/media/photo1.jpg" },
              { type: "image", url: "https://pbs.twimg.com/media/photo2.jpg" }
            ]
          })
        };
      }
      return { ok: false, status: 404, body: "" };
    });

    assert.equal(resVx?.provider, "vxtwitter");
    assert.equal(resVx?.mediaKind, "image");
    assert.deepEqual(resVx?.photos, [
      "https://pbs.twimg.com/media/photo1?format=jpg&name=orig",
      "https://pbs.twimg.com/media/photo2?format=jpg&name=orig"
    ]);
    assert.equal(calls.length, 2);

    // Tier 1 & Tier 2 fail -> Tier 3 (Official X Syndication) picks highest bitrate MP4
    const resSyndication = await resolveSocialMedia(
      "https://x.com/user/status/9876543210",
      async ({ url }) => {
        if (url.includes("syndication.twimg.com")) {
          return {
            ok: true,
            status: 200,
            body: JSON.stringify({
              text: "Video testi",
              user: { screen_name: "tester" },
              mediaDetails: [
                {
                  type: "video",
                  media_url_https: "https://pbs.twimg.com/thumb.jpg",
                  video_info: {
                    duration_millis: 15000,
                    variants: [
                      { content_type: "video/mp4", bitrate: 256000, url: "https://video.twimg.com/low.mp4" },
                      { content_type: "video/mp4", bitrate: 2176000, url: "https://video.twimg.com/hd.mp4" }
                    ]
                  }
                }
              ]
            })
          };
        }
        return { ok: false, status: 500, body: "" };
      }
    );

    assert.equal(resSyndication?.provider, "x-syndication");
    assert.equal(resSyndication?.mediaKind, "video");
    assert.equal(resSyndication?.directUrl, "https://video.twimg.com/hd.mp4");
    assert.equal(resSyndication?.durationSec, 15);
  });

  it("falls back across Instagram tiers: Official Embed -> OpenGraph -> Direct /media/", async () => {
    const resEmbed = await resolveSocialMedia("https://www.instagram.com/p/AbC123_xy/", async ({ url }) => {
      if (url.includes("/embed/captioned/")) {
        return {
          ok: true,
          status: 200,
          body: '<img class="EmbeddedMediaImage" src="https://scontent.cdninstagram.com/hd.jpg?a=1&amp;b=2" />'
        };
      }
      return { ok: false, status: 403, body: "" };
    });

    assert.equal(resEmbed?.provider, "instagram-embed");
    assert.equal(resEmbed?.directUrl, "https://scontent.cdninstagram.com/hd.jpg?a=1&b=2");

    // If both Embed and OG fail, falls back to direct /media/?size=l
    const resDirect = await resolveSocialMedia("https://www.instagram.com/p/Fallback99/", async () => ({
      ok: false,
      status: 429,
      body: ""
    }));
    assert.equal(resDirect?.provider, "instagram-direct-media");
    assert.equal(resDirect?.directUrl, "https://www.instagram.com/p/Fallback99/media/?size=l");
  });

  it("resolves Reddit multi-photo gallery posts from official JSON endpoint", async () => {
    const resReddit = await resolveSocialMedia(
      "https://www.reddit.com/r/pics/comments/abc123/cool_shot/",
      async ({ url }) => {
        assert.ok(url.endsWith(".json?raw_json=1"));
        return {
          ok: true,
          status: 200,
          body: JSON.stringify([
            {
              data: {
                children: [
                  {
                    data: {
                      title: "Cool Gallery",
                      author: "malik",
                      gallery_data: { items: [{ media_id: "m1" }, { media_id: "m2" }] },
                      media_metadata: {
                        m1: { s: { u: "https://i.redd.it/1.jpg" } },
                        m2: { s: { u: "https://i.redd.it/2.jpg" } }
                      }
                    }
                  }
                ]
              }
            }
          ])
        };
      }
    );

    assert.equal(resReddit?.provider, "reddit-json");
    assert.equal(resReddit?.platform, "Reddit");
    assert.deepEqual(resReddit?.photos, ["https://i.redd.it/1.jpg", "https://i.redd.it/2.jpg"]);
  });
});

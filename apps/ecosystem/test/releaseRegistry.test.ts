import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_REGISTRY_URLS,
  fetchReleaseRegistry,
  normalizeHistoryDate,
  parseReleaseRegistry
} from "../src/lib/releaseRegistry";

describe("ReleaseRegistry parser and fetcher", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normalizes ISO timestamps and preserves preformatted dates", () => {
    expect(normalizeHistoryDate("2026-12-26T14:20:39.123Z")).toBe("2026-12-26 14:20");
    expect(normalizeHistoryDate("2026-12-26")).toBe("2026-12-26");
    expect(normalizeHistoryDate("  ")).toBe("");
    expect(normalizeHistoryDate(null)).toBe("");
  });

  it("parses CI ota-data schema (channel + releasedAt) as well as kind + date", () => {
    const parsed = parseReleaseRegistry({
      schemaVersion: 1,
      latestVersion: "1.0.4",
      ota: {
        version: "1.0.4",
        url: "https://raw.githubusercontent.com/30maliky/malik-ecosystem/ota-data/ota/malik-ota-1.0.4.zip",
        sha256: "abc123",
        releasedAt: "2026-12-26T11:30:00.000Z",
        notes: "OTA düzeltmesi"
      },
      desktop: {
        version: "1.0.3",
        url: "https://github.com/30maliky/malik-ecosystem/releases/download/v1.0.3/Malik-Ecosystem-Windows.exe",
        sha256: "def456"
      },
      android: {
        version: "1.0.3",
        nativeShellVersion: 4,
        url: "https://github.com/30maliky/malik-ecosystem/releases/download/v1.0.3/Malik-Ecosystem-Android.apk",
        sha256: "ghi789"
      },
      history: [
        {
          version: "1.0.4",
          channel: "ota",
          releasedAt: "2026-12-26T11:30:00.000Z",
          notes: "OTA düzeltmesi"
        },
        {
          version: "1.0.3",
          channel: "release",
          releasedAt: "2026-12-25T09:15:42.000Z",
          notes: "Birleşik Windows & Android sürümü"
        },
        {
          version: "1.0.2",
          kind: "release",
          date: "2026-12-20",
          notes: "Eski şema kaydı"
        }
      ]
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.latestVersion).toBe("1.0.4");
    expect(parsed?.history).toEqual([
      {
        version: "1.0.4",
        kind: "ota",
        date: "2026-12-26 11:30",
        notes: "OTA düzeltmesi"
      },
      {
        version: "1.0.3",
        kind: "release",
        date: "2026-12-25 09:15",
        notes: "Birleşik Windows & Android sürümü"
      },
      {
        version: "1.0.2",
        kind: "release",
        date: "2026-12-20",
        notes: "Eski şema kaydı"
      }
    ]);
  });

  it("rejects malformed registry payloads safely", () => {
    expect(parseReleaseRegistry(null)).toBeNull();
    expect(parseReleaseRegistry({ latestVersion: "1.0.0" })).toBeNull();
    expect(parseReleaseRegistry({ latestVersion: "1.0.0", ota: { version: "1.0.0" } })).toBeNull();
  });

  it("falls back to secondary mirror when primary registry URL fails", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("raw github unreachable"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          latestVersion: "1.0.5",
          ota: {
            version: "1.0.5",
            url: "https://raw.githubusercontent.com/30maliky/malik-ecosystem/ota-data/ota/malik-ota-1.0.5.zip"
          },
          history: []
        })
      });
    vi.stubGlobal("fetch", fetchMock);

    const reg = await fetchReleaseRegistry(3_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(DEFAULT_REGISTRY_URLS[0]);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(DEFAULT_REGISTRY_URLS[1]);
    expect(reg?.latestVersion).toBe("1.0.5");
  });
});

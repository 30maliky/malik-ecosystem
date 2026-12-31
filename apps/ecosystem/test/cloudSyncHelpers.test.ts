import { describe, expect, it } from "vitest";
import { parseFirebaseConfigInput, sanitizeForFirestore } from "../src/core/cloudSync/config";
import { isLocalOnlyCacheKey } from "../src/core/cloudSync/types";

describe("cloudSync helper modules", () => {
  it("sanitizeForFirestore strips undefined object keys and normalizes undefined array items to null", () => {
    const input = {
      a: 1,
      b: undefined,
      nested: { ok: "yes", drop: undefined },
      list: [1, undefined, { k: "v", x: undefined }]
    };
    expect(sanitizeForFirestore(input)).toEqual({
      a: 1,
      nested: { ok: "yes" },
      list: [1, null, { k: "v" }]
    });
  });

  it("isLocalOnlyCacheKey identifies local cache prefixes and versioned caches", () => {
    expect(isLocalOnlyCacheKey("catalogue_cache_v2")).toBe(true);
    expect(isLocalOnlyCacheKey("curriculum_cache")).toBe(true);
    expect(isLocalOnlyCacheKey("gym_cache_v1")).toBe(true);
    expect(isLocalOnlyCacheKey("progress")).toBe(false);
    expect(isLocalOnlyCacheKey("routines")).toBe(false);
  });

  it("parseFirebaseConfigInput parses JS object literal snippets with comments and single quotes", () => {
    const raw = `
      // Firebase config
      const firebaseConfig = {
        apiKey: 'AIzaTestKey123',
        authDomain: 'malik.firebaseapp.com',
        projectId: 'malik-proj',
        appId: '1:123:web:abc',
      };
    `;
    expect(parseFirebaseConfigInput(raw)).toEqual({
      apiKey: "AIzaTestKey123",
      authDomain: "malik.firebaseapp.com",
      projectId: "malik-proj",
      storageBucket: undefined,
      messagingSenderId: undefined,
      appId: "1:123:web:abc"
    });
    expect(parseFirebaseConfigInput("not a config")).toBeNull();
  });
});

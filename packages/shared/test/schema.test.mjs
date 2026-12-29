import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  asSafeNumber,
  defineVersionedSchema,
  sanitizeSm2State
} from "../dist/index.js";

describe("@malik/shared schema engine", () => {
  it("migrates legacy payloads, stamps schemaVersion, and falls back on corrupted input", () => {
    const seenVersions = [];
    const schema = defineVersionedSchema({
      currentVersion: 2,
      legacyVersionKey: "version",
      fallback: () => ({ count: 0, label: "default" }),
      parse: (raw, sourceVersion) => {
        seenVersions.push(sourceVersion);
        return {
          count: asSafeNumber(raw.count, 0, { min: 0, integer: true }),
          label: typeof raw.label === "string" ? raw.label : "migrated"
        };
      }
    });

    assert.deepEqual(schema.decode(null), { count: 0, label: "default", schemaVersion: 2 });
    assert.deepEqual(schema.decode("corrupt"), { count: 0, label: "default", schemaVersion: 2 });

    const migrated = schema.decode({ version: 1, count: -5, label: 123 });
    assert.deepEqual(migrated, { count: 0, label: "migrated", schemaVersion: 2 });
    assert.deepEqual(seenVersions, [1]);

    const current = schema.decode({ schemaVersion: 2, count: 7.9, label: "ok" });
    assert.deepEqual(current, { count: 7, label: "ok", schemaVersion: 2 });
  });

  it("sanitizes corrupted SM-2 states (NaN, negative intervals, out-of-range ease)", () => {
    const now = 1_700_000_000_000;
    const clean = sanitizeSm2State(
      {
        reps: -3,
        intervalDays: Number.NaN,
        ease: 99,
        lapses: Number.POSITIVE_INFINITY,
        dueAt: -100,
        lastReviewedAt: "bad"
      },
      now
    );

    assert.equal(clean.reps, 0);
    assert.equal(clean.intervalDays, 0);
    assert.equal(clean.ease, 3.0);
    assert.equal(clean.lapses, 0);
    assert.equal(clean.dueAt, now);
    assert.equal(clean.lastReviewedAt, null);
  });
});

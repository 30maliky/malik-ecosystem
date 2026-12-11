import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeNextSm2,
  createInitialSm2State,
  formatSm2Interval,
  isSm2Due
} from "../dist/index.js";

describe("@malik/shared SM-2 engine", () => {
  const NOW = 1_700_000_000_000;

  it("creates a valid initial SM-2 state", () => {
    const init = createInitialSm2State(NOW);
    assert.equal(init.reps, 0);
    assert.equal(init.intervalDays, 0);
    assert.equal(init.ease, 2.5);
    assert.equal(init.lapses, 0);
    assert.equal(init.dueAt, NOW);
    assert.equal(init.lastReviewedAt, null);
    assert.equal(isSm2Due(init, NOW), true);
  });

  it("resets reps and increments lapses on quality 1 (Again)", () => {
    const first = computeNextSm2(undefined, 3, NOW);
    const failed = computeNextSm2(first, 1, NOW + 1000);
    assert.equal(failed.reps, 0);
    assert.equal(failed.intervalDays, 0);
    assert.equal(failed.lapses, 1);
    assert.equal(failed.ease, 2.3);
    assert.equal(failed.dueAt, NOW + 1000 + 10 * 60 * 1000);
    assert.equal(isSm2Due(failed, NOW + 2000), false);
    assert.equal(isSm2Due(failed, failed.dueAt), true);
  });

  it("never drops ease below the 1.3 floor or raises it above 3.0", () => {
    let cur = createInitialSm2State(NOW);
    for (let i = 0; i < 15; i++) {
      cur = computeNextSm2(cur, 1, NOW + i * 1000);
    }
    assert.equal(cur.ease, 1.3);

    for (let i = 0; i < 20; i++) {
      cur = computeNextSm2(cur, 4, NOW + i * 1000);
    }
    assert.equal(cur.ease, 3.0);
  });

  it("progresses intervals monotonically across repetitions for Hard / Good / Easy", () => {
    const hard1 = computeNextSm2(undefined, 2, NOW);
    const good1 = computeNextSm2(undefined, 3, NOW);
    const easy1 = computeNextSm2(undefined, 4, NOW);
    assert.equal(hard1.intervalDays, 0.5);
    assert.equal(good1.intervalDays, 1);
    assert.equal(easy1.intervalDays, 3);

    const good2 = computeNextSm2(good1, 3, NOW);
    const good3 = computeNextSm2(good2, 3, NOW);
    assert.equal(good2.reps, 2);
    assert.equal(good2.intervalDays, 4);
    assert.equal(good3.reps, 3);
    assert.equal(good3.intervalDays, 10);
  });

  it("formats SM-2 intervals in Turkish cleanly", () => {
    assert.equal(formatSm2Interval(0), "10 dk");
    assert.equal(formatSm2Interval(0.5), "12 saat");
    assert.equal(formatSm2Interval(4), "4 gün");
    assert.equal(formatSm2Interval(45), "1.5 ay");
    assert.equal(formatSm2Interval(60), "2 ay");
  });
});

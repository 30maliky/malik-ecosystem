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
    assert.equal(formatSm2Interval(-5), "10 dk");
    assert.equal(formatSm2Interval(0), "10 dk");
    assert.equal(formatSm2Interval(0.25), "6 saat");
    assert.equal(formatSm2Interval(0.5), "12 saat");
    assert.equal(formatSm2Interval(1), "1 gün");
    assert.equal(formatSm2Interval(4), "4 gün");
    assert.equal(formatSm2Interval(29), "29 gün");
    assert.equal(formatSm2Interval(30), "1 ay");
    assert.equal(formatSm2Interval(45), "1.5 ay");
    assert.equal(formatSm2Interval(60), "2 ay");
  });

  it("handles reps === 1 transitions for Hard, Good, and Easy", () => {
    const base = { reps: 1, intervalDays: 1, ease: 2.5, lapses: 0, dueAt: NOW, lastReviewedAt: NOW - 1000 };

    const hard = computeNextSm2(base, 2, NOW);
    assert.equal(hard.reps, 2);
    assert.equal(hard.intervalDays, 2);
    assert.equal(hard.ease, 2.35);
    assert.equal(hard.dueAt, NOW + 2 * 24 * 60 * 60 * 1000);
    assert.equal(hard.lastReviewedAt, NOW);

    const good = computeNextSm2(base, 3, NOW);
    assert.equal(good.reps, 2);
    assert.equal(good.intervalDays, 4);
    assert.equal(good.ease, 2.5);

    const easy = computeNextSm2(base, 4, NOW);
    assert.equal(easy.reps, 2);
    assert.equal(easy.intervalDays, 6);
    assert.equal(easy.ease, 2.65);
  });

  it("handles reps >= 2 multipliers and enforces minimum 1-day interval floor", () => {
    const mature = { reps: 2, intervalDays: 10, ease: 2.5, lapses: 1 };

    const hard = computeNextSm2(mature, 2, NOW);
    assert.equal(hard.reps, 3);
    assert.equal(hard.intervalDays, 12);
    assert.equal(hard.ease, 2.35);
    assert.equal(hard.lapses, 1);

    const easy = computeNextSm2(mature, 4, NOW);
    assert.equal(easy.reps, 3);
    assert.equal(easy.intervalDays, 33);
    assert.equal(easy.ease, 2.65);

    const tiny = computeNextSm2({ reps: 2, intervalDays: 0.2, ease: 1.3 }, 2, NOW);
    assert.equal(tiny.intervalDays, 1);
    assert.equal(tiny.ease, 1.3);
  });

  it("treats undefined records as due and respects exact dueAt boundary", () => {
    assert.equal(isSm2Due(undefined, NOW), true);
    assert.equal(isSm2Due({ dueAt: NOW - 1 }, NOW), true);
    assert.equal(isSm2Due({ dueAt: NOW }, NOW), true);
    assert.equal(isSm2Due({ dueAt: NOW + 1 }, NOW), false);
  });

  it("accumulates lapses across repeated failures", () => {
    const fail1 = computeNextSm2({ reps: 3, intervalDays: 15, ease: 2.5, lapses: 2 }, 1, NOW);
    const fail2 = computeNextSm2(fail1, 1, NOW + 60_000);
    assert.equal(fail1.lapses, 3);
    assert.equal(fail2.lapses, 4);
    assert.equal(fail2.reps, 0);
    assert.equal(fail2.lastReviewedAt, NOW + 60_000);
  });
});

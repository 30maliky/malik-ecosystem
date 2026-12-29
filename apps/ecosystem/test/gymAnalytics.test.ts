import { describe, expect, it } from "vitest";
import { buildYearHeatmap, computePlateBreakdown } from "../src/apps/gym/gymAnalytics";
import { computeSessionStats } from "../src/apps/gym/workoutStats";
import type { GymActiveSession, GymWorkoutLog } from "../src/apps/gym/types";

describe("gym analytics & workoutStats correctness", () => {
  it("excludes warmup sets from session volume and completed working sets", () => {
    const session: GymActiveSession = {
      id: "s1",
      name: "Push",
      startedAt: new Date().toISOString(),
      exercises: [
        {
          id: "e1",
          exerciseId: "bench",
          restSec: 90,
          sets: [
            { id: "w1", kind: "warmup", weight: 40, reps: 10, done: true },
            { id: "n1", kind: "normal", weight: 80, reps: 8, done: true },
            { id: "n2", kind: "normal", weight: 80, reps: 8, done: false }
          ]
        }
      ]
    };

    const stats = computeSessionStats(session, new Map());
    expect(stats.totalSets).toBe(2);
    expect(stats.completedSets).toBe(1);
    expect(stats.totalVolume).toBe(640);
  });

  it("computes symmetric barbell plate breakdown for kg and lb", () => {
    const kg = computePlateBreakdown(100, 20, "kg");
    expect(kg.perSide).toEqual([20, 20]);
    expect(kg.achievableWeight).toBe(100);
    expect(kg.remainder).toBe(0);

    const kgOdd = computePlateBreakdown(67.5, 20, "kg");
    expect(kgOdd.perSide).toEqual([20, 2.5, 1.25]);
    expect(kgOdd.achievableWeight).toBe(67.5);

    const lb = computePlateBreakdown(225, 45, "lb");
    expect(lb.perSide).toEqual([45, 45]);
    expect(lb.achievableWeight).toBe(225);
  });

  it("limits buildYearHeatmap totals strictly to the 52-week window", () => {
    const now = Date.now();
    const twoYearsAgo = new Date(now - 730 * 86_400_000).toISOString();
    const yesterday = new Date(now - 86_400_000).toISOString();
    const workouts: GymWorkoutLog[] = [
      {
        id: "old",
        name: "Old",
        startedAt: twoYearsAgo,
        finishedAt: twoYearsAgo,
        durationSec: 3600,
        totalVolume: 5000,
        totalSets: 10,
        prCount: 0,
        exercises: []
      },
      {
        id: "recent",
        name: "Recent",
        startedAt: yesterday,
        finishedAt: yesterday,
        durationSec: 1800,
        totalVolume: 2000,
        totalSets: 6,
        prCount: 0,
        exercises: []
      }
    ];

    const heatmap = buildYearHeatmap(workouts, "volume", 52);
    expect(heatmap.totalWorkouts).toBe(1);
    expect(heatmap.totalVolume).toBe(2000);
    expect(heatmap.totalDurationMin).toBe(30);
  });
});

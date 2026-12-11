import type { FizikIndex, FizikTopic } from "./types";

export const SEED_ANIMATIONS: Record<string, string> = {};

export const SEED_INDEX: FizikIndex = {
  course: "PHYS 121 — Klasik Mekanik",
  units: []
};

export const SEED_TOPICS: Record<string, FizikTopic> = {};

export const SEED_BUNDLE = {
  index: SEED_INDEX,
  topics: SEED_TOPICS,
  animations: SEED_ANIMATIONS
};

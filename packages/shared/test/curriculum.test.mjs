import assert from "node:assert/strict";
import test from "node:test";
import { validateCurriculumIntegrity } from "../dist/index.js";

test("Farsça curriculum schema validator accepts valid cloud payload", () => {
  const sample = {
    meta: { title: "Farsça", subtitle: "Bulut", version: "1.0.0", lastUpdated: "2026-04-01", totalAlphabetCount: 32 },
    lessons: [{ id: "ders-1", number: 1, title: "Giriş", letterIds: ["elif"], wordIds: ["salam"] }],
    letters: [{ id: "elif", lessonId: "ders-1", char: "ا", name: "Elif" }],
    words: [{ id: "salam", lessonId: "ders-1", fa: "سلام", translit: "salâm", tr: "merhaba", letters: ["س", "ل", "ا", "م"] }],
    dialogues: [
      {
        id: "dlg-1",
        lessonId: "ders-1",
        lines: [{ speaker: "A", fa: "سلام", translit: "salâm", tr: "merhaba", wordRefs: [{ surface: "سلام", wordId: "salam" }] }]
      }
    ]
  };

  const res = validateCurriculumIntegrity(sample);
  assert.equal(res.ok, true);
  assert.deepEqual(res.errors, []);
});

test("Farsça curriculum schema validator rejects broken word references", () => {
  const broken = {
    lessons: [{ id: "ders-1", number: 1, title: "Giriş", letterIds: [], wordIds: ["missing-word"] }],
    letters: [],
    words: [],
    dialogues: []
  };

  const res = validateCurriculumIntegrity(broken);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes("missing wordId")));
});

import assert from "node:assert/strict";
import test from "node:test";

/**
 * Validates referential integrity of any Farsça curriculum payload
 * (loaded dynamically from Cloud / IndexedDB / CDN; no static local JSON in repo).
 */
function assertCurriculumIntegrity(cur) {
  const wordIds = new Set(cur.words.map((w) => w.id));
  const letterIds = new Set(cur.letters.map((l) => l.id));
  const lessonIds = new Set(cur.lessons.map((l) => l.id));

  assert.equal(wordIds.size, cur.words.length, "Duplicate word IDs found");
  assert.equal(letterIds.size, cur.letters.length, "Duplicate letter IDs found");

  for (const lesson of cur.lessons) {
    for (const wid of lesson.wordIds || []) {
      assert.ok(wordIds.has(wid), `Lesson ${lesson.id} references missing wordId: ${wid}`);
    }
    for (const lid of lesson.letterIds || []) {
      assert.ok(letterIds.has(lid), `Lesson ${lesson.id} references missing letterId: ${lid}`);
    }
  }

  for (const word of cur.words) {
    assert.ok(lessonIds.has(word.lessonId), `Word ${word.id} references invalid lessonId: ${word.lessonId}`);
    assert.ok(Array.isArray(word.letters) && word.letters.length > 0, `Word ${word.id} missing letters array`);
  }

  for (const dlg of cur.dialogues || []) {
    for (const line of dlg.lines || []) {
      for (const ref of line.wordRefs || []) {
        assert.ok(wordIds.has(ref.wordId), `Dialogue ${dlg.id} references missing wordId: ${ref.wordId}`);
      }
    }
  }
}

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

  assert.doesNotThrow(() => assertCurriculumIntegrity(sample));
});

test("Farsça curriculum schema validator rejects broken word references", () => {
  const broken = {
    lessons: [{ id: "ders-1", number: 1, letterIds: [], wordIds: ["missing-word"] }],
    letters: [],
    words: [],
    dialogues: []
  };

  assert.throws(() => assertCurriculumIntegrity(broken), /missing wordId/);
});

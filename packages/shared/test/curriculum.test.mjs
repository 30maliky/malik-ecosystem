import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const farscaDataDir = path.join(repoRoot, "apps", "ecosystem", "src", "apps", "farsca", "data");

test("Farsça curriculum.json has valid referential integrity", () => {
  const cur = JSON.parse(fs.readFileSync(path.join(farscaDataDir, "curriculum.json"), "utf8"));
  const wordIds = new Set(cur.words.map((w) => w.id));
  const letterIds = new Set(cur.letters.map((l) => l.id));
  const lessonIds = new Set(cur.lessons.map((l) => l.id));

  assert.equal(wordIds.size, cur.words.length, "Duplicate word IDs found");
  assert.equal(letterIds.size, cur.letters.length, "Duplicate letter IDs found");
  assert.equal(cur.letters.length, 32, "Persian alphabet must have 32 letters");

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

  for (const dlg of cur.dialogues) {
    for (const line of dlg.lines) {
      for (const ref of line.wordRefs || []) {
        assert.ok(wordIds.has(ref.wordId), `Dialogue ${dlg.id} references missing wordId: ${ref.wordId}`);
      }
    }
  }
});

test("Farsça seedProgress.json contains no orphan card IDs", () => {
  const cur = JSON.parse(fs.readFileSync(path.join(farscaDataDir, "curriculum.json"), "utf8"));
  const seed = JSON.parse(fs.readFileSync(path.join(farscaDataDir, "seedProgress.json"), "utf8"));
  const wordIds = new Set(cur.words.map((w) => w.id));
  const letterIds = new Set(cur.letters.map((l) => l.id));

  for (const cardId of Object.keys(seed.cards || {})) {
    if (cardId.startsWith("word:")) {
      assert.ok(wordIds.has(cardId.slice(5)), `Orphan seed word card: ${cardId}`);
    } else if (cardId.startsWith("letter:")) {
      assert.ok(letterIds.has(cardId.slice(7)), `Orphan seed letter card: ${cardId}`);
    }
  }
});

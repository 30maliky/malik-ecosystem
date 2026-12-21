import { describe, expect, it } from "vitest";
import rawCurriculum from "../src/apps/farsca/data/curriculum.json";
import type { CurriculumData } from "../src/apps/farsca/types";

const curriculum = rawCurriculum as CurriculumData;

function assertNonEmptyString(value: unknown, label: string) {
  expect(typeof value, `${label} must be a string`).toBe("string");
  expect((value as string).trim().length, `${label} must not be empty`).toBeGreaterThan(0);
}

describe("Farsça curriculum.json schema and integrity", () => {
  it("has valid meta fields and full 32-letter Persian alphabet", () => {
    assertNonEmptyString(curriculum.meta.title, "meta.title");
    assertNonEmptyString(curriculum.meta.subtitle, "meta.subtitle");
    assertNonEmptyString(curriculum.meta.version, "meta.version");
    assertNonEmptyString(curriculum.meta.lastUpdated, "meta.lastUpdated");
    expect(curriculum.meta.totalAlphabetCount).toBe(32);
    expect(curriculum.letters).toHaveLength(32);
  });

  it("has unique lesson IDs, sequential lesson numbers, and valid content", () => {
    expect(curriculum.lessons.length).toBeGreaterThanOrEqual(10);

    const lessonIds = new Set<string>();
    const lessonNumbers = new Set<number>();
    const letterIds = new Set(curriculum.letters.map((l) => l.id));
    const wordIds = new Set(curriculum.words.map((w) => w.id));

    for (const lesson of curriculum.lessons) {
      assertNonEmptyString(lesson.id, "lesson.id");
      expect(lessonIds.has(lesson.id), `Duplicate lesson id: ${lesson.id}`).toBe(false);
      lessonIds.add(lesson.id);

      expect(lesson.number).toBeGreaterThan(0);
      expect(lessonNumbers.has(lesson.number), `Duplicate lesson number: ${lesson.number}`).toBe(false);
      lessonNumbers.add(lesson.number);

      assertNonEmptyString(lesson.title, `lesson[${lesson.id}].title`);
      assertNonEmptyString(lesson.summary, `lesson[${lesson.id}].summary`);
      assertNonEmptyString(lesson.date, `lesson[${lesson.id}].date`);

      expect(Array.isArray(lesson.grammarNotes)).toBe(true);
      for (const note of lesson.grammarNotes) {
        assertNonEmptyString(note.title, `lesson[${lesson.id}].grammarNote.title`);
        assertNonEmptyString(note.body, `lesson[${lesson.id}].grammarNote.body`);
      }

      for (const lid of lesson.letterIds) {
        expect(letterIds.has(lid), `Lesson ${lesson.id} references unknown letterId: ${lid}`).toBe(true);
      }
      for (const wid of lesson.wordIds) {
        expect(wordIds.has(wid), `Lesson ${lesson.id} references unknown wordId: ${wid}`).toBe(true);
      }
    }

    for (const lesson of curriculum.lessons) {
      for (const relId of lesson.relatedLessons ?? []) {
        expect(relId, `Lesson ${lesson.id} self-references in relatedLessons`).not.toBe(lesson.id);
        expect(lessonIds.has(relId), `Lesson ${lesson.id} references unknown relatedLesson: ${relId}`).toBe(true);
      }
    }
  });

  it("has valid letters with all four positional forms", () => {
    const lessonIds = new Set(curriculum.lessons.map((l) => l.id));
    const seenIds = new Set<string>();

    for (const letter of curriculum.letters) {
      assertNonEmptyString(letter.id, "letter.id");
      expect(seenIds.has(letter.id), `Duplicate letter id: ${letter.id}`).toBe(false);
      seenIds.add(letter.id);

      expect(lessonIds.has(letter.lessonId), `Letter ${letter.id} invalid lessonId`).toBe(true);
      assertNonEmptyString(letter.char, `letter[${letter.id}].char`);
      assertNonEmptyString(letter.name, `letter[${letter.id}].name`);
      assertNonEmptyString(letter.sound, `letter[${letter.id}].sound`);
      assertNonEmptyString(letter.tip, `letter[${letter.id}].tip`);
      expect(typeof letter.nonConnecting).toBe("boolean");

      assertNonEmptyString(letter.forms.isolated, `letter[${letter.id}].forms.isolated`);
      assertNonEmptyString(letter.forms.initial, `letter[${letter.id}].forms.initial`);
      assertNonEmptyString(letter.forms.medial, `letter[${letter.id}].forms.medial`);
      assertNonEmptyString(letter.forms.final, `letter[${letter.id}].forms.final`);
    }
  });

  it("has valid words with unique IDs, translations, and letter breakdowns", () => {
    expect(curriculum.words.length).toBeGreaterThan(50);
    const lessonIds = new Set(curriculum.lessons.map((l) => l.id));
    const seenIds = new Set<string>();

    for (const word of curriculum.words) {
      assertNonEmptyString(word.id, "word.id");
      expect(seenIds.has(word.id), `Duplicate word id: ${word.id}`).toBe(false);
      seenIds.add(word.id);

      expect(lessonIds.has(word.lessonId), `Word ${word.id} invalid lessonId`).toBe(true);
      assertNonEmptyString(word.fa, `word[${word.id}].fa`);
      assertNonEmptyString(word.translit, `word[${word.id}].translit`);
      assertNonEmptyString(word.tr, `word[${word.id}].tr`);
      assertNonEmptyString(word.category, `word[${word.id}].category`);
      expect(Array.isArray(word.letters) && word.letters.length > 0, `word[${word.id}].letters`).toBe(true);
    }
  });

  it("has valid sentences, dialogues, and verb conjugations", () => {
    const lessonIds = new Set(curriculum.lessons.map((l) => l.id));
    const wordIds = new Set(curriculum.words.map((w) => w.id));

    const sentenceIds = new Set<string>();
    for (const sentence of curriculum.sentences) {
      assertNonEmptyString(sentence.id, "sentence.id");
      expect(sentenceIds.has(sentence.id), `Duplicate sentence id: ${sentence.id}`).toBe(false);
      sentenceIds.add(sentence.id);
      expect(lessonIds.has(sentence.lessonId), `Sentence ${sentence.id} invalid lessonId`).toBe(true);
      assertNonEmptyString(sentence.fa, `sentence[${sentence.id}].fa`);
      assertNonEmptyString(sentence.translit, `sentence[${sentence.id}].translit`);
      assertNonEmptyString(sentence.tr, `sentence[${sentence.id}].tr`);
      expect(Array.isArray(sentence.tokens) && sentence.tokens.length > 0).toBe(true);
    }

    const dialogueIds = new Set<string>();
    for (const dlg of curriculum.dialogues) {
      assertNonEmptyString(dlg.id, "dialogue.id");
      expect(dialogueIds.has(dlg.id), `Duplicate dialogue id: ${dlg.id}`).toBe(false);
      dialogueIds.add(dlg.id);
      expect(lessonIds.has(dlg.lessonId), `Dialogue ${dlg.id} invalid lessonId`).toBe(true);
      assertNonEmptyString(dlg.title, `dialogue[${dlg.id}].title`);
      assertNonEmptyString(dlg.level, `dialogue[${dlg.id}].level`);
      expect(dlg.lines.length).toBeGreaterThan(0);

      for (const line of dlg.lines) {
        assertNonEmptyString(line.speaker, `dialogue[${dlg.id}].line.speaker`);
        assertNonEmptyString(line.fa, `dialogue[${dlg.id}].line.fa`);
        assertNonEmptyString(line.translit, `dialogue[${dlg.id}].line.translit`);
        assertNonEmptyString(line.tr, `dialogue[${dlg.id}].line.tr`);
        for (const ref of line.wordRefs) {
          assertNonEmptyString(ref.surface, `dialogue[${dlg.id}].wordRef.surface`);
          expect(wordIds.has(ref.wordId), `Dialogue ${dlg.id} references unknown wordId: ${ref.wordId}`).toBe(true);
        }
      }
    }

    const verbIds = new Set<string>();
    for (const verb of curriculum.verbs) {
      assertNonEmptyString(verb.id, "verb.id");
      expect(verbIds.has(verb.id), `Duplicate verb id: ${verb.id}`).toBe(false);
      verbIds.add(verb.id);
      expect(lessonIds.has(verb.lessonId), `Verb ${verb.id} invalid lessonId`).toBe(true);
      assertNonEmptyString(verb.infinitiveFa, `verb[${verb.id}].infinitiveFa`);
      assertNonEmptyString(verb.infinitiveTranslit, `verb[${verb.id}].infinitiveTranslit`);
      assertNonEmptyString(verb.meaning, `verb[${verb.id}].meaning`);
      assertNonEmptyString(verb.presentStem, `verb[${verb.id}].presentStem`);
      assertNonEmptyString(verb.pastStem, `verb[${verb.id}].pastStem`);

      for (const tenseKey of ["present", "past"] as const) {
        const tense = verb.tenses[tenseKey];
        assertNonEmptyString(tense.label, `verb[${verb.id}].${tenseKey}.label`);
        expect(tense.forms).toHaveLength(6);
        for (const form of tense.forms) {
          assertNonEmptyString(form.pronounFa, `verb[${verb.id}].${tenseKey}.pronounFa`);
          assertNonEmptyString(form.pronounTr, `verb[${verb.id}].${tenseKey}.pronounTr`);
          assertNonEmptyString(form.fa, `verb[${verb.id}].${tenseKey}.fa`);
          assertNonEmptyString(form.translit, `verb[${verb.id}].${tenseKey}.translit`);
          assertNonEmptyString(form.spokenFa, `verb[${verb.id}].${tenseKey}.spokenFa`);
          assertNonEmptyString(form.spokenTranslit, `verb[${verb.id}].${tenseKey}.spokenTranslit`);
          assertNonEmptyString(form.exampleFa, `verb[${verb.id}].${tenseKey}.exampleFa`);
          assertNonEmptyString(form.exampleTr, `verb[${verb.id}].${tenseKey}.exampleTr`);
        }
      }
    }
  });
});

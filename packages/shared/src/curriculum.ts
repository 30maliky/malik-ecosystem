export interface CurriculumValidationResult {
  ok: boolean;
  errors: string[];
}

export interface CurriculumIntegrityInput {
  lessons: Array<{ id: string; wordIds?: string[]; letterIds?: string[] }>;
  letters: Array<{ id: string }>;
  words: Array<{ id: string; lessonId: string; letters?: unknown[] }>;
  dialogues?: Array<{
    id: string;
    lines?: Array<{ wordRefs?: Array<{ wordId: string }> }>;
  }>;
}

/**
 * Validates referential integrity of a Farsça curriculum payload
 * (unique word/letter IDs, valid lesson references, dialogue wordRefs).
 */
export function validateCurriculumIntegrity(cur: CurriculumIntegrityInput): CurriculumValidationResult {
  const errors: string[] = [];
  const wordIds = new Set<string>();
  const letterIds = new Set<string>();
  const lessonIds = new Set(cur.lessons.map((l) => l.id));

  for (const w of cur.words) {
    if (wordIds.has(w.id)) {
      errors.push(`Duplicate word ID: ${w.id}`);
    }
    wordIds.add(w.id);
  }

  for (const l of cur.letters) {
    if (letterIds.has(l.id)) {
      errors.push(`Duplicate letter ID: ${l.id}`);
    }
    letterIds.add(l.id);
  }

  for (const lesson of cur.lessons) {
    for (const wid of lesson.wordIds ?? []) {
      if (!wordIds.has(wid)) {
        errors.push(`Lesson ${lesson.id} references missing wordId: ${wid}`);
      }
    }
    for (const lid of lesson.letterIds ?? []) {
      if (!letterIds.has(lid)) {
        errors.push(`Lesson ${lesson.id} references missing letterId: ${lid}`);
      }
    }
  }

  for (const word of cur.words) {
    if (!lessonIds.has(word.lessonId)) {
      errors.push(`Word ${word.id} references invalid lessonId: ${word.lessonId}`);
    }
    if (!Array.isArray(word.letters) || word.letters.length === 0) {
      errors.push(`Word ${word.id} missing letters array`);
    }
  }

  for (const dlg of cur.dialogues ?? []) {
    for (const line of dlg.lines ?? []) {
      for (const ref of line.wordRefs ?? []) {
        if (!wordIds.has(ref.wordId)) {
          errors.push(`Dialogue ${dlg.id} references missing wordId: ${ref.wordId}`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

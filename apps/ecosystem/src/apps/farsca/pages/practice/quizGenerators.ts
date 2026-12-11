import { getWordDisplay } from "../../store";
import type { RegisterMode, Sentence, Word } from "../../types";
import { shuffle, type BuilderQuestion, type QuizMode, type QuizQuestion } from "./types";

export interface GenerateQuizOptions {
  mode: QuizMode;
  quizLength: number;
  register: RegisterMode;
  allWords: Word[];
  scopedWords: Word[];
  scopedSentences: Sentence[];
  weakWordIds: string[];
}

export function generateQuizQuestions(opts: GenerateQuizOptions): QuizQuestion[] {
  const { mode, quizLength, register, allWords, scopedWords, scopedSentences, weakWordIds } = opts;

  if (mode === "dictation") {
    const pool = shuffle(
      scopedWords.filter((w) => w.letters.length >= 2 && w.letters.length <= 5)
    ).slice(0, quizLength);
    return pool.map((w) => ({
      kind: "builder",
      isDictation: true,
      subType: "word",
      cardId: `word:${w.id}`,
      promptTr: w.tr,
      promptTranslit: w.translit,
      targetText: w.fa,
      speakText: w.fa,
      expectedTiles: w.letters,
      bankTiles: shuffle(w.letters.map((ch, idx) => ({ uid: `${idx}-${ch}`, text: ch }))),
      picked: [],
      checked: false,
      isCorrect: false
    }));
  }

  if (mode === "builder") {
    const sentCount = Math.min(scopedSentences.length, Math.max(1, Math.floor(quizLength / 3)));
    const wordCount = Math.max(1, quizLength - sentCount);
    const wordPool = shuffle(
      scopedWords.filter((w) => w.letters.length >= 2 && w.letters.length <= 5)
    ).slice(0, wordCount);
    const sentPool = shuffle(scopedSentences).slice(0, sentCount);

    const wQs: BuilderQuestion[] = wordPool.map((w) => ({
      kind: "builder",
      subType: "word",
      cardId: `word:${w.id}`,
      promptTr: w.tr,
      promptTranslit: w.translit,
      targetText: w.fa,
      speakText: w.fa,
      expectedTiles: w.letters,
      bankTiles: shuffle(w.letters.map((ch, idx) => ({ uid: `${idx}-${ch}`, text: ch }))),
      picked: [],
      checked: false,
      isCorrect: false
    }));

    const sQs: BuilderQuestion[] = sentPool.map((s) => ({
      kind: "builder",
      subType: "sentence",
      cardId: null,
      promptTr: s.tr,
      promptTranslit: s.translit,
      targetText: s.fa,
      speakText: s.fa,
      expectedTiles: s.tokens,
      bankTiles: shuffle(s.tokens.map((tok, idx) => ({ uid: `${idx}-${tok}`, text: tok }))),
      picked: [],
      checked: false,
      isCorrect: false
    }));

    return shuffle([...wQs, ...sQs]);
  }

  if (mode === "weakness") {
    const pool =
      weakWordIds.length >= 2
        ? allWords.filter((w) => weakWordIds.includes(w.id)).slice(0, quizLength)
        : shuffle(scopedWords).slice(0, quizLength);
    return pool.map((w) => {
      const disp = getWordDisplay(w, register);
      const distractors = shuffle(allWords.filter((x) => x.id !== w.id)).slice(0, 3);
      return {
        kind: "choice",
        mode: "weakness",
        cardId: `word:${w.id}`,
        promptFa: disp.fa,
        speakText: disp.fa,
        correctId: w.id,
        explanation: `${disp.fa} (${disp.translit}) = ${w.tr}`,
        options: shuffle([w, ...distractors]).map((x) => ({
          id: x.id,
          label: `${x.tr} (${getWordDisplay(x, register).translit})`
        }))
      };
    });
  }

  if (mode === "reading" || mode === "listening") {
    const pool = shuffle(scopedWords).slice(0, quizLength);
    return pool.map((w) => {
      const disp = getWordDisplay(w, register);
      const distractors = shuffle(allWords.filter((x) => x.id !== w.id)).slice(0, 3);
      return {
        kind: "choice",
        mode,
        cardId: `word:${w.id}`,
        promptFa: disp.fa,
        speakText: disp.fa,
        correctId: w.id,
        explanation: `${disp.fa} (${disp.translit}) = ${w.tr}`,
        options: shuffle([w, ...distractors]).map((x) => ({
          id: x.id,
          label: `${x.tr} (${getWordDisplay(x, register).translit})`
        }))
      };
    });
  }

  // detective
  const pool = shuffle(
    scopedWords.filter((w) => w.letters.length >= 2 && w.letters.length <= 5)
  ).slice(0, quizLength);
  return pool.map((w) => {
    const correctSeq = w.letters.join(" + ");
    const otherWords = shuffle(allWords.filter((x) => x.id !== w.id)).slice(0, 3);
    return {
      kind: "choice",
      mode: "detective",
      cardId: `word:${w.id}`,
      promptFa: w.fa,
      promptHint: `${w.translit} (${w.tr}) — Harf dizilimini seç`,
      speakText: w.fa,
      correctId: w.id,
      explanation: `${w.fa} = ${correctSeq}`,
      options: shuffle([
        { id: w.id, label: correctSeq, isFa: true },
        ...otherWords.map((x) => ({ id: x.id, label: x.letters.join(" + "), isFa: true }))
      ])
    };
  });
}

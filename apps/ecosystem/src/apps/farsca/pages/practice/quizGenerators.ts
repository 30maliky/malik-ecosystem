import { getWordDisplay } from "../../store";
import type { Letter, LetterForms, RegisterMode, Sentence, Word } from "../../types";
import { shuffle, type BuilderQuestion, type QuizMode, type QuizQuestion } from "./types";

export interface GenerateQuizOptions {
  mode: QuizMode;
  quizLength: number;
  register: RegisterMode;
  allLetters: Letter[];
  allWords: Word[];
  scopedWords: Word[];
  scopedSentences: Sentence[];
  weakWordIds: string[];
}

const FORM_SPECS: Array<{ key: keyof LetterForms; label: string }> = [
  { key: "initial", label: "Başta" },
  { key: "medial", label: "Ortada" },
  { key: "final", label: "Sonda" }
];

export function generateQuizQuestions(opts: GenerateQuizOptions): QuizQuestion[] {
  const {
    mode,
    quizLength,
    register,
    allLetters,
    allWords,
    scopedWords,
    scopedSentences,
    weakWordIds
  } = opts;

  if (mode === "letterForms") {
    const pool = shuffle(allLetters).slice(0, quizLength);
    return pool.map((letter) => {
      const formSpec = FORM_SPECS[Math.floor(Math.random() * FORM_SPECS.length)]!;
      const glyph = letter.forms[formSpec.key] || letter.char;
      const distractors = shuffle(allLetters.filter((x) => x.id !== letter.id)).slice(0, 3);
      return {
        kind: "choice",
        mode: "letterForms",
        cardId: `letter:${letter.id}`,
        promptFa: glyph,
        promptHint: `Bu "${formSpec.label}" formundaki harf hangisi?`,
        speakText: letter.examples?.[0] || letter.char,
        correctId: letter.id,
        explanation: `${glyph} → ${letter.name} (${letter.sound}) · ${letter.nonConnecting ? "Sola birleşmez" : "İki yandan birleşir"}`,
        options: shuffle([letter, ...distractors]).map((x) => ({
          id: x.id,
          label: `${x.name} (${x.sound.split(" ")[0]}) · ${x.char}`
        }))
      };
    });
  }

  if (mode === "letterJoin") {
    // Balance non-connecting (7 letters) and connecting letters so every quiz drills the Golden 7 rule
    const nonConn = shuffle(allLetters.filter((l) => l.nonConnecting));
    const conn = shuffle(allLetters.filter((l) => !l.nonConnecting));
    const half = Math.ceil(quizLength / 2);
    const pool = shuffle([...nonConn.slice(0, half), ...conn.slice(0, quizLength - half)]).slice(
      0,
      quizLength
    );
    return pool.map((letter) => ({
      kind: "choice",
      mode: "letterJoin",
      cardId: `letter:${letter.id}`,
      promptFa: letter.altChar ? `${letter.altChar} / ${letter.char}` : letter.char,
      promptHint: `${letter.name} (${letter.sound.split(" ")[0]}) — Kendisinden sonraki (soldaki) harfe birleşir mi?`,
      speakText: letter.examples?.[0] || letter.char,
      correctId: letter.nonConnecting ? "nonconnecting" : "connecting",
      explanation: letter.nonConnecting
        ? `${letter.char} (${letter.name}) sola birleşmeyen 7 harften biridir — yalnızca 2 formu vardır.`
        : `${letter.char} (${letter.name}) iki yandan birleşir — başta, ortada ve sonda 4 formu vardır.`,
      options: [
        { id: "connecting", label: "Evet — İki yandan birleşir (4 form)" },
        { id: "nonconnecting", label: "Hayır — Sola birleşmez (Altın 7 · 2 form)" }
      ]
    }));
  }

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
    if (allWords.length === 0) {
      return generateQuizQuestions({ ...opts, mode: "letterForms" });
    }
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
    if (scopedWords.length < 2 && allLetters.length >= 4) {
      const pool = shuffle(allLetters).slice(0, quizLength);
      return pool.map((letter) => {
        const distractors = shuffle(allLetters.filter((x) => x.id !== letter.id)).slice(0, 3);
        return {
          kind: "choice",
          mode,
          cardId: `letter:${letter.id}`,
          promptFa: letter.char,
          promptHint:
            mode === "listening"
              ? "Dinlediğin örneğin baş harfini seç"
              : "Bu harfin adı ve sesi hangisi?",
          speakText: letter.examples?.[0] || letter.char,
          correctId: letter.id,
          explanation: `${letter.char} = ${letter.name} (${letter.sound})`,
          options: shuffle([letter, ...distractors]).map((x) => ({
            id: x.id,
            label: `${x.name} (${x.sound.split(" ")[0]})`
          }))
        };
      });
    }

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

import { afterEach, describe, expect, it, vi } from "vitest";
import { editWordWithAi, generateDialogueWithAi, generateWordsWithAi } from "../src/apps/farsca/ai";
import { filterDeckCards, pickRecentItems } from "../src/apps/farsca/pages/practice/logic";
import { extractPersianLetters } from "../src/apps/farsca/store";
import type { StudyCard, Word } from "../src/apps/farsca/types";

vi.mock("../src/core/services", () => ({
  ecosystemServices: {
    db: {
      getPref: vi.fn().mockResolvedValue("AIzaTestKeyForUnitTests"),
      setPref: vi.fn().mockResolvedValue(undefined)
    },
    storage: {
      read: vi.fn().mockResolvedValue(null),
      write: vi.fn().mockResolvedValue(undefined)
    }
  }
}));

function mockGeminiJson(payload: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }]
      })
    })
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("farsca AI engine and lessonless practice helpers", () => {
  it("extractPersianLetters strips spaces, ZWNJ, and punctuation", () => {
    expect(extractPersianLetters("می‌خواهم!")).toEqual(["م", "ی", "خ", "و", "ا", "ه", "م"]);
  });

  it("generateWordsWithAi parses structured Gemini output into clean NewWordInput list", async () => {
    mockGeminiJson({
      words: [
        {
          fa: "نان",
          translit: "nân",
          spokenFa: "نون",
          spokenTranslit: "nun",
          tr: "ekmek",
          category: "Yiyecek",
          pos: "İsim",
          level: "A1",
          note: "Günlük konuşmada 'â' sesi 'u'ya döner.",
          example: {
            fa: "نان تازه می‌خواهم.",
            spokenFa: "نون تازه می‌خوام.",
            translit: "nân-e tâze mixâham.",
            tr: "Taze ekmek istiyorum."
          }
        }
      ]
    });

    const words = await generateWordsWithAi("ekmek");
    expect(words).toHaveLength(1);
    expect(words[0]!.fa).toBe("نان");
    expect(words[0]!.spokenFa).toBe("نون");
    expect(words[0]!.category).toBe("Yiyecek");
    expect(words[0]!.example?.tr).toBe("Taze ekmek istiyorum.");
  });

  it("editWordWithAi returns updated fields from Gemini", async () => {
    const existing: Word = {
      id: "nan",
      fa: "نان",
      translit: "nân",
      spokenFa: "نون",
      spokenTranslit: "nun",
      tr: "ekmek",
      letters: ["ن", "ا", "ن"],
      category: "Yiyecek",
      note: ""
    };
    mockGeminiJson({
      fa: "نان",
      translit: "nân",
      spokenFa: "نون",
      spokenTranslit: "nun",
      tr: "ekmek",
      category: "Yiyecek",
      pos: "İsim",
      level: "A1",
      note: "Fırından taze alınan ekmek için sık kullanılır.",
      example: {
        fa: "یک نان گرم بدهید.",
        spokenFa: "یه نون گرم بدین.",
        translit: "ye nun-e garm bedin.",
        tr: "Bir sıcak ekmek verin."
      }
    });

    const edited = await editWordWithAi(existing, "Fırın örneği ekle");
    expect(edited.note).toContain("Fırından");
    expect(edited.example?.tr).toBe("Bir sıcak ekmek verin.");
  });

  it("generateDialogueWithAi builds a dialogue and auto-links known vocab wordRefs", async () => {
    const vocab: Word[] = [
      {
        id: "chay",
        fa: "چای",
        translit: "çây",
        tr: "çay",
        letters: ["چ", "ا", "ی"],
        category: "İçecek",
        note: "",
        addedAt: Date.now()
      }
    ];
    mockGeminiJson({
      title: "Kafede Çay",
      level: "A1",
      description: "Kısa çay siparişi",
      lines: [
        {
          speaker: "Ali",
          fa: "یک چای لطفاً.",
          spokenFa: "یه چای لطفاً.",
          translit: "ye çây lotfan.",
          tr: "Bir çay lütfen."
        }
      ]
    });

    const dlg = await generateDialogueWithAi({ topic: "çay", vocabWords: vocab });
    expect(dlg.title).toBe("Kafede Çay");
    expect(dlg.lines).toHaveLength(1);
    expect(dlg.lines[0]!.wordRefs).toEqual([{ surface: "چای", wordId: "chay" }]);
  });

  it("practice helpers filter recent words and group category decks without lessons", () => {
    const now = Date.now();
    const cards: StudyCard[] = [
      {
        cardId: "word:a",
        rawId: "a",
        type: "word",
        front: "نان",
        speakText: "نان",
        translit: "nân",
        altInfo: null,
        meaning: "ekmek",
        note: "",
        category: "Yiyecek",
        addedAt: now - 1000
      },
      {
        cardId: "word:b",
        rawId: "b",
        type: "word",
        front: "آب",
        speakText: "آب",
        translit: "âb",
        altInfo: null,
        meaning: "su",
        note: "",
        category: "İçecek",
        addedAt: now - 20 * 24 * 60 * 60 * 1000
      }
    ];

    expect(pickRecentItems(cards, now).map((c) => c.rawId)).toEqual(["a"]);
    expect(filterDeckCards(cards, "words", () => true, new Set()).map((c) => c.rawId)).toEqual([
      "a",
      "b"
    ]);
    expect(filterDeckCards(cards, "recent", () => true, new Set()).map((c) => c.rawId)).toEqual([
      "a"
    ]);
  });
});

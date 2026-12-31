import { ecosystemServices } from "../../core/services";
import type { NewWordInput } from "./store";
import type { CefrLevel, Dialogue, DialogueLine, Verb, Word } from "./types";

export const FARSCA_GEMINI_KEY_PREF = "farsca-gemini-key";
export const GEMINI_MODEL = "gemini-3.6-flash";
const GEMINI_FALLBACK_MODELS = [GEMINI_MODEL, "gemini-3.5-flash-lite"] as const;
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const AI_TIMEOUT_MS = 30_000;

let cachedWorkingModel: string | null = null;

export async function getGeminiApiKey(): Promise<string> {
  const saved = await ecosystemServices.db.getPref<string>(FARSCA_GEMINI_KEY_PREF).catch(() => null);
  if (typeof saved === "string" && saved.trim()) return saved.trim();
  const envKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim();
  return envKey || "";
}

export async function setGeminiApiKey(key: string): Promise<void> {
  const cleaned = key.trim();
  await ecosystemServices.db.setPref(FARSCA_GEMINI_KEY_PREF, cleaned || null);
}

interface GeminiResponsePayload {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    message?: string;
    code?: number;
    status?: string;
  };
}

async function callGeminiJson<T>(options: {
  apiKey?: string;
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  temperature?: number;
}): Promise<T> {
  const apiKey = (options.apiKey ?? (await getGeminiApiKey())).trim();
  if (!apiKey) {
    throw new Error(
      "Gemini API anahtarı ayarlanmamış. Ayarlar → Farsça Stüdyosu bölümünden ücretsiz API anahtarını ekle."
    );
  }

  let lastError = "Gemini yanıt vermedi.";
  const modelsToTry = cachedWorkingModel
    ? [cachedWorkingModel, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== cachedWorkingModel)]
    : [...GEMINI_FALLBACK_MODELS];

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

    try {
      const url = `${GEMINI_API_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: options.systemInstruction }]
          },
          contents: [
            {
              role: "user",
              parts: [{ text: options.userPrompt }]
            }
          ],
          generationConfig: {
            temperature: options.temperature ?? 0.35,
            responseMimeType: "application/json",
            responseSchema: options.responseSchema,
            thinkingConfig: {
              thinkingLevel: "minimal"
            }
          }
        }),
        signal: controller.signal
      });

      const data = (await res.json().catch(() => ({}))) as GeminiResponsePayload;
      if (!res.ok) {
        const apiMsg = data.error?.message || `HTTP ${res.status}`;
        const isModelUnavailable =
          res.status === 404 ||
          /no longer available|not found|not supported/i.test(apiMsg);
        if (isModelUnavailable) {
          if (cachedWorkingModel === model) cachedWorkingModel = null;
          lastError = apiMsg;
          continue;
        }
        if (res.status === 400 || res.status === 403) {
          throw new Error(`Gemini API anahtarı geçersiz veya yetkisiz (${apiMsg}).`);
        }
        if (res.status === 429) {
          throw new Error("Gemini ücretsiz istek kotası anlık doldu; birkaç saniye sonra tekrar dene.");
        }
        throw new Error(`Gemini yanıt vermedi: ${apiMsg}`);
      }

      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!rawText) {
        throw new Error("Yapay zeka boş yanıt döndürdü, tekrar dene.");
      }

      try {
        const parsed = JSON.parse(rawText) as T;
        cachedWorkingModel = model;
        return parsed;
      } catch {
        throw new Error("Yapay zeka yanıtı işlenemedi (geçersiz JSON). Tekrar dene.");
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        lastError = "Yapay zeka yanıtı zaman aşımına uğradı.";
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`Yapay zeka yanıt veremedi: ${lastError}`);
}

function normalizeCefr(raw: unknown): CefrLevel {
  return raw === "A1" || raw === "A2" || raw === "B1" || raw === "B2" ? raw : "A1";
}

interface AiWordPayload {
  fa: string;
  translit: string;
  spokenFa?: string;
  spokenTranslit?: string;
  tr: string;
  category: string;
  pos?: string;
  level?: string;
  note?: string;
  example?: {
    fa?: string;
    spokenFa?: string;
    translit?: string;
    tr?: string;
  };
}

function mapAiWordToInput(item: AiWordPayload): NewWordInput {
  const fa = String(item.fa || "").trim();
  const translit = String(item.translit || "").trim();
  const tr = String(item.tr || "").trim();
  const spokenFa = String(item.spokenFa || "").trim();
  const spokenTranslit = String(item.spokenTranslit || "").trim();
  const ex = item.example;
  const example =
    ex?.fa?.trim() && ex.tr?.trim()
      ? {
          fa: ex.fa.trim(),
          spokenFa: ex.spokenFa?.trim() || null,
          translit: ex.translit?.trim() || "",
          tr: ex.tr.trim()
        }
      : null;

  return {
    fa,
    translit,
    tr,
    spokenFa: spokenFa && spokenFa !== fa ? spokenFa : null,
    spokenTranslit: spokenTranslit && spokenTranslit !== translit ? spokenTranslit : null,
    category: String(item.category || "Genel").trim() || "Genel",
    pos: String(item.pos || "").trim() || undefined,
    level: normalizeCefr(item.level),
    note: String(item.note || "").trim(),
    example,
    source: "ai"
  };
}

const WORD_OBJECT_SCHEMA = {
  type: "OBJECT",
  properties: {
    fa: { type: "STRING", description: "Farsça kitap dili (yazı dili) yazılışı, doğru ZWNJ (نیم‌فاصله) ile" },
    translit: { type: "STRING", description: "Türkçe okuyucuya uygun net okunuş (örn: salâm, mixâham, xob)" },
    spokenFa: {
      type: "STRING",
      description: "Tahranca günlük konuşma dili (محاوره‌ای) yazılışı; kitap diliyle aynıysa boş bırak"
    },
    spokenTranslit: {
      type: "STRING",
      description: "Tahranca günlük konuşma okunuşu; kitap diliyle aynıysa boş bırak"
    },
    tr: { type: "STRING", description: "Net ve doğal Türkçe karşılık" },
    category: {
      type: "STRING",
      description: "Kısa tek kelimelik Türkçe kategori (örn: Günlük, Yiyecek, Fiil, Selamlaşma, Duygu, Seyahat, Zaman, Aile)"
    },
    pos: { type: "STRING", description: "Sözcük türü: İsim, Fiil, Sıfat, Zarf, İfade, Bağlaç" },
    level: { type: "STRING", enum: ["A1", "A2", "B1", "B2"] },
    note: {
      type: "STRING",
      description:
        "1-2 cümlelik net, hatasız ve pratik Türkçe not: günlük İran kullanımı, varsa yaygın kalıp/hitap (örn. خوشگلم) veya Türkçe ile ortak köken/hafıza ipucu. Asla uydurma okunuş veya çelişkili bilgi yazma."
    },
    example: {
      type: "OBJECT",
      properties: {
        fa: { type: "STRING", description: "Doğal Farsça örnek cümle (kitap dili)" },
        spokenFa: { type: "STRING", description: "Aynı cümlenin Tahranca günlük konuşma hali" },
        translit: { type: "STRING", description: "Örnek cümlenin okunuşu" },
        tr: { type: "STRING", description: "Örnek cümlenin Türkçe çevirisi" }
      },
      required: ["fa", "translit", "tr"]
    }
  },
  required: ["fa", "translit", "tr", "category", "pos", "level", "note", "example"]
};

const SYSTEM_FARSCA_EXPERT = [
  "Sen Türk bir öğrenciye İran Farsçası (Farsi) öğreten uzman bir dil öğretmenisin.",
  "Her zaman İran Farsçası (Tahranca günlük konuşma + standart kitap dili) kurallarını kullan.",
  "Farsça yazarken نیم‌فاصله (ZWNJ, \\u200c) kurallarına dikkat et (örn: می‌خواهم، کتاب‌ها).",
  "Okunuşları (translit) Türkçe konuşan birinin ilk bakışta doğru telaffuz edeceği şekilde sade ve tutarlı yaz (â uzun a, ş, ç, x/kh, q/ğ). Aynı kelime için farklı alanlarda farklı okunuş yazma, uydurma telaffuz üretme.",
  "Sadece istenen JSON şemasını döndür; ekstra açıklama ekleme."
].join(" ");

/**
 * Generates one or multiple enriched Persian vocabulary entries from a Turkish word,
 * Persian word, transliteration, or comma-separated list.
 */
export async function generateWordsWithAi(
  rawInput: string,
  existingWords: Word[] = []
): Promise<NewWordInput[]> {
  const query = rawInput.trim();
  if (!query) {
    throw new Error("Eklemek istediğin kelime veya ifadeyi yaz.");
  }

  const existingSample = existingWords
    .slice(-40)
    .map((w) => `${w.fa} (${w.tr})`)
    .join(", ");

  const isMultiInput = /[,;\n]/.test(query);
  const prompt = [
    `Kullanıcı girdisi: "${query}"`,
    isMultiInput
      ? "Girdi virgülle/satırla ayrılmış birden fazla kelime içeriyor. Her biri için ayrı bir kök sözlük kartı üret (en fazla 12 kelime)."
      : "Kullanıcı tek bir kelime/ifade girdi. Yalnızca 1 adet ana kök sözlük kartı üret (eşanlamlıları ayrı satır yapma). Kullanıcının yazdığı çekimli hal/hitap veya yaygın türev ifadeleri (örneğin 'güzel' kökü için 'خوشگلم (xoşgelam) = güzelim') mutlaka 'note' alanında açıkça belirt.",
    existingSample ? `Kullanıcının mevcut sözlüğünden örnekler (kategori tutarlılığı için): ${existingSample}` : ""
  ]
    .filter(Boolean)
    .join("\n");

  const parsed = await callGeminiJson<{ words: AiWordPayload[] }>({
    systemInstruction: SYSTEM_FARSCA_EXPERT,
    userPrompt: prompt,
    responseSchema: {
      type: "OBJECT",
      properties: {
        words: {
          type: "ARRAY",
          items: WORD_OBJECT_SCHEMA
        }
      },
      required: ["words"]
    }
  });

  const list = Array.isArray(parsed.words) ? parsed.words.map(mapAiWordToInput) : [];
  const valid = list.filter((w) => w.fa && w.translit && w.tr);
  if (valid.length === 0) {
    throw new Error("Girdiden geçerli bir Farsça kelime kartı üretilemedi.");
  }
  return valid;
}

/**
 * Edits an existing Persian vocabulary card according to a free-form user prompt.
 */
export async function editWordWithAi(word: Word, instruction: string): Promise<NewWordInput> {
  const promptText = instruction.trim();
  if (!promptText) {
    throw new Error("Yapay zekaya nasıl bir düzenleme istediğini yaz.");
  }

  const currentSnapshot = {
    fa: word.fa,
    translit: word.translit,
    spokenFa: word.spokenFa || "",
    spokenTranslit: word.spokenTranslit || "",
    tr: word.tr,
    category: word.category,
    pos: word.pos || "",
    level: word.level || "A1",
    note: word.note || "",
    example: word.example || null
  };

  const userPrompt = [
    `Mevcut kelime kartı JSON:\n${JSON.stringify(currentSnapshot, null, 2)}`,
    `Kullanıcının düzenleme talimatı: "${promptText}"`,
    "Kartı bu talimata göre güncelle; değiştirilmesi istenmeyen alanları tutarlı şekilde koru."
  ].join("\n\n");

  const parsed = await callGeminiJson<AiWordPayload>({
    systemInstruction: SYSTEM_FARSCA_EXPERT,
    userPrompt,
    responseSchema: WORD_OBJECT_SCHEMA
  });

  const mapped = mapAiWordToInput(parsed);
  if (!mapped.fa || !mapped.translit || !mapped.tr) {
    throw new Error("Güncellenen kelime kartı eksik döndü; tekrar dene.");
  }
  return mapped;
}

interface AiDialoguePayload {
  title: string;
  level: string;
  description: string;
  lines: Array<{
    speaker: string;
    fa: string;
    spokenFa?: string;
    translit: string;
    tr: string;
  }>;
}

function attachWordRefs(lines: AiDialoguePayload["lines"], vocabWords: Word[]): DialogueLine[] {
  return lines.map((line) => {
    const refs: Array<{ surface: string; wordId: string }> = [];
    const matchedIds = new Set<string>();
    const combinedText = `${line.fa} ${line.spokenFa || ""}`;

    for (const w of vocabWords) {
      if (matchedIds.has(w.id)) continue;
      if (w.fa && combinedText.includes(w.fa)) {
        refs.push({ surface: w.fa, wordId: w.id });
        matchedIds.add(w.id);
      } else if (w.spokenFa && combinedText.includes(w.spokenFa)) {
        refs.push({ surface: w.spokenFa, wordId: w.id });
        matchedIds.add(w.id);
      }
    }

    return {
      speaker: String(line.speaker || "A").trim() || "A",
      fa: String(line.fa || "").trim(),
      spokenFa: line.spokenFa?.trim() || null,
      translit: String(line.translit || "").trim(),
      tr: String(line.tr || "").trim(),
      wordRefs: refs
    };
  });
}

/**
 * Generates a fresh Persian reading dialogue, prioritizing the user's vocabulary and weak words.
 */
export async function generateDialogueWithAi(options: {
  topic?: string;
  level?: CefrLevel;
  vocabWords: Word[];
  weakWords?: Word[];
}): Promise<Omit<Dialogue, "id">> {
  const topic = (options.topic || "").trim();
  const targetLevel = options.level;
  const prioritized = [
    ...(options.weakWords ?? []),
    ...[...options.vocabWords].sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
  ];
  const uniqueWords: Word[] = [];
  const seenIds = new Set<string>();
  for (const w of prioritized) {
    if (seenIds.has(w.id)) continue;
    seenIds.add(w.id);
    uniqueWords.push(w);
    if (uniqueWords.length >= 25) break;
  }

  const vocabBlock =
    uniqueWords.length > 0
      ? uniqueWords.map((w) => `- ${w.fa}${w.spokenFa ? ` / ${w.spokenFa}` : ""} (${w.tr})`).join("\n")
      : "(Kullanıcının sözlüğü henüz boş; temel günlük A1 kelimelerle doğal bir diyalog yaz.)";

  const userPrompt = [
    topic ? `İstenen konu / senaryo: "${topic}"` : "Konu: Günlük İran hayatından doğal ve faydalı bir mini konuşma.",
    targetLevel
      ? `Hedef dil seviyesi: ${targetLevel} (cümle uzunluğu, dilbilgisi ve kelime seçimi kesinlikle ${targetLevel} seviyesine uygun olsun).`
      : "",
    `Mümkün olduğunca şu kelimeleri doğal şekilde diyalog içine yerleştir:\n${vocabBlock}`,
    "4 ile 6 replik arasında olsun. Her replikte hem kitap dili (fa) hem Tahranca konuşma dili (spokenFa) ver. Konuşmacı adları kısa İran isimleri (örn: Ali, Sara, Rıza, Mina) olsun."
  ]
    .filter(Boolean)
    .join("\n\n");

  const parsed = await callGeminiJson<AiDialoguePayload>({
    systemInstruction: SYSTEM_FARSCA_EXPERT,
    userPrompt,
    temperature: 0.65,
    responseSchema: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING", description: "Kısa Türkçe diyalog başlığı (örn: Kafede Çay Siparişi)" },
        level: { type: "STRING", enum: ["A1", "A2", "B1", "B2"] },
        description: { type: "STRING", description: "1 cümlelik Türkçe senaryo özeti" },
        lines: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              speaker: { type: "STRING" },
              fa: { type: "STRING", description: "Kitap dili Farsça replik" },
              spokenFa: { type: "STRING", description: "Tahranca günlük konuşma Farsça replik" },
              translit: { type: "STRING", description: "Repliğin sade okunuşu" },
              tr: { type: "STRING", description: "Doğal Türkçe çevirisi" }
            },
            required: ["speaker", "fa", "spokenFa", "translit", "tr"]
          }
        }
      },
      required: ["title", "level", "description", "lines"]
    }
  });

  const cleanLines = attachWordRefs(
    (parsed.lines ?? []).filter((l) => l.fa?.trim() && l.tr?.trim()),
    options.vocabWords
  );
  if (cleanLines.length === 0) {
    throw new Error("Diyalog satırları oluşturulamadı, tekrar dene.");
  }

  return {
    title: String(parsed.title || "Yeni Diyalog").trim(),
    level: normalizeCefr(parsed.level),
    description: String(parsed.description || "").trim(),
    lines: cleanLines,
    source: "ai"
  };
}

/**
 * Generates a full Persian verb conjugation entry (present + past, formal + Tehran spoken) via Gemini.
 */
export async function generateVerbWithAi(rawInput: string): Promise<Omit<Verb, "id">> {
  const query = rawInput.trim();
  if (!query) {
    throw new Error("Eklemek istediğin fiili yaz (örn: gitmek, رفتن, yemek).");
  }

  const formSchema = {
    type: "OBJECT",
    properties: {
      pronounFa: { type: "STRING", description: "من, تو, او, ما, شما, آن‌ها" },
      pronounTr: { type: "STRING", description: "Ben, Sen, O, Biz, Siz, Onlar" },
      fa: { type: "STRING", description: "Kitap dili fiil çekimi (ZWNJ ile)" },
      translit: { type: "STRING", description: "Kitap dili okunuşu" },
      spokenFa: { type: "STRING", description: "Tahranca günlük konuşma çekimi" },
      spokenTranslit: { type: "STRING", description: "Tahranca günlük konuşma okunuşu" },
      exampleFa: { type: "STRING", description: "Kısa doğal Farsça örnek cümle" },
      exampleTr: { type: "STRING", description: "Örnek cümlenin Türkçe çevirisi" }
    },
    required: [
      "pronounFa",
      "pronounTr",
      "fa",
      "translit",
      "spokenFa",
      "spokenTranslit",
      "exampleFa",
      "exampleTr"
    ]
  };

  const parsed = await callGeminiJson<Omit<Verb, "id">>({
    systemInstruction: SYSTEM_FARSCA_EXPERT,
    userPrompt: [
      `Kullanıcı fiil girdisi: "${query}"`,
      "Bu fiil için İran Farsçası mastar, şimdiki kök, geçmiş kök, kısa Türkçe kullanım notu ve tam 6 şahıslık (Ben, Sen, O, Biz, Siz, Onlar) Şimdiki/Geniş Zaman (present) ile Geçmiş Zaman (past) çekimlerini üret.",
      "Her şahıs için kitap dili (fa/translit), Tahranca konuşma dili (spokenFa/spokenTranslit) ve kısa bir örnek cümle ver."
    ].join("\n\n"),
    responseSchema: {
      type: "OBJECT",
      properties: {
        infinitiveFa: { type: "STRING", description: "Farsça mastar (örn: رفتن)" },
        infinitiveTranslit: { type: "STRING", description: "Mastar okunuşu (örn: raftan)" },
        meaning: { type: "STRING", description: "Türkçe anlamı (örn: gitmek)" },
        presentStem: { type: "STRING", description: "Şimdiki zaman kökü (örn: رو / rav)" },
        pastStem: { type: "STRING", description: "Geçmiş zaman kökü (örn: رفت / raft)" },
        note: { type: "STRING", description: "1-2 cümlelik pratik kullanım/çekim ipucu" },
        tenses: {
          type: "OBJECT",
          properties: {
            present: {
              type: "OBJECT",
              properties: {
                label: { type: "STRING" },
                forms: { type: "ARRAY", items: formSchema }
              },
              required: ["label", "forms"]
            },
            past: {
              type: "OBJECT",
              properties: {
                label: { type: "STRING" },
                forms: { type: "ARRAY", items: formSchema }
              },
              required: ["label", "forms"]
            }
          },
          required: ["present", "past"]
        }
      },
      required: ["infinitiveFa", "infinitiveTranslit", "meaning", "presentStem", "pastStem", "note", "tenses"]
    }
  });

  if (!parsed.infinitiveFa?.trim() || !parsed.tenses?.present?.forms?.length) {
    throw new Error("Fiil çekimleri üretilemedi, tekrar dene.");
  }

  return {
    ...parsed,
    source: "ai"
  };
}

const inFlightVerbPromises = new Map<string, Promise<Omit<Verb, "id">>>();

/**
 * Deduplicated wrapper around `generateVerbWithAi` so switching tabs while a verb
 * is already conjugating in the background never triggers a second API call.
 */
export function generateVerbWithAiOnce(key: string, query: string): Promise<Omit<Verb, "id">> {
  const norm = key.trim();
  const existing = inFlightVerbPromises.get(norm);
  if (existing) return existing;
  const promise = generateVerbWithAi(query).finally(() => {
    inFlightVerbPromises.delete(norm);
  });
  inFlightVerbPromises.set(norm, promise);
  return promise;
}

export function isVerbWord(word: Pick<Word, "pos" | "category">): boolean {
  const pos = (word.pos || "").trim().toLowerCase();
  const cat = (word.category || "").trim().toLowerCase();
  return pos === "fiil" || pos === "verb" || cat === "fiil" || cat === "fiiller";
}

/**
 * Verifies a Gemini API key with a minimal request.
 */
export async function testGeminiApiKey(apiKey: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await callGeminiJson<{ ok: boolean }>({
      apiKey,
      systemInstruction: "Respond strictly with JSON.",
      userPrompt: 'Return {"ok": true}',
      temperature: 0,
      responseSchema: {
        type: "OBJECT",
        properties: { ok: { type: "BOOLEAN" } },
        required: ["ok"]
      }
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "API anahtarı doğrulanamadı."
    };
  }
}

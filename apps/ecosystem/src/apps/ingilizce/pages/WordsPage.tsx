import { useMemo, useState } from "react";
import { Plus, Trash2, Volume2 } from "lucide-react";
import {
  Badge,
  Button,
  DataTable,
  Input,
  Modal,
  PageHeader,
  Select,
  type DataTableColumn
} from "@malik/ui";
import { ENG_CATEGORIES } from "../data/vocabBank";
import { speakEnglish } from "../speech";
import {
  engActions,
  getAllWords,
  getWordMasteryStatus,
  useEngStore
} from "../store";
import type {
  EngCategory,
  EngCefrLevel,
  EngMasteryStatus,
  EngPos,
  EngWord
} from "../types";

type WordRow = {
  id: string;
  word: EngWord;
  en: string;
  tr: string;
  cefr: EngCefrLevel;
  category: EngCategory;
  status: EngMasteryStatus;
  reviews: number;
} & Record<string, unknown>;

const STATUS_META: Record<
  EngMasteryStatus,
  { label: string; variant: "neutral" | "accent" | "danger" | "success" }
> = {
  new: { label: "Yeni", variant: "neutral" },
  learning: { label: "Öğreniliyor", variant: "accent" },
  due: { label: "Tekrar Zamanı", variant: "danger" },
  mastered: { label: "Ustalaşıldı", variant: "success" }
};

export function WordsPage() {
  const { progress } = useEngStore();
  const allWords = useMemo(() => getAllWords(progress), [progress]);

  const [scope, setScope] = useState<"all" | EngMasteryStatus>("all");
  const [selectedWord, setSelectedWord] = useState<EngWord | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  // Add custom word form
  const [formEn, setFormEn] = useState("");
  const [formTr, setFormTr] = useState("");
  const [formIpa, setFormIpa] = useState("");
  const [formExample, setFormExample] = useState("");
  const [formPos, setFormPos] = useState<EngPos>("verb");
  const [formCefr, setFormCefr] = useState<EngCefrLevel>("B2");
  const [formCategory, setFormCategory] = useState<EngCategory>("Kişisel Listem");

  const rows = useMemo<WordRow[]>(() => {
    const now = Date.now();
    return allWords
      .map((w) => {
        const st = getWordMasteryStatus(w.id, progress, now);
        const rec = progress.cards[w.id];
        return {
          id: w.id,
          word: w,
          en: w.en,
          tr: w.tr,
          cefr: w.cefr,
          category: w.category,
          status: st,
          reviews: (rec?.correct ?? 0) + (rec?.wrong ?? 0)
        };
      })
      .filter((r) => (scope === "all" ? true : r.status === scope));
  }, [allWords, progress, scope]);

  const handleCreateWord = (e: React.FormEvent) => {
    e.preventDefault();
    const en = formEn.trim();
    const tr = formTr.trim();
    if (!en || !tr) return;
    const example =
      formExample.trim() || `I use the expression "${en}" regularly in English.`;
    const escaped = en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const cloze = example.replace(new RegExp(escaped, "i"), "____");

    engActions.addCustomWord({
      en,
      tr,
      ipa: formIpa.trim() || "/.../",
      pos: formPos,
      cefr: formCefr,
      category: formCategory,
      example,
      cloze
    });

    setFormEn("");
    setFormTr("");
    setFormIpa("");
    setFormExample("");
    setAddOpen(false);
  };

  const columns = useMemo<DataTableColumn<WordRow>[]>(
    () => [
      {
        key: "en",
        header: "Kelime",
        sortable: true,
        render: (row) => (
          <div className="eng-dt-word">
            <button
              type="button"
              className="eng-audio-btn"
              aria-label={`${row.en} dinle`}
              onClick={(e) => {
                e.stopPropagation();
                speakEnglish(row.en);
              }}
            >
              <Volume2 size={13} strokeWidth={1.85} />
            </button>
            <div className="eng-dt-copy">
              <span className="eng-dt-en">
                {row.en} <span className="eng-ipa">{row.word.ipa}</span>
              </span>
              <span className="eng-dt-tr">{row.tr}</span>
            </div>
          </div>
        )
      },
      {
        key: "category",
        header: "Kategori",
        sortable: true,
        width: "180px",
        render: (row) => <span className="eng-dt-cat">{row.category}</span>
      },
      {
        key: "cefr",
        header: "Seviye",
        align: "center",
        width: "84px",
        sortable: true,
        render: (row) => <Badge variant="neutral">{row.cefr}</Badge>
      },
      {
        key: "status",
        header: "SM-2 Durumu",
        align: "right",
        width: "145px",
        sortable: true,
        render: (row) => {
          const meta = STATUS_META[row.status];
          return (
            <Badge variant={meta.variant} dot>
              {meta.label}
            </Badge>
          );
        }
      }
    ],
    []
  );

  return (
    <div className="eng-page">
      <PageHeader
        kicker="İNGİLİZCE STÜDYOSU · SÖZLÜK"
        title="Kelime Bankası"
        description={`${allWords.length} kelime (${progress.customWords.length} kişisel) — satıra tıklayıp detayını incele veya yeni kelime ekle.`}
        actions={
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus size={14} strokeWidth={2} />}
            onClick={() => setAddOpen(true)}
          >
            Yeni Kelime Ekle
          </Button>
        }
      />

      <DataTable<WordRow>
        data={rows}
        columns={columns}
        rowKey={(row) => row.id}
        searchable
        searchPlaceholder="İngilizce veya Türkçe ara..."
        searchFilter={(row, q) => {
          const needle = q.toLowerCase();
          return `${row.en} ${row.tr} ${row.category} ${row.cefr}`
            .toLowerCase()
            .includes(needle);
        }}
        toggle={{
          value: scope,
          onChange: (v) => setScope(v as "all" | EngMasteryStatus),
          options: [
            { value: "all", label: `Tümü (${allWords.length})` },
            { value: "due", label: "Tekrar Zamanı" },
            { value: "new", label: "Yeni" },
            { value: "learning", label: "Öğreniliyor" },
            { value: "mastered", label: "Ustalaşıldı" }
          ]
        }}
        onRowClick={(row) => setSelectedWord(row.word)}
        emptyTitle="Kelime bulunamadı"
        emptyDescription="Arama veya durum filtresini temizleyip tekrar dene."
      />

      {/* Word Inspection Modal */}
      <Modal
        open={Boolean(selectedWord)}
        onClose={() => setSelectedWord(null)}
        title={selectedWord?.en ?? ""}
        maxWidth={540}
      >
        {selectedWord && (
          <div className="eng-modal-body">
            <div className="eng-modal-top">
              <div className="eng-card-badges">
                <Badge variant="accent">{selectedWord.cefr}</Badge>
                <Badge variant="neutral">{selectedWord.pos}</Badge>
                <Badge variant="neutral">{selectedWord.category}</Badge>
              </div>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Volume2 size={14} />}
                onClick={() => speakEnglish(selectedWord.en)}
              >
                Dinle
              </Button>
            </div>
            <div className="eng-modal-ipa">{selectedWord.ipa}</div>
            <div className="eng-modal-tr">{selectedWord.tr}</div>
            <div className="eng-example-box">
              <div className="eng-example-row">
                <span className="eng-example-text">“{selectedWord.example}”</span>
                <button
                  type="button"
                  className="eng-audio-btn"
                  onClick={() => speakEnglish(selectedWord.example, 0.92)}
                >
                  <Volume2 size={14} />
                </button>
              </div>
            </div>
            {selectedWord.synonyms && selectedWord.synonyms.length > 0 && (
              <div className="eng-syn-row">
                <span className="eng-syn-lbl">Eş Anlamlılar:</span>
                {selectedWord.synonyms.map((s) => (
                  <Badge key={s} variant="neutral">
                    {s}
                  </Badge>
                ))}
              </div>
            )}
            {selectedWord.note && <p className="eng-word-note">{selectedWord.note}</p>}

            <div className="eng-modal-actions">
              {selectedWord.isCustom && (
                <Button
                  size="sm"
                  variant="danger"
                  leftIcon={<Trash2 size={13} />}
                  onClick={() => {
                    engActions.deleteCustomWord(selectedWord.id);
                    setSelectedWord(null);
                  }}
                >
                  Kelimeyi Sil
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  engActions.resetWordProgress(selectedWord.id);
                  setSelectedWord(null);
                }}
              >
                SM-2 Sıfırla
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Custom Word Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Kişisel Kelime Ekle"
        maxWidth={520}
      >
        <form className="eng-add-form" onSubmit={handleCreateWord}>
          <div className="eng-form-field">
            <label className="eng-form-lbl">İngilizce Kelime / Kalıp *</label>
            <Input
              value={formEn}
              onChange={(e) => setFormEn(e.target.value)}
              placeholder="ör. mitigate, figure out, rule of thumb"
              required
            />
          </div>
          <div className="eng-form-field">
            <label className="eng-form-lbl">Türkçe Anlamı *</label>
            <Input
              value={formTr}
              onChange={(e) => setFormTr(e.target.value)}
              placeholder="ör. hafifletmek, etkisini azaltmak"
              required
            />
          </div>
          <div className="eng-form-row">
            <div className="eng-form-field">
              <label className="eng-form-lbl">Tür</label>
              <Select
                value={formPos}
                onChange={(v) => setFormPos(v as EngPos)}
                options={[
                  { value: "verb", label: "Verb (Fiil)" },
                  { value: "noun", label: "Noun (İsim)" },
                  { value: "adj", label: "Adjective (Sıfat)" },
                  { value: "adv", label: "Adverb (Zarf)" },
                  { value: "phrasal", label: "Phrasal Verb" },
                  { value: "idiom", label: "Idiom / Kalıp" }
                ]}
              />
            </div>
            <div className="eng-form-field">
              <label className="eng-form-lbl">Seviye</label>
              <Select
                value={formCefr}
                onChange={(v) => setFormCefr(v as EngCefrLevel)}
                options={[
                  { value: "B1", label: "B1" },
                  { value: "B2", label: "B2" },
                  { value: "C1", label: "C1" }
                ]}
              />
            </div>
          </div>
          <div className="eng-form-row">
            <div className="eng-form-field">
              <label className="eng-form-lbl">Kategori</label>
              <Select
                value={formCategory}
                onChange={(v) => setFormCategory(v as EngCategory)}
                options={ENG_CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            </div>
            <div className="eng-form-field">
              <label className="eng-form-lbl">IPA Telaffuz (Opsiyonel)</label>
              <Input
                value={formIpa}
                onChange={(e) => setFormIpa(e.target.value)}
                placeholder="ör. /ˈmɪt.ɪ.ɡeɪt/"
              />
            </div>
          </div>
          <div className="eng-form-field">
            <label className="eng-form-lbl">Örnek Cümle (Opsiyonel)</label>
            <Input
              value={formExample}
              onChange={(e) => setFormExample(e.target.value)}
              placeholder="İngilizce bağlam cümlesi..."
            />
          </div>
          <div className="eng-modal-actions">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              İptal
            </Button>
            <Button type="submit" variant="primary" disabled={!formEn.trim() || !formTr.trim()}>
              Kaydet ve SM-2'ye Ekle
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

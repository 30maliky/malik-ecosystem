import { useMemo, useState } from "react";
import { BookOpen, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Input,
  Modal,
  Textarea,
  Tooltip,
  useConfirm,
  useToast,
  type DataTableColumn,
  type DataTableFilterOption
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { editWordWithAi, generateVerbWithAiOnce, generateWordsWithAi, isVerbWord } from "../ai";
import { BookmarkPlusIcon, SpeakerIcon } from "../icons";
import {
  curriculum,
  farscaActions,
  getCardStage,
  getWordDisplay,
  useFarscaStore
} from "../store";
import type { CardStage, Word } from "../types";

type WordRow = Word & Record<string, unknown>;

const EDIT_PROMPT_SUGGESTIONS = [
  "Örnek cümleyi günlük Tahranca konuşması yap",
  "Okunuşunu daha sade ve anlaşılır yaz",
  "Kısa ve akılda kalıcı bir hafıza ipucu ekle",
  "Seviye ve kelime türünü daha doğru düzenle"
];

function stageBadge(stage: CardStage): { label: string; variant: "success" | "accent" | "warning" | "neutral" } {
  if (stage === "mastered") return { label: "Kalıcı", variant: "success" };
  if (stage === "consolidating") return { label: "Pekişiyor", variant: "accent" };
  if (stage === "learning") return { label: "Öğreniliyor", variant: "warning" };
  return { label: "Yeni", variant: "neutral" };
}

export function VocabPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register, curriculumVersion } = useFarscaStore();
  const { toast } = useToast();
  const confirm = useConfirm();

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [addingAi, setAddingAi] = useState(false);

  const [editingWord, setEditingWord] = useState<Word | null>(null);
  const [editPrompt, setEditPrompt] = useState("");
  const [editingAi, setEditingAi] = useState(false);

  const allWords = curriculum.words;

  const handleAiAdd = async () => {
    const query = aiInput.trim();
    if (!query || addingAi) return;
    setAddingAi(true);
    try {
      const generated = await generateWordsWithAi(query, allWords);
      const { added, skipped } = await farscaActions.addWords(generated);
      setAiInput("");
      setAddModalOpen(false);
      if (added.length > 0) {
        const preview = added
          .slice(0, 3)
          .map((w) => `${w.fa} (${w.tr})`)
          .join(" · ");
        toast({
          variant: "success",
          title:
            added.length === 1
              ? "Kelime sözlüğüne eklendi"
              : `${added.length} kelime sözlüğüne eklendi`,
          description: skipped > 0 ? `${preview} (${skipped} mevcut kelime atlandı)` : preview
        });

        // Automatically conjugate newly added verbs into Fiil Makinesi in the background
        const addedVerbs = added.filter(isVerbWord);
        for (const vWord of addedVerbs) {
          const alreadyInVerbs = curriculum.verbs.some(
            (v) => v.infinitiveFa.trim() === vWord.fa.trim()
          );
          if (!alreadyInVerbs) {
            void generateVerbWithAiOnce(vWord.fa, `${vWord.fa} (${vWord.tr})`)
              .then(async (verbData) => {
                await farscaActions.addVerb(verbData);
                toast({
                  variant: "info",
                  title: "Fiil Makinesi'ne eklendi",
                  description: `${verbData.infinitiveFa} (${verbData.meaning}) çekimleri hazır.`
                });
              })
              .catch(() => undefined);
          }
        }
      } else {
        toast({
          variant: "info",
          title: "Yeni kelime eklenmedi",
          description: "Yazdığın kelimeler zaten sözlüğünde mevcut."
        });
      }
    } catch (err) {
      toast({
        variant: "danger",
        title: "AI kelime üretemedi",
        description: err instanceof Error ? err.message : "Tekrar dene."
      });
    } finally {
      setAddingAi(false);
    }
  };

  const handleAiEditSubmit = async () => {
    if (!editingWord || !editPrompt.trim() || editingAi) return;
    setEditingAi(true);
    try {
      const next = await editWordWithAi(editingWord, editPrompt);
      await farscaActions.updateWord(editingWord.id, next);
      toast({
        variant: "success",
        title: "Kelime AI ile güncellendi",
        description: `${next.fa} — ${next.tr}`
      });
      setEditingWord(null);
      setEditPrompt("");
    } catch (err) {
      toast({
        variant: "danger",
        title: "Düzenleme başarısız",
        description: err instanceof Error ? err.message : "Tekrar dene."
      });
    } finally {
      setEditingAi(false);
    }
  };

  const handleDeleteWord = async (word: Word) => {
    const ok = await confirm({
      title: `"${word.tr}" silinsin mi?`,
      description: `${word.fa} (${word.translit}) sözlüğünden ve tekrar geçmişinden kaldırılır.`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await farscaActions.deleteWord(word.id);
    toast({ variant: "info", title: "Kelime silindi", description: `${word.fa} — ${word.tr}` });
  };

  const prioritize = async (wordId: string, label: string) => {
    await farscaActions.prioritizeCard(`word:${wordId}`);
    toast({
      variant: "info",
      title: "Önceliklendirildi",
      description: `"${label}" Alıştırmalar destesine eklendi.`
    });
  };

  const tableFilters: DataTableFilterOption<WordRow>[] = useMemo(() => {
    const mistakes = progress.mistakes || {};
    const posTypes = [
      ...new Set(allWords.map((w) => w.pos?.trim() || w.category?.trim()).filter(Boolean))
    ].sort((a, b) => a!.localeCompare(b!, "tr")) as string[];
    const levels = [...new Set(allWords.map((w) => w.level).filter(Boolean))].sort();
    return [
      {
        id: "new",
        label: "Durum: Yeni",
        predicate: (w) => getCardStage(progress, `word:${w.id}`) === "new"
      },
      {
        id: "learning",
        label: "Durum: Çalışılıyor",
        predicate: (w) => {
          const st = getCardStage(progress, `word:${w.id}`);
          return st === "learning" || st === "consolidating";
        }
      },
      {
        id: "mastered",
        label: "Durum: Kalıcı",
        predicate: (w) => getCardStage(progress, `word:${w.id}`) === "mastered"
      },
      {
        id: "weak",
        label: "Durum: Zayıf",
        predicate: (w) => (mistakes[`word:${w.id}`] ?? 0) > 0
      },
      ...levels.map((lvl) => ({
        id: `lvl:${lvl}`,
        label: `Seviye: ${lvl}`,
        predicate: (w: WordRow) => w.level === lvl
      })),
      ...posTypes.map((pos) => ({
        id: `pos:${pos}`,
        label: `Tür: ${pos}`,
        predicate: (w: WordRow) => (w.pos?.trim() || w.category?.trim()) === pos
      }))
    ];
  }, [allWords, progress, curriculumVersion]);

  const columns: DataTableColumn<WordRow>[] = [
    {
      key: "fa",
      header: "Farsça",
      width: "16%",
      sortValue: (w) => getWordDisplay(w, register).fa,
      render: (w) => (
        <span className="fa-text fa-sz-md" lang="fa">
          {getWordDisplay(w, register).fa}
        </span>
      )
    },
    {
      key: "translit",
      header: "Okunuş",
      width: "17%",
      sortable: true,
      sortValue: (w) => getWordDisplay(w, register).translit,
      render: (w) => <span className="fa-translit">{getWordDisplay(w, register).translit}</span>
    },
    {
      key: "tr",
      header: "Anlam",
      width: "25%",
      sortable: true,
      sortValue: (w) => w.tr,
      render: (w) => <span className="fa-meaning">{w.tr}</span>
    },
    {
      key: "pos",
      header: "Seviye & Tür",
      width: "18%",
      sortable: true,
      sortValue: (w) => `${w.level || ""} ${w.pos || w.category}`,
      render: (w) => {
        const typeLabel = w.pos?.trim() || w.category?.trim();
        return (
          <div className="fa-row" style={{ flexWrap: "nowrap", gap: 6, whiteSpace: "nowrap" }}>
            {w.level && <Badge variant="accent">{w.level}</Badge>}
            {typeLabel && <Badge variant="neutral">{typeLabel}</Badge>}
          </div>
        );
      }
    },
    {
      key: "stage",
      header: "Durum",
      width: "110px",
      sortable: true,
      sortValue: (w) => getCardStage(progress, `word:${w.id}`),
      render: (w) => {
        const st = stageBadge(getCardStage(progress, `word:${w.id}`));
        return (
          <Badge variant={st.variant} dot>
            {st.label}
          </Badge>
        );
      }
    },
    {
      key: "actions",
      header: "İşlem",
      align: "right",
      width: "164px",
      render: (w) => {
        const disp = getWordDisplay(w, register);
        return (
          <div className="fa-actions">
            <Tooltip content="Dinle · Tekrar tıkla: yavaş (0.75x)" placement="top">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={() => farscaActions.speakToggle(disp.fa)}
                aria-label="Dinle"
              >
                <SpeakerIcon size={15} />
              </Button>
            </Tooltip>
            <Tooltip content="Alıştırmalara önceliklendir" placement="top">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={() => void prioritize(w.id, w.tr)}
                aria-label="Önceliklendir"
              >
                <BookmarkPlusIcon size={15} />
              </Button>
            </Tooltip>
            <Tooltip content="AI ile düzenle" placement="top">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={() => {
                  setEditingWord(w);
                  setEditPrompt("");
                }}
                aria-label="AI ile düzenle"
              >
                <Sparkles size={14} strokeWidth={1.8} />
              </Button>
            </Tooltip>
            <Tooltip content="Kelimeyi sil" placement="top">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={() => void handleDeleteWord(w)}
                aria-label="Kelimeyi sil"
              >
                <Trash2 size={14} strokeWidth={1.8} />
              </Button>
            </Tooltip>
          </div>
        );
      }
    }
  ];

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      {allWords.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={22} />}
          title="Sözlüğün tertemiz, sıfırdan başlıyorsun"
          description="İlk kelimeni eklemek için tıkla; yapay zeka tüm Farsça detaylarıyla kartını oluşturup SM-2 tekrar havuzuna eklesin."
          action={
            <div className="fa-row">
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus size={14} strokeWidth={2} />}
                onClick={() => setAddModalOpen(true)}
              >
                Kelime Ekle
              </Button>
              <Button variant="secondary" size="sm" onClick={() => ctx.navigate("alphabet")}>
                Harf &amp; Yazım
              </Button>
            </div>
          }
        />
      ) : (
        <DataTable<WordRow>
          data={allWords as WordRow[]}
          columns={columns}
          rowKey={(w) => w.id}
          searchable
          searchPlaceholder="Kelime, okunuş, tür veya anlam ara..."
          searchFilter={(w, q) => {
            const hay = `${w.tr} ${w.translit} ${w.spokenTranslit || ""} ${w.fa} ${w.spokenFa || ""} ${w.category} ${w.pos || ""} ${w.level || ""} ${(w.tags || []).join(" ")}`.toLowerCase();
            return hay.includes(q.toLowerCase());
          }}
          filters={tableFilters}
          toolbarActions={[
            {
              id: "add-word",
              label: "Kelime Ekle",
              variant: "primary",
              icon: <Plus size={14} strokeWidth={2} />,
              onClick: () => setAddModalOpen(true)
            }
          ]}
          renderExpandedRow={(w) => {
            const disp = getWordDisplay(w, register);
            const exampleFa = w.example
              ? register === "spoken" && w.example.spokenFa
                ? w.example.spokenFa
                : w.example.fa
              : "";
            return (
              <div className="fa-vocab-expand">
                <div className="fa-vocab-expand-top">
                  <div className="fa-vocab-expand-copy">
                    {w.note && <p className="fa-vocab-note-text">{w.note}</p>}
                    {disp.differs && (
                      <div className="fa-diff">
                        {register === "spoken"
                          ? `Kitap Dili: ${w.fa} (${w.translit})`
                          : `Konuşma Dili: ${w.spokenFa} (${w.spokenTranslit})`}
                      </div>
                    )}
                  </div>
                  <div className="fa-letter-chips">
                    {w.letters.map((ch, i) => (
                      <span key={`${w.id}-${i}`} className="fa-text fa-letter-chip" lang="fa">
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>

                {w.example && exampleFa && (
                  <div className="fa-vocab-example-strip">
                    <div className="fa-vocab-example-meta">
                      <div className="fa-actions">
                        <Tooltip content="Dinle · Tekrar tıkla: yavaş (0.75x)" placement="top">
                          <Button
                            variant="secondary"
                            size="sm"
                            iconOnly
                            aria-label="Örnek cümleyi dinle"
                            onClick={() => farscaActions.speakToggle(exampleFa)}
                          >
                            <SpeakerIcon size={14} />
                          </Button>
                        </Tooltip>
                      </div>
                      <div className="fa-vocab-example-lines">
                        {w.example.translit && (
                          <div className="fa-translit">{w.example.translit}</div>
                        )}
                        <div className="fa-vocab-example-tr">{w.example.tr}</div>
                      </div>
                    </div>
                    <div className="fa-text fa-vocab-example-fa" lang="fa" dir="rtl">
                      {exampleFa}
                    </div>
                  </div>
                )}
              </div>
            );
          }}
          paginated
          defaultPageSize={15}
          pageSizeOptions={[10, 15, 25, 50]}
          defaultDensity="normal"
          exportFilename="farsca-sozluk.csv"
          emptyTitle="Kelime bulunamadı"
          emptyDescription="Arama metnini veya filtreyi değiştirerek tekrar dene."
        />
      )}

      <Modal
        open={addModalOpen}
        onClose={() => {
          if (!addingAi) {
            setAddModalOpen(false);
            setAiInput("");
          }
        }}
        title="Kelime Ekle"
        footer={
          <div className="fa-row" style={{ justifyContent: "flex-end", gap: 8 }}>
            <Button
              variant="secondary"
              size="sm"
              disabled={addingAi}
              onClick={() => {
                setAddModalOpen(false);
                setAiInput("");
              }}
            >
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={addingAi}
              disabled={!aiInput.trim()}
              leftIcon={<Sparkles size={14} strokeWidth={1.8} />}
              onClick={() => void handleAiAdd()}
            >
              {addingAi ? "Hazırlanıyor..." : "AI ile Ekle"}
            </Button>
          </div>
        }
      >
        <form
          className="fa-stack-sm"
          style={{ gap: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            void handleAiAdd();
          }}
        >
          <p className="fa-note" style={{ margin: 0 }}>
            Tek kelime (örn. <strong>ekmek</strong>) veya virgülle toplu liste (örn.{" "}
            <strong>su, çay, kahve</strong>) yaz; yapay zeka kitap dili, Tahranca konuşma, örnek
            cümle ve harf dökümüyle kartını oluştursun.
          </p>
          <Input
            autoFocus
            placeholder="Örn: ekmek, soğuk su, güzel..."
            value={aiInput}
            onChange={(e) => setAiInput(e.target.value)}
            disabled={addingAi}
            aria-label="Eklenecek kelime veya ifade"
          />
        </form>
      </Modal>

      <Modal
        open={Boolean(editingWord)}
        onClose={() => {
          if (!editingAi) {
            setEditingWord(null);
            setEditPrompt("");
          }
        }}
        title={editingWord ? `AI ile Düzenle · ${editingWord.tr}` : "AI ile Düzenle"}
        footer={
          <div className="fa-row" style={{ justifyContent: "flex-end", gap: 8 }}>
            <Button
              variant="secondary"
              size="sm"
              disabled={editingAi}
              onClick={() => {
                setEditingWord(null);
                setEditPrompt("");
              }}
            >
              Vazgeç
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={editingAi}
              disabled={!editPrompt.trim()}
              leftIcon={<Sparkles size={14} strokeWidth={1.8} />}
              onClick={() => void handleAiEditSubmit()}
            >
              {editingAi ? "Düzenleniyor..." : "Uygula"}
            </Button>
          </div>
        }
      >
        <div className="fa-stack-sm" style={{ gap: 12 }}>
          {editingWord && (
            <p className="fa-note" style={{ margin: 0 }}>
              <span className="fa-text" lang="fa">
                {editingWord.fa}
              </span>{" "}
              ({editingWord.translit}) — SM-2 tekrar geçmişin korunur.
            </p>
          )}
          <div className="fa-stack-sm" style={{ gap: 6 }}>
            <span className="fa-note" style={{ fontWeight: 600 }}>
              Nasıl düzenlensin?
            </span>
            <Textarea
              placeholder="Örn: Örnek cümleyi kafede sipariş verme üzerine değiştir, Tahranca konuşma halini ekle..."
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              rows={3}
              disabled={editingAi}
              aria-label="Düzenleme talimatı"
            />
          </div>
          <div className="fa-row" style={{ flexWrap: "wrap", gap: 6 }}>
            {EDIT_PROMPT_SUGGESTIONS.map((suggestion) => (
              <Button
                key={suggestion}
                variant="secondary"
                size="sm"
                disabled={editingAi}
                onClick={() => setEditPrompt(suggestion)}
              >
                {suggestion}
              </Button>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}

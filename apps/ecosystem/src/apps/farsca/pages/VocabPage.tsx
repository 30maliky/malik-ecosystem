import { useMemo } from "react";
import { BookOpen } from "lucide-react";
import {
  Card,
  Badge,
  Button,
  DataTable,
  EmptyState,
  Tooltip,
  useToast,
  type DataTableColumn,
  type DataTableFilterOption
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import {
  curriculum,
  farscaActions,
  getCardStage,
  getWordDisplay,
  useFarscaStore
} from "../store";
import { BookmarkPlusIcon, SpeakerIcon } from "../icons";
import type { CardStage, Word } from "../types";

type WordRow = Word & Record<string, unknown>;

function stageBadge(stage: CardStage): { label: string; variant: "success" | "accent" | "warning" | "neutral" } {
  if (stage === "mastered") return { label: "Kalıcı", variant: "success" };
  if (stage === "consolidating") return { label: "Pekişiyor", variant: "accent" };
  if (stage === "learning") return { label: "Öğreniliyor", variant: "warning" };
  return { label: "Yeni", variant: "neutral" };
}

export function VocabPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register, curriculumVersion } = useFarscaStore();
  const { toast } = useToast();

  const allWords = curriculum.words;

  const openLesson = (lessonId: string) => {
    farscaActions.setSelectedLesson(lessonId);
    ctx.navigate("lessons");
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
    const cats = [...new Set(allWords.map((w) => w.category).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "tr")
    );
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
      ...cats.map((cat) => ({
        id: `cat:${cat}`,
        label: `Kategori: ${cat}`,
        predicate: (w: WordRow) => w.category === cat
      }))
    ];
  }, [allWords, progress, curriculumVersion]);

  const columns: DataTableColumn<WordRow>[] = [
    {
      key: "fa",
      header: "Farsça",
      width: "128px",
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
      width: "140px",
      sortable: true,
      sortValue: (w) => getWordDisplay(w, register).translit,
      render: (w) => <span className="fa-translit">{getWordDisplay(w, register).translit}</span>
    },
    {
      key: "tr",
      header: "Anlam",
      width: "240px",
      sortable: true,
      sortValue: (w) => w.tr,
      render: (w) => <span className="fa-meaning">{w.tr}</span>
    },
    {
      key: "category",
      header: "Kategori & Tür",
      width: "180px",
      sortable: true,
      sortValue: (w) => w.category,
      render: (w) => (
        <div className="fa-row" style={{ flexWrap: "wrap", gap: 6 }}>
          {w.level && <Badge variant="accent">{w.level}</Badge>}
          <span className="fa-note">{w.category}</span>
          {w.pos && w.pos !== w.category && <Badge variant="neutral">{w.pos}</Badge>}
          {w.lessonId && (
            <Button variant="secondary" size="sm" onClick={() => openLesson(w.lessonId!)}>
              D{w.lessonId.replace("ders-", "")}
            </Button>
          )}
        </div>
      )
    },
    {
      key: "stage",
      header: "Durum",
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
      width: "148px",
      render: (w) => {
        const disp = getWordDisplay(w, register);
        return (
          <div className="fa-actions">
            <Tooltip content="Dinle" placement="top">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={() => farscaActions.speak(disp.fa)}
                aria-label="Dinle"
              >
                <SpeakerIcon size={15} />
              </Button>
            </Tooltip>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => farscaActions.speak(disp.fa, 0.72)}
            >
              0.75x
            </Button>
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
          </div>
        );
      }
    }
  ];

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <Card
        variant="header"
        kicker="BAĞIMSIZ SÖZLÜK"
        title="Farsça Kelime Hazinesi"
        description="Derslerden bağımsız kişisel Farsça sözlüğün — öğrendiğin kelimeler bulut veritabanına eklendikçe burada otomatik görünür."
        badges={<Badge variant="neutral">{allWords.length} kelime</Badge>}
      />

      {allWords.length === 0 ? (
        <EmptyState
          icon={<BookOpen size={22} />}
          title="Sözlüğün henüz boş"
          description="Önce Ders 1 ile 32 harfin tamamını pekiştir; yeni kelime eklemek istediğinde öğretmenine söylemen yeterli, bulut veritabanından anında buraya gelir."
          action={
            <div className="fa-row">
              <Button variant="primary" size="sm" onClick={() => ctx.navigate("lessons")}>
                Ders 1 · Fars Alfabesi
              </Button>
              <Button variant="secondary" size="sm" onClick={() => ctx.navigate("alphabet")}>
                Harf &amp; Yazım Stüdyosu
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
          searchPlaceholder="Kelime, okunuş, kategori veya etiket ara..."
          searchFilter={(w, q) => {
            const hay = `${w.tr} ${w.translit} ${w.spokenTranslit || ""} ${w.fa} ${w.spokenFa || ""} ${w.category} ${w.pos || ""} ${w.level || ""} ${(w.tags || []).join(" ")}`.toLowerCase();
            return hay.includes(q.toLowerCase());
          }}
          filters={tableFilters}
          renderExpandedRow={(w) => {
            const disp = getWordDisplay(w, register);
            return (
              <div className="fa-row-between">
                <div className="fa-stack-sm">
                  {w.note && (
                    <p className="fa-note">
                      <strong className="fa-meaning">Not:</strong> {w.note}
                    </p>
                  )}
                  {disp.differs && (
                    <div className="fa-diff">
                      {register === "spoken"
                        ? `Kitap Dili: ${w.fa} (${w.translit})`
                        : `Konuşma Dili: ${w.spokenFa} (${w.spokenTranslit})`}
                    </div>
                  )}
                  {w.example && (
                    <div className="fa-note">
                      <strong className="fa-meaning">Örnek:</strong>{" "}
                      <span className="fa-text" lang="fa" dir="rtl">
                        {register === "spoken" && w.example.spokenFa ? w.example.spokenFa : w.example.fa}
                      </span>{" "}
                      — {w.example.tr}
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
    </div>
  );
}

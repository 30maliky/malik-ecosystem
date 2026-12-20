import { useMemo } from "react";
import {
  Card,
  Badge,
  Button,
  DataTable,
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
  const { progress, register } = useFarscaStore();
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
    const cats = [...new Set(allWords.map((w) => w.category))].sort((a, b) =>
      a.localeCompare(b, "tr")
    );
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
      ...cats.map((cat) => ({
        id: `cat:${cat}`,
        label: `Kategori: ${cat}`,
        predicate: (w: WordRow) => w.category === cat
      }))
    ];
  }, [allWords, progress]);

  const columns: DataTableColumn<WordRow>[] = [
    {
      key: "fa",
      header: "Farsça",
      width: "120px",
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
      width: "136px",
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
      key: "lesson",
      header: "Kaynak",
      width: "148px",
      sortable: true,
      sortValue: (w) => w.lessonId,
      render: (w) => (
        <div className="fa-row">
          <Button variant="secondary" size="sm" onClick={() => openLesson(w.lessonId)}>
            D{w.lessonId.replace("ders-", "")}
          </Button>
          <span className="fa-note">{w.category}</span>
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
        kicker="SÖZLÜK"
        title="Farsça Kelime Hazinesi"
        description="Kelimeleri ara, filtrele, dinle ve detay notları için satırları genişlet."
        badges={<Badge variant="neutral">{allWords.length} kelime</Badge>}
      />

      <DataTable<WordRow>
        data={allWords as WordRow[]}
        columns={columns}
        rowKey={(w) => w.id}
        searchable
        searchPlaceholder="Kelime, okunuş veya Farsça ara..."
        searchFilter={(w, q) => {
          const hay = `${w.tr} ${w.translit} ${w.spokenTranslit || ""} ${w.fa} ${w.spokenFa || ""} ${w.category} ders ${w.lessonId.replace("ders-", "")}`.toLowerCase();
          return hay.includes(q.toLowerCase());
        }}
        filters={tableFilters}
        renderExpandedRow={(w) => {
          const disp = getWordDisplay(w, register);
          return (
            <div className="fa-row-between">
              <div className="fa-stack-sm">
                <p className="fa-note">
                  <strong className="fa-meaning">Not:</strong> {w.note}
                </p>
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
    </div>
  );
}

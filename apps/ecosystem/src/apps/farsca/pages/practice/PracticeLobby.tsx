import {
  AlertTriangle,
  BookOpen,
  Ear,
  Layers,
  Link2,
  PenTool,
  Puzzle,
  Search,
  Sparkles
} from "lucide-react";
import { Badge, Button, Card, Progress, SegmentedControl, Select, Tabs } from "@malik/ui";
import { FarscaPanel } from "../../FarscaPanel";
import { ArrowRightIcon } from "../../icons";
import type { SrsDirection } from "../../types";
import type { LessonDeck } from "./logic";
import type { QuizMode } from "./types";

export interface PracticeLobbyProps {
  tab: "cards" | "games";
  onTabChange: (tab: "cards" | "games") => void;
  srsDirection: SrsDirection;
  onSrsDirectionChange: (dir: SrsDirection) => void;
  quizScope: string;
  onQuizScopeChange: (scope: string) => void;
  scopeOptions: Array<{ value: string; label: string }>;
  quizLength: number;
  onQuizLengthChange: (len: number) => void;
  dueCount: number;
  masteredCount: number;
  accuracy: number;
  weakCount: number;
  wordCount: number;
  letterCount: number;
  allCardsCount: number;
  scopedWordsCount: number;
  lessonDecks: LessonDeck[];
  onLaunchDeck: (filter: string) => void;
  onStartQuiz: (mode: QuizMode) => void;
}

interface QuizCardDef {
  mode: QuizMode;
  title: string;
  desc: string;
  tag: string;
  tagVariant?: "accent" | "warning" | "danger" | "neutral";
  icon: React.ReactNode;
  danger?: boolean;
}

/**
 * Sade, odaklı ve profesyonel Alıştırmalar merkezi:
 * - Tek birincil aksiyon (Tekrara Başla) + 3 sakin metrik
 * - Yalnızca aktif ve anlamlı desteler & testler (ölü/pasif kart kalabalığı yok)
 */
export function PracticeLobby({
  tab,
  onTabChange,
  srsDirection,
  onSrsDirectionChange,
  quizScope,
  onQuizScopeChange,
  scopeOptions,
  quizLength,
  onQuizLengthChange,
  dueCount,
  masteredCount,
  accuracy,
  weakCount,
  wordCount,
  letterCount,
  allCardsCount,
  scopedWordsCount,
  lessonDecks,
  onLaunchDeck,
  onStartQuiz
}: PracticeLobbyProps) {
  const hasWords = wordCount > 0;
  const showScopeSelect = hasWords && scopeOptions.length > 2;

  const activeQuizzes: QuizCardDef[] = [
    {
      mode: "letterForms",
      title: "Harf Formu Tanıma",
      desc: "Başta, ortada veya sonda yazılmış Farsça harfin adını ve sesini hızlıca seç.",
      tag: `${letterCount} harf`,
      tagVariant: "accent",
      icon: <PenTool size={16} strokeWidth={1.75} />
    },
    {
      mode: "letterJoin",
      title: "Birleşir mi · Birleşmez mi?",
      desc: "Sola birleşmeyen Altın 7 harfi ve iki yandan birleşenleri refleks haline getir.",
      tag: "Altın 7",
      tagVariant: "warning",
      icon: <Link2 size={16} strokeWidth={1.75} />
    },
    {
      mode: "reading",
      title: hasWords ? "Okuma & Anlam Testi" : "Harf Okuma Testi",
      desc: hasWords
        ? `Farsça kelimeyi oku, doğru Türkçe anlamını ve okunuşunu seç (${scopedWordsCount} kelime).`
        : "Farsça harfi gör, doğru adını ve okunuşunu hızlıca eşleştir.",
      tag: "1–4 tuşları",
      tagVariant: "neutral",
      icon: <BookOpen size={16} strokeWidth={1.75} />
    },
    {
      mode: "listening",
      title: "Kulak Eğitimi",
      desc: hasWords
        ? "Yazı gizli — sadece İran Farsçası telaffuzu dinleyerek doğru kelimeyi bul."
        : "Yazı gizli — sadece İran Farsçası telaffuzu dinleyerek doğru harfi yakala.",
      tag: "Sesli",
      tagVariant: "warning",
      icon: <Ear size={16} strokeWidth={1.75} />
    }
  ];

  if (hasWords) {
    activeQuizzes.push(
      {
        mode: "builder",
        title: "Kelime & Cümle İnşa",
        desc: "Dağınık harf ve kelime kartlarını sağdan sola dizerek doğru yazımı kur.",
        tag: "Klavyesiz",
        tagVariant: "accent",
        icon: <Puzzle size={16} strokeWidth={1.75} />
      },
      {
        mode: "detective",
        title: "Harf Dedektifi",
        desc: "Birleşik yazılmış Farsça kelimenin hangi harflerden oluştuğunu çözümle.",
        tag: "Analiz",
        tagVariant: "neutral",
        icon: <Search size={16} strokeWidth={1.75} />
      },
      {
        mode: "dictation",
        title: "Sesli Dikte",
        desc: "Anlam gizli — sadece dinleyerek duyduğun kelimenin harflerini sıraya diz.",
        tag: "Dikte",
        tagVariant: "accent",
        icon: <Sparkles size={16} strokeWidth={1.75} />
      }
    );
  }

  if (weakCount > 0) {
    activeQuizzes.push({
      mode: "weakness",
      title: "Zayıf Nokta Telafisi",
      desc: `Hata yaptığın ${weakCount} kayda odaklanan kişisel tekrar testi.`,
      tag: `${weakCount} kayıt`,
      tagVariant: "danger",
      icon: <AlertTriangle size={16} strokeWidth={1.75} />,
      danger: true
    });
  }

  const quickDecks: Array<{
    id: string;
    title: string;
    desc: string;
    count: number;
    tone?: "accent" | "danger";
  }> = [
    {
      id: "due",
      title: "Bugünün Tekrarları",
      desc: "SM-2 algoritmasının şimdi tekrar etmeni önerdiği kartlar",
      count: dueCount,
      tone: dueCount > 0 ? "accent" : undefined
    },
    {
      id: "letters",
      title: "32 Harf Destesi",
      desc: "Fars alfabesi ses, 4 form ve birleşme kuralları",
      count: letterCount
    },
    ...(hasWords
      ? [
          {
            id: "words",
            title: "Bağımsız Sözlük",
            desc: "Kişisel kelime hazinendeki tüm kelimeler",
            count: wordCount
          }
        ]
      : []),
    ...(weakCount > 0
      ? [
          {
            id: "weak",
            title: "Zayıf Noktalar",
            desc: "Yanlış cevapladığın kartlara odaklı telafi",
            count: weakCount,
            tone: "danger" as const
          }
        ]
      : [])
  ];

  return (
    <div className="fa-pr-shell">
      {/* 1. Sade & Odaklı Üst Kart (yalnızca durum rozetleri — çift yığın yok) */}
      <Card
        variant="header"
        kicker="ALIŞTIRMALAR · SM-2"
        title="Çalışma & Test Merkezi"
        description={
          dueCount > 0
            ? `${dueCount} kart bugün tekrar bekliyor.`
            : "Bugünün tüm tekrarları tamamlandı; dilediğin teste geçebilirsin."
        }
        badges={
          <>
            <Badge variant={dueCount > 0 ? "accent" : "success"} dot>
              {dueCount > 0 ? `${dueCount} bekliyor` : "Güncel"}
            </Badge>
            <Badge variant="neutral">{masteredCount} kalıcı</Badge>
            <Badge variant="neutral">%{accuracy} doğruluk</Badge>
          </>
        }
      />

      {/* 2. Tek Satır Sade Mod & Ayar Çubuğu */}
      <div className="fa-pr-bar">
        <Tabs
          value={tab}
          onChange={(v) => onTabChange(v as "cards" | "games")}
          items={[
            { id: "cards", label: "Kart Tekrarı (SM-2)" },
            { id: "games", label: "Hızlı Testler" }
          ]}
        />

        {tab === "cards" && hasWords && (
          <SegmentedControl
            value={srsDirection}
            onChange={(v) => onSrsDirectionChange(v as SrsDirection)}
            options={[
              { value: "fa-tr", label: "Farsça → TR" },
              { value: "tr-fa", label: "TR → Farsça" },
              { value: "mixed", label: "Karışık" }
            ]}
          />
        )}

        {tab === "games" && (
          <div className="fa-pr-controls">
            {showScopeSelect && (
              <div style={{ width: "min(220px, 100%)" }}>
                <Select value={quizScope} onChange={onQuizScopeChange} options={scopeOptions} />
              </div>
            )}
            <SegmentedControl
              value={String(quizLength)}
              onChange={(v) => onQuizLengthChange(Number(v))}
              options={[
                { value: "5", label: "5 soru" },
                { value: "8", label: "8 soru" },
                { value: "12", label: "12 soru" }
              ]}
            />
          </div>
        )}
      </div>

      {/* 3. İçerik Alanı */}
      {tab === "cards" ? (
        <div className="fa-stack">
          <FarscaPanel
            title="Çalışma Desteleri"
            description="Bir deste seçtiğinde aralıklı tekrar (SM-2) oturumu hemen başlar"
            action={
              <Button variant="secondary" size="sm" onClick={() => onLaunchDeck("all")}>
                Tüm Kartlar ({allCardsCount})
              </Button>
            }
            noPadding
          >
            <div className="fa-pr-list">
              {quickDecks.map((deck) => (
                <button
                  key={deck.id}
                  type="button"
                  className="fa-pr-row"
                  disabled={deck.count === 0}
                  onClick={() => deck.count > 0 && onLaunchDeck(deck.id)}
                >
                  <span className="fa-pr-row-icon" aria-hidden="true">
                    <Layers size={15} strokeWidth={1.75} />
                  </span>
                  <div className="fa-pr-row-copy">
                    <span className="fa-pr-row-title">{deck.title}</span>
                    <span className="fa-pr-row-desc">{deck.desc}</span>
                  </div>
                  <span
                    className={`fa-pr-row-count${deck.tone === "accent" ? " is-accent" : deck.tone === "danger" ? " is-danger" : ""}`}
                  >
                    {deck.count} kart
                  </span>
                  <ArrowRightIcon size={14} />
                </button>
              ))}
            </div>
          </FarscaPanel>

          {lessonDecks.length > 0 && (
            <FarscaPanel
              title="Ders İlerlemesi"
              description="Ders bazlı kart tekrar durumu"
              noPadding
            >
              <div className="fa-dash-lesson-list">
                {lessonDecks
                  .slice()
                  .reverse()
                  .map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      className="fa-dash-lesson-row"
                      onClick={() => onLaunchDeck(`lesson:${d.id}`)}
                    >
                      <Badge variant="neutral">D{d.number}</Badge>
                      <div className="fa-lesson-item-copy">
                        <span className="fa-dash-lesson-title">{d.title}</span>
                        <span className="fa-note">
                          {d.total} kart · {d.due > 0 ? `${d.due} bekliyor` : "Tamamlandı"}
                        </span>
                      </div>
                      <Progress value={d.pct} size="sm" showValue={false} />
                      <span className="fa-dash-lesson-pct">%{d.pct}</span>
                    </button>
                  ))}
              </div>
            </FarscaPanel>
          )}
        </div>
      ) : (
        <div className="fa-stack">
          <div className="fa-pr-quiz-grid">
            {activeQuizzes.map((q) => (
              <button
                key={q.mode}
                type="button"
                className={`fa-pr-quiz-card${q.danger ? " is-danger" : ""}`}
                onClick={() => onStartQuiz(q.mode)}
              >
                <div className="fa-pr-quiz-head">
                  <span className="fa-pr-quiz-icon" aria-hidden="true">
                    {q.icon}
                  </span>
                  <Badge variant={q.tagVariant ?? "neutral"}>{q.tag}</Badge>
                </div>
                <div className="fa-pr-quiz-body">
                  <div className="fa-pr-quiz-title">{q.title}</div>
                  <p className="fa-pr-quiz-desc">{q.desc}</p>
                </div>
                <div className="fa-pr-quiz-foot">
                  <span>{quizLength} soruluk oturum</span>
                  <ArrowRightIcon size={13} />
                </div>
              </button>
            ))}
          </div>

          {!hasWords && (
            <div className="fa-pr-footnote">
              Sözlüğe kelime eklendikçe <strong>Kelime &amp; Cümle İnşa</strong>,{" "}
              <strong>Harf Dedektifi</strong> ve <strong>Sesli Dikte</strong> modları burada
              otomatik olarak açılır.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

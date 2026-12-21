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

/** Pratik sayfası ana lobisi: Akıllı Kart desteleri + Etkileşimli Test kartları. */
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
  return (
    <>
      <Card
        variant="header"
        kicker="ALIŞTIRMALAR · SM-2"
        title="Tekrar & Test Merkezi"
        description={`${dueCount} kart tekrar bekliyor · ${masteredCount} kalıcı · %${accuracy} doğruluk`}
        badges={
          <Badge variant={dueCount > 0 ? "accent" : "success"} dot>
            {dueCount > 0 ? `${dueCount} bekliyor` : "Tamamlandı"}
          </Badge>
        }
        actions={
          <Button
            variant="primary"
            size="md"
            rightIcon={<ArrowRightIcon size={14} />}
            onClick={() => onLaunchDeck("due")}
          >
            Tekrara Başla
          </Button>
        }
      />

      <div className="fa-toolbar">
        <Tabs
          value={tab}
          onChange={(v) => onTabChange(v as "cards" | "games")}
          items={[
            { id: "cards", label: "Akıllı Kartlar" },
            { id: "games", label: "Etkileşimli Testler" }
          ]}
        />

        {tab === "cards" ? (
          <SegmentedControl
            value={srsDirection}
            onChange={(v) => onSrsDirectionChange(v as SrsDirection)}
            options={[
              { value: "fa-tr", label: "Farsça → TR" },
              { value: "tr-fa", label: "TR → Farsça" },
              { value: "mixed", label: "Karışık" }
            ]}
          />
        ) : (
          <div className="fa-toolbar-group">
            <div style={{ width: "min(240px, 100%)", flex: "1 1 180px" }}>
              <Select value={quizScope} onChange={onQuizScopeChange} options={scopeOptions} />
            </div>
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

      {tab === "cards" ? (
        <>
          <div className="fa-deck-strip">
            <button type="button" className="fa-deck-cell" onClick={() => onLaunchDeck("due")}>
              <div className="fa-deck-cell-head">
                <span className="fa-action-card-title">Tekrar Zamanı</span>
                <span className="fa-deck-count is-accent">{dueCount}</span>
              </div>
              <div className="fa-action-card-desc">Bugün tekrar etmen gerekenler</div>
            </button>

            <button type="button" className="fa-deck-cell" onClick={() => onLaunchDeck("weak")}>
              <div className="fa-deck-cell-head">
                <span className="fa-action-card-title">Zayıf Noktalar</span>
                <span className={`fa-deck-count${weakCount > 0 ? " is-danger" : ""}`}>
                  {weakCount}
                </span>
              </div>
              <div className="fa-action-card-desc">Hata yaptığın kartlara odaklan</div>
            </button>

            <button type="button" className="fa-deck-cell" onClick={() => onLaunchDeck("words")}>
              <div className="fa-deck-cell-head">
                <span className="fa-action-card-title">Tüm Kelimeler</span>
                <span className="fa-deck-count">{wordCount}</span>
              </div>
              <div className="fa-action-card-desc">Sadece kelime hazinesi pratiği</div>
            </button>

            <button type="button" className="fa-deck-cell" onClick={() => onLaunchDeck("letters")}>
              <div className="fa-deck-cell-head">
                <span className="fa-action-card-title">Tüm Harfler</span>
                <span className="fa-deck-count">{letterCount}</span>
              </div>
              <div className="fa-action-card-desc">Alfabe ses ve form tekrarı</div>
            </button>
          </div>

          <FarscaPanel
            title={`Derslere Göre Desteler (${lessonDecks.length})`}
            description="İstediğin dersin kartlarını tek tıkla çalış"
            action={
              <Button variant="secondary" size="sm" onClick={() => onLaunchDeck("all")}>
                Tüm Kartlar ({allCardsCount})
              </Button>
            }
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
        </>
      ) : (
        <div className="fa-quiz-grid">
          <button type="button" className="fa-quiz-card" onClick={() => onStartQuiz("builder")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">01</span>
              <Badge variant="accent">Klavyesiz</Badge>
            </div>
            <div>
              <div className="fa-action-card-title">Kelime & Cümle İnşa Et</div>
              <div className="fa-action-card-desc">
                Dağınık harf ve kelime kartlarını sağdan sola sıraya dizerek kelime ve cümle kur.
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card" onClick={() => onStartQuiz("reading")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">02</span>
              <span className="fa-kbd">1–4</span>
            </div>
            <div>
              <div className="fa-action-card-title">Okuma & Anlam Testi</div>
              <div className="fa-action-card-desc">
                Farsça kelimeyi oku, doğru Türkçe anlamını ve okunuşunu hızlıca seç (
                {scopedWordsCount} kelime).
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card" onClick={() => onStartQuiz("listening")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">03</span>
              <Badge variant="warning">Yazı Gizli</Badge>
            </div>
            <div>
              <div className="fa-action-card-title">Kulak Eğitimi (Dinle & Bul)</div>
              <div className="fa-action-card-desc">
                Ekranda yazı yok! Sadece İran Farsçası telaffuzu dinleyerek doğru kelimeyi yakala.
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card" onClick={() => onStartQuiz("detective")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">04</span>
              <span className="fa-kbd">1–4</span>
            </div>
            <div>
              <div className="fa-action-card-title">Harf Dedektifi</div>
              <div className="fa-action-card-desc">
                Birleşik yazılmış Farsça kelimenin hangi harflerden oluştuğunu analiz et.
              </div>
            </div>
          </button>

          <button type="button" className="fa-quiz-card" onClick={() => onStartQuiz("dictation")}>
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">05</span>
              <Badge variant="accent">Dikte</Badge>
            </div>
            <div>
              <div className="fa-action-card-title">Dinle & Harfleri Diz</div>
              <div className="fa-action-card-desc">
                Anlam gizli! Sadece İran Farsçası sesi dinleyerek duyduğun kelimenin harflerini diz.
              </div>
            </div>
          </button>

          <button
            type="button"
            className="fa-quiz-card is-danger"
            onClick={() => onStartQuiz("weakness")}
          >
            <div className="fa-quiz-card-top">
              <span className="fa-quiz-num">06</span>
              <Badge variant={weakCount > 0 ? "danger" : "neutral"}>{weakCount} kayıt</Badge>
            </div>
            <div>
              <div className="fa-action-card-title">Zayıf Nokta Antrenmanı</div>
              <div className="fa-action-card-desc">
                {weakCount > 0
                  ? `Hata yaptığın ${weakCount} kayda odaklanan kişisel telafi testi.`
                  : "Hata yaptığın kelimeler biriktikçe buraya özel sorular gelir."}
              </div>
            </div>
          </button>
        </div>
      )}
    </>
  );
}

import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Progress,
  Scroll,
  Tooltip
} from "@malik/ui";
import { FarscaCard } from "../FarscaCard";
import type { AppRuntimeContext } from "../../../core/types";
import {
  curriculum,
  farscaActions,
  getAllStudyCards,
  getCardStage,
  getWeakItems,
  getWordDisplay,
  isCardDue,
  useFarscaStore
} from "../store";
import { ArrowRightIcon, RefreshIcon, SpeakerIcon } from "../icons";

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function DashboardPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register } = useFarscaStore();
  const [wotdOffset, setWotdOffset] = useState(0);

  const allCards = useMemo(() => getAllStudyCards(register), [register]);
  const dueCount = useMemo(
    () => allCards.filter((c) => isCardDue(progress, c.cardId)).length,
    [allCards, progress]
  );
  const weakItems = useMemo(() => getWeakItems(progress, register), [progress, register]);

  const accuracy =
    progress.stats.totalReviews > 0
      ? Math.round((progress.stats.correctReviews / progress.stats.totalReviews) * 100)
      : 100;

  const stages = useMemo(() => {
    const counts = { new: 0, learning: 0, consolidating: 0, mastered: 0 };
    for (const c of allCards) {
      counts[getCardStage(progress, c.cardId)] += 1;
    }
    return counts;
  }, [allCards, progress]);

  const totalCards = Math.max(1, allCards.length);
  const overallPct = Math.round(
    ((stages.mastered + stages.consolidating * 0.65 + stages.learning * 0.3) / totalCards) * 100
  );

  const ringRadius = 23;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (overallPct / 100) * ringCirc;

  const wotd = useMemo(() => {
    const words = curriculum.words;
    if (!words.length) return null;
    const key = todayKey();
    let hash = 0;
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    return words[(hash + wotdOffset) % words.length] ?? null;
  }, [wotdOffset]);

  const wotdDisp = wotd ? getWordDisplay(wotd, register) : null;

  const lessonStats = useMemo(
    () =>
      curriculum.lessons.map((l) => {
        const lCards = allCards.filter((c) => c.lessonId === l.id);
        const studied = lCards.filter((c) => getCardStage(progress, c.cardId) !== "new").length;
        const mastered = lCards.filter((c) => getCardStage(progress, c.cardId) === "mastered").length;
        const pct = lCards.length
          ? Math.round(((studied * 0.5 + mastered * 0.5) / lCards.length) * 100)
          : 0;
        return { ...l, cardCount: lCards.length, studied, pct };
      }),
    [allCards, progress]
  );

  const openLesson = (lessonId: string) => {
    farscaActions.setSelectedLesson(lessonId);
    ctx.navigate("lessons");
  };

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      {/* Band 1: Calm Hero Strip */}
      <section className="fa-dash-hero" aria-label="Farsça öğrenme durumu">
        <div className="fa-dash-hero-left">
          <div className="fa-ring-wrap" aria-label={`Genel hakimiyet %${overallPct}`}>
            <svg width="56" height="56" className="fa-ring-svg">
              <circle cx="28" cy="28" r={ringRadius} strokeWidth="4.5" className="fa-ring-track" />
              <circle
                cx="28"
                cy="28"
                r={ringRadius}
                strokeWidth="4.5"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringOffset}
                className="fa-ring-fill"
              />
            </svg>
            <span className="fa-ring-pct">%{overallPct}</span>
          </div>

          <div className="fa-dash-hero-copy">
            <h1 className="fa-dash-title">
              {dueCount > 0 ? `${dueCount} kart tekrar bekliyor` : "Bugünün tekrarları tamamlandı"}
            </h1>
            <p className="fa-dash-sub">
              {curriculum.lessons.length} ders · {curriculum.letters.length}/32 harf ·{" "}
              {curriculum.words.length} kelime
            </p>
          </div>
        </div>

        <div className="fa-dash-hero-right">
          <div className="fa-dash-capsule" aria-label="Özet istatistikler">
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Kalıcı</span>
              <span className="fa-dash-cap-val is-accent">{stages.mastered}</span>
            </div>
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Doğruluk</span>
              <span className="fa-dash-cap-val is-ok">%{accuracy}</span>
            </div>
            <div className="fa-dash-cap-cell">
              <span className="fa-dash-cap-lbl">Tekrar</span>
              <span className="fa-dash-cap-val">{progress.stats.totalReviews}</span>
            </div>
          </div>

          <Button
            variant="primary"
            rightIcon={<ArrowRightIcon size={14} />}
            onClick={() => ctx.navigate("srs")}
          >
            {dueCount > 0 ? "Tekrara Başla" : "Alıştırmalar"}
          </Button>
        </div>
      </section>

      {/* Band 2: Equal-Height 2-Column Workspace (Zero Empty Gaps) */}
      <div className="fa-grid-12 fa-grid-stretch">
        {wotd && wotdDisp && (
          <FarscaCard
            className="fa-col-5"
            title="Günün Kelimesi"
            action={
              <div className="fa-actions">
                <Tooltip content="Başka kelime" placement="top">
                  <Button
                    variant="secondary"
                    size="sm"
                    iconOnly
                    onClick={() => setWotdOffset((v) => v + 1)}
                    aria-label="Başka kelime"
                  >
                    <RefreshIcon size={14} />
                  </Button>
                </Tooltip>
                <Tooltip content="Dinle" placement="top">
                  <Button
                    variant="secondary"
                    size="sm"
                    iconOnly
                    onClick={() => farscaActions.speak(wotdDisp.fa)}
                    aria-label="Dinle"
                  >
                    <SpeakerIcon size={15} />
                  </Button>
                </Tooltip>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => farscaActions.speak(wotdDisp.fa, 0.72)}
                >
                  0.75x
                </Button>
              </div>
            }
          >
            <div key={wotd.id} className="fa-wotd-stage">
              <div className="fa-wotd-center">
                <span className="fa-text fa-sz-hero" lang="fa">
                  {wotdDisp.fa}
                </span>
                <div className="fa-translit">{wotdDisp.translit}</div>
                <div className="fa-wotd-title">{wotd.tr}</div>
                {wotdDisp.differs && (
                  <div className="fa-diff">
                    {register === "spoken"
                      ? `Kitap: ${wotd.translit}`
                      : `Konuşma: ${wotd.spokenTranslit}`}
                  </div>
                )}
              </div>

              <div className="fa-wotd-footer">
                <div className="fa-letter-chips">
                  {wotd.letters.map((ch, idx) => (
                    <span key={`${ch}-${idx}`} className="fa-text fa-letter-chip" lang="fa">
                      {ch}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  className="fa-link-btn"
                  onClick={() => openLesson(wotd.lessonId)}
                >
                  Ders {wotd.lessonId.replace("ders-", "")} <ArrowRightIcon size={12} />
                </button>
              </div>
            </div>
          </FarscaCard>
        )}

        <FarscaCard
          className={wotd ? "fa-col-7" : "fa-col-12"}
          title="Ders İlerlemesi"
          description={`${allCards.length} toplam kart · Ders bazlı hakimiyet`}
          noPadding
        >
          <div className="fa-mem-rail" aria-label="Hafıza dağılımı">
            <div
              className="fa-mem-seg-mastered"
              style={{ width: `${(stages.mastered / totalCards) * 100}%` }}
            />
            <div
              className="fa-mem-seg-consolidating"
              style={{ width: `${(stages.consolidating / totalCards) * 100}%` }}
            />
            <div
              className="fa-mem-seg-learning"
              style={{ width: `${(stages.learning / totalCards) * 100}%` }}
            />
          </div>

          <div className="fa-mem-legend-bar" aria-label="Renk açıklamaları">
            <span className="fa-mem-legend-item">
              <span className="fa-dot is-ok" />
              Kalıcı <strong>{stages.mastered}</strong>
            </span>
            <span className="fa-mem-legend-item">
              <span className="fa-dot is-accent" />
              Pekişiyor <strong>{stages.consolidating}</strong>
            </span>
            <span className="fa-mem-legend-item">
              <span className="fa-dot is-warn" />
              Öğreniliyor <strong>{stages.learning}</strong>
            </span>
            <span className="fa-mem-legend-item">
              <span className="fa-dot is-muted" />
              Yeni <strong>{stages.new}</strong>
            </span>
          </div>

          <Scroll className="fa-scroll-290">
            <div className="fa-dash-lesson-list">
              {lessonStats
                .slice()
                .reverse()
                .map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className="fa-dash-lesson-row"
                    onClick={() => openLesson(l.id)}
                  >
                    <span className="fa-lesson-badge">D{l.number}</span>
                    <span className="fa-dash-lesson-title">{l.title}</span>
                    <Progress value={l.pct} size="sm" />
                    <span className="fa-dash-lesson-pct">%{l.pct}</span>
                  </button>
                ))}
            </div>
          </Scroll>
        </FarscaCard>
      </div>

      {/* Band 3: Conditional Weak Focus Strip */}
      {weakItems.length > 0 && (
        <section className="fa-weak-strip" aria-label="Öncelikli tekrar kartları">
          <div className="fa-weak-chips">
            <Badge variant="danger">{weakItems.length} zayıf nokta</Badge>
            {weakItems.slice(0, 6).map((item) => (
              <Tooltip key={item.cardId} content="Dinlemek için tıkla" placement="top">
                <button
                  type="button"
                  className="fa-weak-chip"
                  onClick={() => farscaActions.speak(item.speakText || item.front)}
                >
                  <SpeakerIcon size={14} />
                  <span className="fa-text fa-sz-sm" lang="fa">
                    {item.front}
                  </span>
                  <span className="fa-note">{item.meaning}</span>
                </button>
              </Tooltip>
            ))}
          </div>

          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              farscaActions.queueQuizMode("weakness");
              ctx.navigate("srs");
            }}
          >
            Telafi Testi
          </Button>
        </section>
      )}
    </div>
  );
}

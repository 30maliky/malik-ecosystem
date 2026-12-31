import { useMemo, useState } from "react";
import { Button, Card, Progress, Tooltip } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { FarscaPanel } from "../FarscaPanel";
import { ArrowRightIcon, RefreshIcon, SpeakerIcon } from "../icons";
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

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function DashboardPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register, curriculumVersion } = useFarscaStore();
  const [wotdOffset, setWotdOffset] = useState(0);

  const allCards = useMemo(() => getAllStudyCards(register), [register, curriculumVersion]);
  const dueCount = useMemo(
    () => allCards.filter((c) => isCardDue(progress, c.cardId)).length,
    [allCards, progress]
  );
  const weakItems = useMemo(() => getWeakItems(progress, register), [progress, register, curriculumVersion]);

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

  const wotd = useMemo(() => {
    const words = curriculum.words;
    if (!words.length) return null;
    const key = todayKey();
    let hash = 0;
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    return words[(hash + wotdOffset) % words.length] ?? null;
  }, [wotdOffset, curriculumVersion]);

  const wotdDisp = wotd ? getWordDisplay(wotd, register) : null;

  const coreGroups = useMemo(() => {
    const calc = (type: "word" | "letter", label: string, deckKey: string) => {
      const list = allCards.filter((c) => c.type === type);
      const studied = list.filter((c) => getCardStage(progress, c.cardId) !== "new").length;
      const mastered = list.filter((c) => getCardStage(progress, c.cardId) === "mastered").length;
      const pct = list.length ? Math.round(((studied * 0.5 + mastered * 0.5) / list.length) * 100) : 0;
      return { label, deckKey, total: list.length, pct };
    };
    return [
      calc("word", "Sözlük Kelimeleri", "words"),
      calc("letter", "Alfabe (32 Harf)", "letters")
    ];
  }, [allCards, progress]);

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <Card
        variant="summary"
        progress={overallPct}
        title={dueCount > 0 ? `${dueCount} kart tekrar bekliyor` : "Bugünün tekrarları tamamlandı"}
        description={`${curriculum.words.length} kelime · ${curriculum.letters.length}/32 harf · ${curriculum.dialogues.length} diyalog`}
        metrics={[
          { label: "Kalıcı", value: stages.mastered, tone: "accent" },
          { label: "Doğruluk", value: `%${accuracy}`, tone: "success" },
          { label: "Tekrar", value: progress.stats.totalReviews }
        ]}
        onClick={() => ctx.navigate("srs")}
        tooltip={
          dueCount > 0
            ? "Tıklayınca tekrar ekranına yönlendirir"
            : "Tıklayınca alıştırmalara yönlendirir"
        }
      />

      <div className="fa-dash-workspace">
        <div className="fa-dash-left-col">
          {wotd && wotdDisp && (
            <FarscaPanel
              title="Günün Kelimesi"
              noPadding
              action={
                <div className="fa-actions">
                  <Tooltip content="Başka kelime" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      aria-label="Başka kelime göster"
                      onClick={() => setWotdOffset((o) => o + 1)}
                    >
                      <RefreshIcon size={13} />
                    </Button>
                  </Tooltip>
                  <Tooltip content="Dinle · Tekrar tıkla: yavaş (0.75x)" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      aria-label="Dinle"
                      onClick={() => farscaActions.speakToggle(wotdDisp.fa)}
                    >
                      <SpeakerIcon size={13} />
                    </Button>
                  </Tooltip>
                </div>
              }
            >
              <div className="fa-wotd-compact">
                <div className="fa-wotd-compact-word">
                  <div className="fa-text fa-wotd-script" lang="fa">
                    {wotdDisp.fa}
                  </div>
                  <div className="fa-wotd-meta">
                    <span className="fa-translit">{wotdDisp.translit}</span>
                    <span className="fa-wotd-sep" aria-hidden="true">·</span>
                    <span className="fa-wotd-meaning">{wotd.tr}</span>
                  </div>
                </div>

                <div className="fa-wotd-compact-foot">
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
                    onClick={() => ctx.navigate("vocab")}
                  >
                    Sözlük <ArrowRightIcon size={12} />
                  </button>
                </div>
              </div>
            </FarscaPanel>
          )}

          <FarscaPanel
            title="Zayıf Noktalar"
            description={
              weakItems.length > 0
                ? `${weakItems.length} kart ekstra tekrar bekliyor`
                : "Tüm kartlar dengede"
            }
            noPadding
            action={
              weakItems.length > 0 ? (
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
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => ctx.navigate("srs")}
                >
                  Alıştırmalar
                </Button>
              )
            }
          >
            {weakItems.length > 0 ? (
              <div className="fa-weak-list">
                {weakItems.slice(0, 5).map((item) => (
                  <button
                    key={item.cardId}
                    type="button"
                    className="fa-weak-row"
                    onClick={() => farscaActions.speakToggle(item.speakText || item.front)}
                  >
                    <span className="fa-text fa-weak-row-fa" lang="fa">
                      {item.front}
                    </span>
                    <span className="fa-weak-row-meaning">{item.meaning}</span>
                    <span className="fa-weak-row-speak" aria-hidden="true">
                      <SpeakerIcon size={13} />
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="fa-weak-empty">
                Şu an zorlandığın bir kart görünmüyor. Yeni kelimeler ekleyebilir veya günlük tekrarlarını sürdürebilirsin.
              </div>
            )}
          </FarscaPanel>
        </div>

        <FarscaPanel
          className="fa-dash-right-col"
          title="Hafıza Dağılımı"
          description={`${allCards.length} toplam kart · SM-2 hakimiyet durumu`}
          noPadding
        >
          <div className="fa-mem-header-wrap">
            <div className="fa-mem-rail-v2" aria-label="Hafıza dağılımı">
              {stages.mastered > 0 && (
                <div
                  className="fa-mem-seg is-mastered"
                  style={{ width: `${(stages.mastered / totalCards) * 100}%` }}
                />
              )}
              {stages.consolidating > 0 && (
                <div
                  className="fa-mem-seg is-consolidating"
                  style={{ width: `${(stages.consolidating / totalCards) * 100}%` }}
                />
              )}
              {stages.learning > 0 && (
                <div
                  className="fa-mem-seg is-learning"
                  style={{ width: `${(stages.learning / totalCards) * 100}%` }}
                />
              )}
              {stages.new > 0 && (
                <div
                  className="fa-mem-seg is-new"
                  style={{ width: `${(stages.new / totalCards) * 100}%` }}
                />
              )}
            </div>

            <div className="fa-mem-legend-v2" aria-label="Renk açıklamaları">
              <span className="fa-mem-legend-item">
                <span className="fa-stage-dot is-mastered" />
                Kalıcı <strong>{stages.mastered}</strong>
              </span>
              <span className="fa-mem-legend-item">
                <span className="fa-stage-dot is-consolidating" />
                Pekişiyor <strong>{stages.consolidating}</strong>
              </span>
              <span className="fa-mem-legend-item">
                <span className="fa-stage-dot is-learning" />
                Öğreniliyor <strong>{stages.learning}</strong>
              </span>
              <span className="fa-mem-legend-item">
                <span className="fa-stage-dot is-new" />
                Yeni <strong>{stages.new}</strong>
              </span>
            </div>
          </div>

          <div className="fa-dash-lesson-list">
            {coreGroups.map((g) => (
              <button
                key={g.deckKey}
                type="button"
                className="fa-dash-lesson-row"
                disabled={g.total === 0}
                onClick={() => {
                  farscaActions.queueSrsDeck(g.deckKey);
                  ctx.navigate("srs");
                }}
              >
                <span className="fa-lesson-badge">{g.total}</span>
                <span className="fa-dash-lesson-title">{g.label}</span>
                <Progress
                  value={g.pct}
                  size="sm"
                  showValue={false}
                  variant={g.pct >= 80 ? "success" : "accent"}
                />
                <span className="fa-dash-lesson-pct">%{g.pct}</span>
              </button>
            ))}
          </div>
        </FarscaPanel>
      </div>
    </div>
  );
}

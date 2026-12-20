import { Fragment, useMemo, type ReactNode } from "react";
import {
  Badge,
  Button,
  Card,
  Tooltip
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import {
  curriculum,
  farscaActions,
  getSentenceDisplay,
  getWordDisplay,
  useFarscaStore
} from "../store";
import { ArrowLeftIcon, ArrowRightIcon, SpeakerIcon } from "../icons";

/**
 * Renders mixed Turkish + Persian grammar text with crisp Vazirmatn inline Persian spans
 * and clean callout extraction for "Örnek:" / "Önemli istisna:" / "Dikkat:" notes.
 */
function renderInlinePersian(text: string): ReactNode[] {
  // Match Persian script runs (including ZWNJ \u200C and Arabic punctuation)
  const parts = text.split(/([\u0600-\u06FF\u200C]+(?:\s+[\u0600-\u06FF\u200C]+)*)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/[\u0600-\u06FF]/.test(part)) {
      return (
        <span key={idx} className="fa-text fa-ed-inline-fa" lang="fa" dir="rtl">
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function splitGrammarBody(body: string): { main: string; calloutLabel?: string; calloutText?: string } {
  const match = body.match(/\s*(Önemli istisna|Örnekler|Örnek|Dikkat|Not|İpucu):\s*(.+)$/i);
  if (!match || match.index === undefined || match.index < 12) {
    return { main: body };
  }
  return {
    main: body.slice(0, match.index).trim(),
    calloutLabel: match[1],
    calloutText: match[2]?.trim()
  };
}

export function LessonsPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register, selectedLessonId, curriculumVersion } = useFarscaStore();

  const lessons = curriculum.lessons;
  const lesson = lessons.find((l) => l.id === selectedLessonId) ?? lessons[lessons.length - 1];
  if (!lesson) return null;

  const letters = curriculum.letters.filter((l) => l.lessonId === lesson.id);
  const words = curriculum.words.filter((w) => w.lessonId === lesson.id);
  const sentences = curriculum.sentences.filter((s) => s.lessonId === lesson.id);

  const idx = lessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = idx > 0 ? lessons[idx - 1] : null;
  const nextLesson = idx < lessons.length - 1 ? lessons[idx + 1] : null;

  const isLessonReviewed =
    lesson.wordIds.length > 0 &&
    lesson.wordIds.every((wid) => {
      const rec = progress.cards[`word:${wid}`];
      return Boolean(rec && rec.reps >= 1);
    });

  const selectLesson = (id: string) => {
    farscaActions.setSelectedLesson(id);
    if (document.documentElement.dataset.runtime === "mobile") {
      document.getElementById("root")?.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const outlineItems = useMemo(
    () =>
      lessons.map((l) => {
        const allReviewed =
          l.wordIds.length > 0 &&
          l.wordIds.every((wid) => {
            const rec = progress.cards[`word:${wid}`];
            return Boolean(rec && rec.reps >= 1);
          });
        return {
          id: l.id,
          label: `Ders ${l.number} · ${l.title}`,
          status:
            l.id === lesson.id
              ? ("active" as const)
              : allReviewed
                ? ("done" as const)
                : ("default" as const),
          onClick: () => selectLesson(l.id)
        };
      }),
    [lessons, lesson.id, progress.cards, curriculumVersion]
  );

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <Card
        variant="outline"
        title="Farsça Dersleri"
        badge={`${lessons.length} ders`}
        items={outlineItems}
        compact
      >
        <div className="fa-ed-flow">
          {/* 1. Editorial Lesson Header (Unified Card variant="header") */}
          <Card
            variant="header"
            kicker={`DERS ${lesson.number} · ${lesson.date}`}
            title={lesson.title}
            description={lesson.summary}
            badges={
              <>
                <Badge variant="neutral">
                  {words.length} kelime{sentences.length > 0 ? ` · ${sentences.length} cümle` : ""}
                </Badge>
                {isLessonReviewed && (
                  <Badge variant="success" dot>
                    Çalışıldı
                  </Badge>
                )}
              </>
            }
          />

          {/* 2. Grammar & Rules — Pure Editorial Typography (Zero Nested Boxes) */}
          {lesson.grammarNotes.length > 0 && (
            <section className="fa-ed-section" aria-label="Dilbilgisi ve Kurallar">
              <div className="fa-ed-section-head">
                <span className="fa-ed-kicker">DİLBİLGİSİ &amp; KURALLAR</span>
                <span className="fa-ed-sub">{lesson.grammarNotes.length} temel not</span>
              </div>

              <div className="fa-ed-notes">
                {lesson.grammarNotes.map((g, i) => {
                  const { main, calloutLabel, calloutText } = splitGrammarBody(g.body);
                  return (
                    <article key={i} className="fa-ed-note-block">
                      <div className="fa-ed-note-head">
                        <span className="fa-ed-num-pill">{String(i + 1).padStart(2, "0")}</span>
                        <h3 className="fa-ed-note-title">{renderInlinePersian(g.title)}</h3>
                      </div>
                      <p className="fa-ed-note-body">{renderInlinePersian(main)}</p>
                      {calloutLabel && calloutText && (
                        <div className="fa-ed-callout">
                          <span className="fa-ed-callout-tag">{calloutLabel}</span>
                          <span className="fa-ed-callout-text">{renderInlinePersian(calloutText)}</span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Lesson Letters (for Alphabet lessons 1-9) */}
          {letters.length > 0 && (
            <section className="fa-ed-section" aria-label="Dersteki Harfler">
              <div className="fa-ed-section-head">
                <span className="fa-ed-kicker">DERSTEKİ HARFLER · {letters.length}</span>
                <span className="fa-ed-sub">Yazım tahtasında açmak için tıkla</span>
              </div>
              <div className="fa-grid-4">
                {letters.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className="fa-mini-letter-btn"
                    onClick={() => {
                      farscaActions.setSelectedLetter(l.id);
                      ctx.navigate("alphabet");
                    }}
                  >
                    <span className="fa-text fa-sz-lg fa-mini-letter-glyph" lang="fa">
                      {l.altChar || l.char}
                    </span>
                    <div className="fa-lesson-item-copy">
                      <div className="fa-lesson-item-title">{l.name}</div>
                      <div className="fa-translit">{l.sound.split(" ")[0]}</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 4. Vocabulary — Calm, Scannable Editorial List */}
          {words.length > 0 && (
            <section className="fa-ed-section" aria-label="Kelime Sözlüğü">
              <div className="fa-ed-section-head">
                <span className="fa-ed-kicker">KELİME SÖZLÜĞÜ · {words.length}</span>
                <span className="fa-ed-sub">
                  {register === "spoken" ? "Konuşma dili" : "Kitap dili"}
                </span>
              </div>

              <div className="fa-ed-list">
                {words.map((w) => {
                  const disp = getWordDisplay(w, register);
                  const altTranslit =
                    register === "spoken" ? w.translit : w.spokenTranslit;
                  const showAlt =
                    disp.differs &&
                    typeof altTranslit === "string" &&
                    altTranslit.trim().length > 0 &&
                    altTranslit.trim().toLowerCase() !== disp.translit.trim().toLowerCase();

                  return (
                    <div key={w.id} className="fa-ed-word-row">
                      <button
                        type="button"
                        className="fa-ed-word-lead"
                        onClick={() => farscaActions.speak(disp.fa)}
                        title="Dinlemek için tıkla"
                      >
                        <span className="fa-text fa-ed-word-fa" lang="fa">
                          {disp.fa}
                        </span>
                        <span className="fa-ed-word-tr">{disp.translit}</span>
                        {showAlt && (
                          <span className="fa-ed-word-alt">
                            {register === "spoken" ? `Kitap: ${altTranslit}` : `Konuşma: ${altTranslit}`}
                          </span>
                        )}
                      </button>

                      <div className="fa-ed-word-body">
                        <div className="fa-ed-word-meaning">{w.tr}</div>
                        {w.note && <p className="fa-ed-word-note">{w.note}</p>}
                        {w.letters.length > 0 && (
                          <div className="fa-ed-word-letters" aria-label="Harfler">
                            {w.letters.map((ch, i) => (
                              <span key={`${w.id}-${i}`} className="fa-text fa-ed-letter-pill" lang="fa">
                                {ch}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="fa-ed-audio">
                        <Tooltip content="Dinle" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            iconOnly
                            onClick={() => farscaActions.speak(disp.fa)}
                            aria-label="Dinle"
                          >
                            <SpeakerIcon size={15} />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Yavaş dinle (0.75x)" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => farscaActions.speak(disp.fa, 0.72)}
                          >
                            0.75x
                          </Button>
                        </Tooltip>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5. Example Sentences — Clean Aligned Editorial List */}
          {sentences.length > 0 && (
            <section className="fa-ed-section" aria-label="Örnek Cümleler">
              <div className="fa-ed-section-head">
                <span className="fa-ed-kicker">ÖRNEK CÜMLELER · {sentences.length}</span>
                <span className="fa-ed-sub">Dinlemek için cümleye tıkla</span>
              </div>

              <div className="fa-ed-list">
                {sentences.map((s, i) => {
                  const d = getSentenceDisplay(s, register);
                  return (
                    <div key={s.id} className="fa-ed-sent-row">
                      <span className="fa-ed-num">{String(i + 1).padStart(2, "0")}</span>

                      <div className="fa-ed-sent-body">
                        <button
                          type="button"
                          className="fa-text fa-ed-sent-fa"
                          lang="fa"
                          dir="rtl"
                          onClick={() => farscaActions.speak(d.fa)}
                        >
                          {d.fa}
                        </button>
                        <div className="fa-ed-sent-sub">
                          <span className="fa-ed-sent-translit">{d.translit}</span>
                          <span className="fa-ed-sent-sep" aria-hidden="true">—</span>
                          <span className="fa-ed-sent-tr">{s.tr}</span>
                        </div>
                      </div>

                      <div className="fa-ed-audio">
                        <Tooltip content="Dinle" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            iconOnly
                            onClick={() => farscaActions.speak(d.fa)}
                            aria-label="Dinle"
                          >
                            <SpeakerIcon size={15} />
                          </Button>
                        </Tooltip>
                        <Tooltip content="Yavaş dinle (0.75x)" placement="top">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => farscaActions.speak(d.fa, 0.72)}
                          >
                            0.75x
                          </Button>
                        </Tooltip>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 6. Lesson Navigation Footer */}
          <div className="fa-lesson-footer">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeftIcon size={13} />}
              disabled={!prevLesson}
              onClick={() => prevLesson && selectLesson(prevLesson.id)}
            >
              Önceki Ders
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                farscaActions.queueSrsDeck(`lesson:${lesson.id}`);
                ctx.navigate("srs");
              }}
            >
              Dersi Tekrar Et
            </Button>
            <Button
              variant="secondary"
              size="sm"
              rightIcon={<ArrowRightIcon size={13} />}
              disabled={!nextLesson}
              onClick={() => nextLesson && selectLesson(nextLesson.id)}
            >
              Sonraki Ders
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

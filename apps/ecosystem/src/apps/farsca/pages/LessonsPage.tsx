import { Fragment, useMemo, type ReactNode } from "react";
import { BookOpen } from "lucide-react";
import { Badge, Button, Card, EmptyState, Tooltip } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import {
  curriculum,
  farscaActions,
  getSentenceDisplay,
  getWordDisplay,
  useFarscaStore
} from "../store";
import { ArrowLeftIcon, ArrowRightIcon, SpeakerIcon } from "../icons";
import type { Lesson, Letter } from "../types";

/**
 * Renders mixed Turkish + Persian grammar text with crisp Vazirmatn inline Persian spans
 * and clean callout extraction for "Örnek:" / "Önemli istisna:" / "Dikkat:" notes.
 */
function renderInlinePersian(text: string): ReactNode[] {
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

function computeLessonReviewState(
  lesson: Lesson,
  cards: Record<string, { reps: number }>
): { studied: number; total: number; isReviewed: boolean } {
  const targetIds =
    lesson.wordIds.length > 0
      ? lesson.wordIds.map((wid) => `word:${wid}`)
      : lesson.letterIds.map((lid) => `letter:${lid}`);
  if (targetIds.length === 0) {
    return { studied: 0, total: 0, isReviewed: false };
  }
  const studied = targetIds.filter((cid) => Boolean(cards[cid] && cards[cid]!.reps >= 1)).length;
  return {
    studied,
    total: targetIds.length,
    isReviewed: studied === targetIds.length
  };
}

function groupLettersByFamily(letters: Letter[]): Array<{ id: string; label: string; items: Letter[] }> {
  const groups = new Map<string, { id: string; label: string; items: Letter[] }>();
  for (const letter of letters) {
    const gid = letter.groupId || "all";
    const label = letter.groupLabel || "Harfler";
    const existing = groups.get(gid);
    if (existing) {
      existing.items.push(letter);
    } else {
      groups.set(gid, { id: gid, label, items: [letter] });
    }
  }
  return Array.from(groups.values());
}

export function LessonsPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register, selectedLessonId, curriculumVersion } = useFarscaStore();

  const lessons = curriculum.lessons;
  const lesson = lessons.find((l) => l.id === selectedLessonId) ?? lessons[lessons.length - 1];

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
        const rev = computeLessonReviewState(l, progress.cards);
        return {
          id: l.id,
          label: `Ders ${l.number} · ${l.title}`,
          status:
            l.id === lesson?.id
              ? ("active" as const)
              : rev.isReviewed
                ? ("done" as const)
                : ("default" as const),
          onClick: () => selectLesson(l.id)
        };
      }),
    [lessons, lesson?.id, progress.cards, curriculumVersion]
  );

  if (!lesson) {
    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        <EmptyState
          icon={<BookOpen size={22} />}
          title="Henüz ders yüklenmedi"
          description="Bulut veritabanından müfredat yüklendiğinde derslerin burada görünecek."
          action={
            <Button variant="primary" size="sm" onClick={() => void farscaActions.refreshCurriculum()}>
              Buluttan Yenile
            </Button>
          }
        />
      </div>
    );
  }

  const letters = curriculum.letters.filter(
    (l) => l.lessonId === lesson.id || lesson.letterIds.includes(l.id)
  );
  const words = curriculum.words.filter(
    (w) => w.lessonId === lesson.id || lesson.wordIds.includes(w.id)
  );
  const sentences = curriculum.sentences.filter((s) => s.lessonId === lesson.id);

  const letterGroups = groupLettersByFamily(letters);
  const hasGroupedLetters = letterGroups.length > 1;
  const reviewState = computeLessonReviewState(lesson, progress.cards);

  const idx = lessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = idx > 0 ? lessons[idx - 1] : null;
  const nextLesson = idx < lessons.length - 1 ? lessons[idx + 1] : null;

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
          {/* 1. Editorial Lesson Header */}
          <Card
            variant="header"
            kicker={`DERS ${lesson.number}${lesson.date ? ` · ${lesson.date}` : ""}`}
            title={lesson.title}
            description={lesson.summary}
            badges={
              <>
                {letters.length > 0 && <Badge variant="accent">{letters.length} harf</Badge>}
                {words.length > 0 && <Badge variant="neutral">{words.length} kelime</Badge>}
                {sentences.length > 0 && <Badge variant="neutral">{sentences.length} cümle</Badge>}
                {reviewState.total > 0 && (
                  <Badge variant={reviewState.isReviewed ? "success" : "neutral"} dot>
                    {reviewState.isReviewed
                      ? "Tamamlandı"
                      : `${reviewState.studied}/${reviewState.total} çalışıldı`}
                  </Badge>
                )}
              </>
            }
          />

          {/* 2. Grammar & Rules — Editorial Typography */}
          {lesson.grammarNotes.length > 0 && (
            <section className="fa-ed-section" aria-label="Dilbilgisi ve Kurallar">
              <div className="fa-ed-section-head">
                <span className="fa-ed-kicker">TEMEL KURALLAR &amp; DİLBİLGİSİ</span>
                <span className="fa-ed-sub">{lesson.grammarNotes.length} temel kural</span>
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
                          <span className="fa-ed-callout-text">
                            {renderInlinePersian(calloutText)}
                          </span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Lesson Letters — Grouped by Shape Family when available */}
          {letters.length > 0 && (
            <section className="fa-ed-section" aria-label="Dersteki Harfler">
              <div className="fa-ed-section-head">
                <span className="fa-ed-kicker">
                  {hasGroupedLetters
                    ? `ŞEKİL AİLELERİNE GÖRE ALFABE · ${letters.length} HARF`
                    : `DERSTEKİ HARFLER · ${letters.length}`}
                </span>
                <span className="fa-ed-sub">Yazım tahtasında açmak için herhangi bir harfe tıkla</span>
              </div>

              {hasGroupedLetters ? (
                <div className="fa-family-list">
                  {letterGroups.map((group, gIdx) => (
                    <div key={group.id} className="fa-family-card">
                      <div className="fa-family-head">
                        <span className="fa-ed-num-pill">{String(gIdx + 1).padStart(2, "0")}</span>
                        <strong className="fa-family-title">{group.label}</strong>
                        <span className="fa-ed-sub">{group.items.length} harf</span>
                      </div>
                      <div className="fa-grid-4">
                        {group.items.map((l) => (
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
                              <div className="fa-lesson-item-title">
                                {l.name}
                                {l.nonConnecting && (
                                  <span className="fa-family-dot is-danger" aria-hidden="true" />
                                )}
                                {l.persianOnly && (
                                  <span className="fa-family-dot is-accent" aria-hidden="true" />
                                )}
                              </div>
                              <div className="fa-translit">
                                {l.sound.split(" ")[0]}
                                {l.ipa ? ` · /${l.ipa}/` : ""}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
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
              )}
            </section>
          )}

          {/* 4. Optional Lesson Vocabulary */}
          {words.length > 0 && (
            <section className="fa-ed-section" aria-label="Ders Kelimeleri">
              <div className="fa-ed-section-head">
                <span className="fa-ed-kicker">DERS KELİMELERİ · {words.length}</span>
                <span className="fa-ed-sub">
                  {register === "spoken" ? "Konuşma dili" : "Kitap dili"}
                </span>
              </div>

              <div className="fa-ed-list">
                {words.map((w) => {
                  const disp = getWordDisplay(w, register);
                  const altTranslit = register === "spoken" ? w.translit : w.spokenTranslit;
                  const showAlt =
                    disp.differs &&
                    typeof altTranslit === "string" &&
                    altTranslit.trim().length > 0 &&
                    altTranslit.trim().toLowerCase() !== disp.translit.trim().toLowerCase();

                  return (
                    <div key={w.id} className="fa-ed-word-row">
                      <Tooltip content="Dinlemek için tıkla" placement="top">
                        <button
                          type="button"
                          className="fa-ed-word-lead"
                          onClick={() => farscaActions.speak(disp.fa)}
                        >
                          <span className="fa-text fa-ed-word-fa" lang="fa">
                            {disp.fa}
                          </span>
                          <span className="fa-ed-word-tr">{disp.translit}</span>
                          {showAlt && (
                            <span className="fa-ed-word-alt">
                              {register === "spoken"
                                ? `Kitap: ${altTranslit}`
                                : `Konuşma: ${altTranslit}`}
                            </span>
                          )}
                        </button>
                      </Tooltip>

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
                            variant="secondary"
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
                            variant="secondary"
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

          {/* 5. Example Sentences */}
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
                          <span className="fa-ed-sent-sep" aria-hidden="true">
                            —
                          </span>
                          <span className="fa-ed-sent-tr">{s.tr}</span>
                        </div>
                      </div>

                      <div className="fa-ed-audio">
                        <Tooltip content="Dinle" placement="top">
                          <Button
                            variant="secondary"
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
                            variant="secondary"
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
            <div className="fa-row">
              {letters.length > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => ctx.navigate("alphabet")}
                >
                  Harf &amp; Yazım Stüdyosu
                </Button>
              )}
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
            </div>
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

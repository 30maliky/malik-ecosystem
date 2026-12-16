import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import {
  Badge,
  Button,
  OutlineTree,
  PageHeader,
  SectionCard,
  SegmentedControl,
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

export function LessonsPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register, selectedLessonId } = useFarscaStore();
  const [wordLayout, setWordLayout] = useState<"table" | "cards">("table");
  const [mobileMapOpen, setMobileMapOpen] = useState(false);

  const lessons = curriculum.lessons;
  const lesson = lessons.find((l) => l.id === selectedLessonId) ?? lessons[lessons.length - 1];
  if (!lesson) return null;

  const letters = curriculum.letters.filter((l) => l.lessonId === lesson.id);
  const words = curriculum.words.filter((w) => w.lessonId === lesson.id);
  const sentences = curriculum.sentences.filter((s) => s.lessonId === lesson.id);

  const idx = lessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = idx > 0 ? lessons[idx - 1] : null;
  const nextLesson = idx < lessons.length - 1 ? lessons[idx + 1] : null;

  const selectLesson = (id: string) => {
    farscaActions.setSelectedLesson(id);
    setMobileMapOpen(false);
    const main = document.querySelector(".main-scroll-area");
    if (main) main.scrollTop = 0;
    else window.scrollTo({ top: 0, behavior: "smooth" });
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
    [lessons, lesson.id, progress.cards]
  );

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      {/* Mobile Collapsible Lesson Map */}
      <div className="fa-mobile-map">
        <button
          type="button"
          className="fa-mobile-map-toggle"
          onClick={() => setMobileMapOpen((v) => !v)}
          aria-expanded={mobileMapOpen}
        >
          <span>
            Ders Haritası (Ders {lesson.number} / {lessons.length})
          </span>
          <ChevronDown size={16} className={`fa-chevron${mobileMapOpen ? " is-open" : ""}`} />
        </button>
        {mobileMapOpen && (
          <div className="fa-mobile-map-body">
            <OutlineTree
              title="Farsça Dersleri"
              badge={`${lessons.length} ders`}
              items={outlineItems}
              compact
            />
          </div>
        )}
      </div>

      <div className="fa-study-split">
        <div className="fa-stack fa-lesson-main">
          <PageHeader
            kicker={`DERS ${lesson.number} · ${lesson.date}`}
            title={lesson.title}
            description={lesson.summary}
          />
          {lesson.grammarNotes.length > 0 && (
            <SectionCard
              title="Dilbilgisi & Kurallar"
              description="Bu derste işlenen temel yapı ve telaffuz notları"
            >
              <div className="fa-stack-sm">
                {lesson.grammarNotes.map((g, i) => (
                  <div key={i} className="fa-grammar-card">
                    <div className="fa-grammar-title">{g.title}</div>
                    <p className="fa-note">{g.body}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {letters.length > 0 && (
            <SectionCard
              title={`Dersteki Harfler (${letters.length})`}
              description="Yazım tahtasında incelemek için herhangi bir harfe tıkla"
            >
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
            </SectionCard>
          )}

          <SectionCard
            title={`Kelime Sözlüğü (${words.length})`}
            description={register === "spoken" ? "Konuşma dili görünümü" : "Kitap dili görünümü"}
            action={
              <SegmentedControl
                value={wordLayout}
                onChange={(v) => setWordLayout(v as "table" | "cards")}
                options={[
                  { value: "table", label: "Liste" },
                  { value: "cards", label: "Kart" }
                ]}
              />
            }
            noPadding={wordLayout === "table"}
          >
            {wordLayout === "table" ? (
              <div className="fa-table-wrap">
                <table className="fa-table">
                  <thead>
                    <tr>
                      <th>Farsça</th>
                      <th>Okunuş</th>
                      <th className="fa-td-wide">Anlam &amp; Not</th>
                      <th className="fa-td-letters">Harfler</th>
                      <th className="fa-td-right">Ses</th>
                    </tr>
                  </thead>
                  <tbody>
                    {words.map((w) => {
                      const disp = getWordDisplay(w, register);
                      return (
                        <tr key={w.id}>
                          <td className="fa-td-nowrap">
                            <span className="fa-text fa-sz-md" lang="fa">
                              {disp.fa}
                            </span>
                          </td>
                          <td className="fa-td-nowrap">
                            <div className="fa-translit">{disp.translit}</div>
                            {disp.differs && (
                              <div className="fa-diff">
                                {register === "spoken"
                                  ? `Kitap: ${w.translit}`
                                  : `Konuşma: ${w.spokenTranslit}`}
                              </div>
                            )}
                          </td>
                          <td className="fa-td-wide">
                            <div className="fa-meaning">{w.tr}</div>
                            <p className="fa-note">{w.note}</p>
                          </td>
                          <td className="fa-td-letters">
                            <div className="fa-letter-chips">
                              {w.letters.map((ch, i) => (
                                <span key={`${w.id}-${i}`} className="fa-text fa-letter-chip" lang="fa">
                                  {ch}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="fa-td-right">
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
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="fa-grid-2">
                {words.map((w) => {
                  const disp = getWordDisplay(w, register);
                  return (
                    <div key={w.id} className="fa-word-card">
                      <div className="fa-row-between">
                        <span className="fa-text fa-sz-lg" lang="fa">
                          {disp.fa}
                        </span>
                        <div className="fa-row">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => farscaActions.speak(disp.fa)}
                            aria-label="Dinle"
                          >
                            <SpeakerIcon size={16} />
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => farscaActions.speak(disp.fa, 0.72)}
                          >
                            0.75x
                          </Button>
                        </div>
                      </div>
                      <div className="fa-stack-sm">
                        <div className="fa-translit">{disp.translit}</div>
                        <div className="fa-meaning">{w.tr}</div>
                        <p className="fa-note">{w.note}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>

          {sentences.length > 0 && (
            <SectionCard title={`Örnek Cümleler (${sentences.length})`} noPadding>
              {sentences.map((s) => {
                const d = getSentenceDisplay(s, register);
                return (
                  <div key={s.id} className="fa-sentence-row">
                    <div>
                      <div className="fa-text fa-sz-md" lang="fa">
                        {d.fa}
                      </div>
                      <div className="fa-row">
                        <span className="fa-translit">{d.translit}</span>
                        <span className="fa-note">— {s.tr}</span>
                      </div>
                    </div>
                    <div className="fa-row">
                      <Tooltip content="Normal hızda dinle" placement="top">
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
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => farscaActions.speak(d.fa, 0.72)}
                      >
                        0.75x
                      </Button>
                    </div>
                  </div>
                );
              })}
            </SectionCard>
          )}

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

        {/* Desktop Sticky Right Outline Rail (Matches Fizik & AERO 101) */}
        <aside className="fa-study-rail">
          <OutlineTree
            title="Farsça Dersleri"
            badge={`${lessons.length} ders`}
            items={outlineItems}
            compact
          />
        </aside>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Cog } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  SegmentedControl,
  Select,
  Tooltip
} from "@malik/ui";
import { generateVerbWithAiOnce, isVerbWord } from "../ai";
import { FarscaPanel } from "../FarscaPanel";
import { curriculum, farscaActions, useFarscaStore } from "../store";
import { RefreshIcon, SpeakerIcon } from "../icons";
import type { RegisterMode, Verb } from "../types";

const PRONOUN_ENDINGS = [
  { fa: "ـم", tr: "-am (ben)" },
  { fa: "ـی", tr: "-i (sen)" },
  { fa: "— / ـه", tr: "eksiz / -e (o)" },
  { fa: "ـیم", tr: "-im (biz)" },
  { fa: "ـید / ـین", tr: "-id / -in (siz)" },
  { fa: "ـند / ـن", tr: "-and / -an (onlar)" }
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

interface VerbMiniQuestion {
  targetKey: string;
  pronounFa: string;
  pronounTr: string;
  exampleFa: string;
  options: Array<{ key: string; fa: string; translit: string }>;
  pickedKey: string | null;
}

function createVerbMiniQuestion(
  verb: Verb,
  tenseKey: "present" | "past",
  register: RegisterMode
): VerbMiniQuestion | null {
  const forms = verb.tenses[tenseKey]?.forms || [];
  if (forms.length < 3) return null;
  const idx = Math.floor(Math.random() * forms.length);
  const target = forms[idx];
  if (!target) return null;
  const distractors = shuffle(forms.filter((_, i) => i !== idx)).slice(0, 2);
  const options = shuffle([target, ...distractors]).map((f) => ({
    key: f.pronounTr,
    fa: register === "spoken" ? f.spokenFa : f.fa,
    translit: register === "spoken" ? f.spokenTranslit : f.translit
  }));
  return {
    targetKey: target.pronounTr,
    pronounFa: target.pronounFa,
    pronounTr: target.pronounTr,
    exampleFa: target.exampleFa,
    options,
    pickedKey: null
  };
}

export function VerbsPage() {
  const { progress, register, curriculumVersion } = useFarscaStore();

  void curriculumVersion;
  const verbs = curriculum.verbs;
  const [selectedVerbId, setSelectedVerbId] = useState(verbs[0]?.id || "budan");
  const [selectedTense, setSelectedTense] = useState<"present" | "past">("present");
  const [selectedRowIdx, setSelectedRowIdx] = useState(0);
  const [autoSyncingVerb, setAutoSyncingVerb] = useState(false);
  const attemptedAutoVerbsRef = useRef<Set<string>>(new Set());

  // Automatically backfill verbs that already exist in Vocab but haven't been conjugated yet
  useEffect(() => {
    const missing = curriculum.words.filter(
      (w) =>
        isVerbWord(w) &&
        !attemptedAutoVerbsRef.current.has(w.fa.trim()) &&
        !curriculum.verbs.some((v) => v.infinitiveFa.trim() === w.fa.trim())
    );
    if (missing.length === 0) return;
    let cancelled = false;
    setAutoSyncingVerb(true);
    void (async () => {
      for (const w of missing) {
        if (cancelled) break;
        attemptedAutoVerbsRef.current.add(w.fa.trim());
        try {
          const generated = await generateVerbWithAiOnce(w.fa, `${w.fa} (${w.tr})`);
          const saved = await farscaActions.addVerb(generated);
          if (!cancelled) setSelectedVerbId(saved.id);
        } catch {
          // ignore individual failure
        }
      }
      if (!cancelled) setAutoSyncingVerb(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [curriculumVersion]);

  const verb = verbs.find((v) => v.id === selectedVerbId) ?? verbs[0];
  const tense = verb ? verb.tenses[selectedTense] ?? verb.tenses.present : null;
  const activeIdx = tense ? Math.min(selectedRowIdx, tense.forms.length - 1) : 0;
  const activeRow = tense?.forms[activeIdx];
  const activeEnding = PRONOUN_ENDINGS[activeIdx] || { fa: "—", tr: "" };
  const activeStem = verb ? (selectedTense === "past" ? verb.pastStem : verb.presentStem) : "";

  const [miniQuiz, setMiniQuiz] = useState<VerbMiniQuestion | null>(() =>
    verb ? createVerbMiniQuestion(verb, selectedTense, register) : null
  );

  useEffect(() => {
    if (verb) {
      setMiniQuiz(createVerbMiniQuestion(verb, selectedTense, register));
    }
  }, [verb, selectedTense, register]);

  if (!verb || !tense || !activeRow) {
    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        <EmptyState
          icon={<Cog size={22} />}
          title={autoSyncingVerb ? "Sözlüğündeki fiiller hazırlanıyor..." : "Henüz fiil eklenmedi"}
          description={
            autoSyncingVerb
              ? "Sözlüğündeki fiillerin kitap dili ve Tahranca konuşma çekimleri yapay zeka ile oluşturuluyor."
              : "Sözlük sayfasından bir fiil (örn. gitmek, yürümek, istemek) eklediğinde tüm çekimleri otomatik olarak burada görünür."
          }
        />
      </div>
    );
  }

  const activeFormFa = register === "spoken" ? activeRow.spokenFa : activeRow.fa;
  const activeFormTranslit = register === "spoken" ? activeRow.spokenTranslit : activeRow.translit;

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <div className="fa-page-toolbar">
        <div className="fa-page-toolbar-left">
          <div className="fa-header-select">
            <Select
              value={verb.id}
              backdrop
              searchable
              searchPlaceholder="Fiil ara..."
              onChange={(id) => {
                setSelectedVerbId(id);
                setSelectedRowIdx(0);
              }}
              options={verbs.map((v) => ({
                value: v.id,
                label: `${v.infinitiveFa} · ${v.infinitiveTranslit}`,
                description: v.meaning
              }))}
            />
          </div>
          <Badge variant="neutral">{verb.meaning}</Badge>
        </div>
      </div>

      <div className="fa-grid-12">
        <FarscaPanel
          className="fa-col-8"
          title={tense.label}
          description={`Kök: ${activeStem} · Canlı formülü görmek için bir satıra tıkla`}
          action={
            <SegmentedControl
              value={selectedTense}
              onChange={(v) => setSelectedTense(v as "present" | "past")}
              options={[
                { value: "present", label: "Şimdiki / Geniş" },
                { value: "past", label: "Geçmiş Zaman" }
              ]}
            />
          }
          noPadding
        >
          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>Şahıs</th>
                  <th>Çekim</th>
                  <th className="fa-td-wide">Örnek Cümle</th>
                  <th className="fa-td-right">Ses</th>
                </tr>
              </thead>
              <tbody>
                {tense.forms.map((f, idx) => {
                  const isSpoken = register === "spoken";
                  const formFa = isSpoken ? f.spokenFa : f.fa;
                  const formTr = isSpoken ? f.spokenTranslit : f.translit;
                  const differs = f.spokenFa !== f.fa || f.spokenTranslit !== f.translit;
                  const isSelected = idx === activeIdx;
                  return (
                    <tr
                      key={f.pronounTr}
                      className={`is-selectable${isSelected ? " is-selected" : ""}`}
                      onClick={() => setSelectedRowIdx(idx)}
                    >
                      <td className="fa-td-nowrap">
                        <div className="fa-row">
                          <span className="fa-text fa-sz-md" lang="fa">
                            {f.pronounFa}
                          </span>
                          <span className="fa-note">{f.pronounTr}</span>
                        </div>
                      </td>
                      <td className="fa-td-nowrap">
                        <div className="fa-row">
                          <span className="fa-text fa-sz-md fa-c-accent" lang="fa">
                            {formFa}
                          </span>
                          <span className="fa-meaning">{formTr}</span>
                        </div>
                        {differs && (
                          <div className="fa-diff">
                            {isSpoken ? `Kitap: ${f.translit}` : `Konuşma: ${f.spokenTranslit}`}
                          </div>
                        )}
                      </td>
                      <td className="fa-td-wide">
                        <div className="fa-text fa-sz-sm" lang="fa">
                          {f.exampleFa}
                        </div>
                        <p className="fa-note">{f.exampleTr}</p>
                      </td>
                      <td className="fa-td-right" onClick={(e) => e.stopPropagation()}>
                        <div className="fa-actions">
                          <Tooltip content="Dinle · Tekrar tıkla: yavaş (0.75x)" placement="top">
                            <Button
                              variant="secondary"
                              size="sm"
                              iconOnly
                              onClick={() => farscaActions.speakToggle(f.exampleFa)}
                              aria-label="Dinle"
                            >
                              <SpeakerIcon size={15} />
                            </Button>
                          </Tooltip>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </FarscaPanel>

        <div className="fa-col-4 fa-sticky fa-stack">
          <FarscaPanel
            title="Canlı Formül"
            action={<Badge variant="accent">{activeRow.pronounTr}</Badge>}
          >
            <div className="fa-stack">
              <div className="fa-formula-strip">
                <div className="fa-formula-seg">
                  <div className="fa-formula-label">Zamir</div>
                  <div className="fa-text fa-sz-md" lang="fa">
                    {activeRow.pronounFa}
                  </div>
                </div>
                <div className="fa-formula-seg">
                  <div className="fa-formula-label">Kök</div>
                  <div className="fa-text fa-sz-md fa-c-accent" lang="fa">
                    {activeStem.split(" ")[0]}
                  </div>
                </div>
                <div className="fa-formula-seg">
                  <div className="fa-formula-label">Şahıs Eki</div>
                  <div className="fa-text fa-sz-md" lang="fa">
                    {activeEnding.fa}
                  </div>
                </div>
              </div>

              <div className="fa-letter-stage">
                <div className="fa-text fa-sz-xl fa-c-accent" lang="fa">
                  {activeFormFa}
                </div>
                <div className="fa-letter-sound-pill">
                  <strong>{activeFormTranslit}</strong>
                  <span>·</span>
                  <span>{activeEnding.tr}</span>
                </div>
                <div className="fa-actions" style={{ marginTop: 4 }}>
                  <Tooltip content="Dinle · Tekrar tıkla: yavaş (0.75x)" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      onClick={() => farscaActions.speakToggle(activeRow.exampleFa)}
                      aria-label="Dinle"
                    >
                      <SpeakerIcon size={15} />
                    </Button>
                  </Tooltip>
                </div>
              </div>

              <p className="fa-letter-tip">{verb.note}</p>
            </div>
          </FarscaPanel>

          {miniQuiz && (
            <FarscaPanel
              title="Hızlı Çekim Testi"
              action={
                <button
                  type="button"
                  className="fa-link-btn"
                  onClick={() =>
                    setMiniQuiz(createVerbMiniQuestion(verb, selectedTense, register))
                  }
                >
                  <RefreshIcon size={12} /> Yeni Soru
                </button>
              }
            >
              <div className="fa-stack">
                <div className="fa-letter-stage">
                  <div className="fa-note">
                    {selectedTense === "past" ? "Geçmiş Zaman" : "Şimdiki / Geniş Zaman"}
                  </div>
                  <div className="fa-text fa-sz-xl" lang="fa">
                    {miniQuiz.pronounFa}
                  </div>
                  <div className="fa-meaning">
                    {miniQuiz.pronounTr} için doğru çekim hangisi?
                  </div>
                </div>

                <div className="fa-formula-grid">
                  {miniQuiz.options.map((opt) => {
                    let cls = "fa-quiz-opt is-stacked";
                    if (miniQuiz.pickedKey) {
                      if (opt.key === miniQuiz.targetKey) cls += " is-correct";
                      else if (opt.key === miniQuiz.pickedKey) cls += " is-wrong";
                      else cls += " is-dim";
                    }
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={Boolean(miniQuiz.pickedKey)}
                        className={cls}
                        onClick={() => {
                          setMiniQuiz((prev) => (prev ? { ...prev, pickedKey: opt.key } : prev));
                          farscaActions.speak(miniQuiz.exampleFa);
                        }}
                      >
                        <span className="fa-text fa-sz-md" lang="fa">
                          {opt.fa}
                        </span>
                        <span className="fa-note">{opt.translit}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </FarscaPanel>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Card,
  Badge,
  Button,
  Scroll,
  Select,
  Tooltip,
  useToast
} from "@malik/ui";
import { FarscaPanel } from "../FarscaPanel";
import {
  curriculum,
  farscaActions,
  getWordDisplay,
  useFarscaStore
} from "../store";
import { stopPersianAudio } from "../audio";
import { BookmarkPlusIcon, PlayIcon, SpeakerIcon, StopIcon } from "../icons";

export function ReaderPage() {
  const { progress, register, selectedDialogueId } = useFarscaStore();
  const { toast } = useToast();

  const [showTranslit, setShowTranslit] = useState(true);
  const [showTr, setShowTr] = useState(progress.settings.readerShowTrDefault);
  const [inspectedWordId, setInspectedWordId] = useState<string | null>(null);
  const [playingLineIdx, setPlayingLineIdx] = useState(-1);
  const playTokenRef = useRef(0);

  const dialogues = curriculum.dialogues;
  const dlg = dialogues.find((d) => d.id === selectedDialogueId) ?? dialogues[0];
  const inspectedWord = curriculum.words.find((w) => w.id === inspectedWordId) || null;
  const isPlayingAll = playingLineIdx >= 0;

  useEffect(() => {
    return () => {
      playTokenRef.current += 1;
      stopPersianAudio();
    };
  }, []);

  const dialogueWords = useMemo(() => {
    if (!dlg) return [];
    const ids = [...new Set(dlg.lines.flatMap((l) => l.wordRefs.map((r) => r.wordId)))];
    return ids
      .map((id) => curriculum.words.find((w) => w.id === id))
      .filter((w): w is NonNullable<typeof w> => Boolean(w));
  }, [dlg]);

  if (!dlg) return null;

  const stopPlayback = () => {
    playTokenRef.current += 1;
    setPlayingLineIdx(-1);
    stopPersianAudio();
  };

  const togglePlayAll = async () => {
    if (isPlayingAll) {
      stopPlayback();
      return;
    }
    const token = ++playTokenRef.current;
    for (let i = 0; i < dlg.lines.length; i++) {
      if (playTokenRef.current !== token) break;
      setPlayingLineIdx(i);
      const line = dlg.lines[i];
      if (!line) continue;
      const text = register === "spoken" && line.spokenFa ? line.spokenFa : line.fa;
      await farscaActions.speak(text);
      if (playTokenRef.current !== token) break;
      await new Promise((r) => setTimeout(r, 360));
    }
    if (playTokenRef.current === token) {
      setPlayingLineIdx(-1);
    }
  };

  const pickDialogue = (id: string) => {
    stopPlayback();
    farscaActions.setSelectedDialogue(id);
    setInspectedWordId(null);
  };

  const inspectWord = (wordId: string) => {
    setInspectedWordId(wordId);
    const w = curriculum.words.find((x) => x.id === wordId);
    if (w) farscaActions.speak(getWordDisplay(w, register).fa);
  };

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <Card
        variant="header"
        kicker="OKUMA & DİYALOG"
        title={dlg.title}
        description="Diyalogdaki kelimelere tıklayarak telaffuzunu dinle, harflerini ve anlamını çöz."
        badges={<Badge variant="neutral">{dlg.level}</Badge>}
        actions={
          <div className="fa-toolbar-group">
            {dialogues.length > 1 && (
              <div style={{ width: "min(260px, 100%)", minWidth: 190 }}>
                <Select
                  value={dlg.id}
                  onChange={pickDialogue}
                  options={dialogues.map((d, idx) => ({
                    value: d.id,
                    label: `${idx + 1}. ${d.title}`,
                    description: `${d.level} · ${d.lines.length} satır`
                  }))}
                />
              </div>
            )}
            <Button
              variant={isPlayingAll ? "danger" : "primary"}
              size="md"
              leftIcon={isPlayingAll ? <StopIcon size={13} /> : <PlayIcon size={13} />}
              onClick={togglePlayAll}
            >
              {isPlayingAll ? "Durdur" : "Tümünü Dinle"}
            </Button>
          </div>
        }
      />

      <div className="fa-grid-12">
        <FarscaPanel
          className="fa-col-8"
          title="Diyalog Akışı"
          description={register === "spoken" ? "Konuşma dili görünümü" : "Kitap dili görünümü"}
          action={
            <div className="fa-actions">
              <button
                type="button"
                className={`fa-toggle-chip${showTranslit ? " is-active" : ""}`}
                onClick={() => setShowTranslit((v) => !v)}
              >
                <span className="fa-toggle-dot" />
                <span>Okunuş</span>
              </button>
              <button
                type="button"
                className={`fa-toggle-chip${showTr ? " is-active" : ""}`}
                onClick={() => setShowTr((v) => !v)}
              >
                <span className="fa-toggle-dot" />
                <span>Çeviri</span>
              </button>
            </div>
          }
          noPadding
        >
          <div className="fa-script-list">
            {dlg.lines.map((line, idx) => {
              const speakText = register === "spoken" && line.spokenFa ? line.spokenFa : line.fa;
              const isSpkA = line.speaker === "A";
              const isActive = playingLineIdx === idx;
              return (
                <div key={idx} className={`fa-script-row${isActive ? " is-playing" : ""}`}>
                  <div className="fa-reader-controls">
                    <span className={`fa-speaker-badge ${isSpkA ? "is-a" : "is-b"}`}>
                      {line.speaker}
                    </span>
                    <Tooltip content="Satırı dinle" placement="top">
                      <Button
                        variant="secondary"
                        size="sm"
                        iconOnly
                        onClick={() => farscaActions.speak(speakText)}
                        aria-label="Satırı dinle"
                      >
                        <SpeakerIcon size={15} />
                      </Button>
                    </Tooltip>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => farscaActions.speak(speakText, 0.72)}
                    >
                      0.75x
                    </Button>
                  </div>

                  <div className="fa-reader-body">
                    <div className="fa-text fa-sz-lg" lang="fa">
                      {line.wordRefs.map((ref, rIdx) => (
                        <span
                          key={`${ref.wordId}-${rIdx}`}
                          className={`fa-reader-token${inspectedWordId === ref.wordId ? " is-selected" : ""}`}
                          onClick={() => inspectWord(ref.wordId)}
                        >
                          {ref.surface}
                        </span>
                      ))}
                    </div>
                    {register === "spoken" && line.spokenFa && line.spokenFa !== line.fa && (
                      <div className="fa-text fa-diff" lang="fa">
                        Konuşma: {line.spokenFa}
                      </div>
                    )}
                    {showTranslit && <div className="fa-translit">{line.translit}</div>}
                    {showTr && <p className="fa-note">{line.tr}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </FarscaPanel>

        <FarscaPanel
          className="fa-col-4 fa-sticky"
          title={inspectedWord ? "Kelime Çözümleyici" : `Diyalog Sözlüğü (${dialogueWords.length})`}
          description={!inspectedWord ? "Çözümlemek için bir kelime seç" : undefined}
          action={
            inspectedWord ? (
              <button
                type="button"
                className="fa-link-btn"
                onClick={() => setInspectedWordId(null)}
              >
                Sözlüğe Dön
              </button>
            ) : undefined
          }
          noPadding={!inspectedWord}
        >
          {!inspectedWord ? (
            <Scroll className="fa-scroll-420" fadeEdges>
              <div className="fa-glossary-list">
                {dialogueWords.map((w) => {
                  const d = getWordDisplay(w, register);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      className="fa-glossary-row"
                      onClick={() => inspectWord(w.id)}
                    >
                      <div className="fa-lesson-item-copy">
                        <div className="fa-lesson-item-title">{w.tr}</div>
                        <div className="fa-translit">{d.translit}</div>
                      </div>
                      <span className="fa-text fa-sz-md" lang="fa">
                        {d.fa}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Scroll>
          ) : (
            (() => {
              const d = getWordDisplay(inspectedWord, register);
              return (
                <div className="fa-stack">
                  <div className="fa-letter-stage">
                    <div className="fa-text fa-sz-hero" lang="fa">
                      {d.fa}
                    </div>
                    <div className="fa-letter-sound-pill">
                      <strong>{d.translit}</strong>
                      <span>·</span>
                      <span>{inspectedWord.tr}</span>
                    </div>
                    {d.differs && (
                      <div className="fa-diff">
                        Kitap: {inspectedWord.translit} · Konuşma: {inspectedWord.spokenTranslit}
                      </div>
                    )}
                    <div className="fa-actions" style={{ marginTop: 4 }}>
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
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => farscaActions.speak(d.fa, 0.72)}
                      >
                        0.75x
                      </Button>
                    </div>
                  </div>

                  <div className="fa-letter-chips is-center">
                    {inspectedWord.letters.map((ch, idx) => (
                      <span key={`${ch}-${idx}`} className="fa-text fa-letter-chip" lang="fa">
                        {ch}
                      </span>
                    ))}
                  </div>

                  <p className="fa-letter-tip">{inspectedWord.note}</p>

                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={<BookmarkPlusIcon size={15} />}
                    onClick={async () => {
                      await farscaActions.prioritizeCard(`word:${inspectedWord.id}`);
                      toast({
                        variant: "info",
                        title: "Önceliklendirildi",
                        description: `"${inspectedWord.tr}" Alıştırmalar destesine eklendi.`
                      });
                    }}
                  >
                    Alıştırmalara Önceliklendir
                  </Button>
                </div>
              );
            })()
          )}
        </FarscaPanel>
      </div>
    </div>
  );
}

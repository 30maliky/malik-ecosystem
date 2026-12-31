import { useEffect, useMemo, useState } from "react";
import { MessageSquare, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  Button,
  EmptyState,
  Input,
  Modal,
  Scroll,
  Select,
  Tooltip,
  useConfirm,
  useToast
} from "@malik/ui";
import { generateDialogueWithAi, generateVerbWithAiOnce, generateWordsWithAi, isVerbWord } from "../ai";
import { stopPersianAudio } from "../audio";
import { FarscaPanel } from "../FarscaPanel";
import { BookmarkPlusIcon, SpeakerIcon } from "../icons";
import {
  curriculum,
  farscaActions,
  getWeakItems,
  getWordDisplay,
  useFarscaStore
} from "../store";
import type { DialogueLine, Word } from "../types";

function stripPunctuation(token: string): string {
  return token.replace(/[.,!?؟،؛:«»()"']/g, "").trim();
}

function tokenizeLine(line: DialogueLine, register: "formal" | "spoken", words: Word[]) {
  const displayText = register === "spoken" && line.spokenFa ? line.spokenFa : line.fa;
  const rawTokens = displayText.split(/\s+/).filter(Boolean);
  return rawTokens.map((surface) => {
    const clean = stripPunctuation(surface);
    const refMatch = line.wordRefs.find(
      (r) => stripPunctuation(r.surface) === clean && words.some((w) => w.id === r.wordId)
    );
    if (refMatch) {
      return { surface, clean, wordId: refMatch.wordId };
    }
    const directWord = words.find(
      (w) => stripPunctuation(w.fa) === clean || (w.spokenFa && stripPunctuation(w.spokenFa) === clean)
    );
    return { surface, clean, wordId: directWord?.id ?? null };
  });
}

export function ReaderPage() {
  const { progress, register, selectedDialogueId, curriculumVersion } = useFarscaStore();
  const { toast } = useToast();
  const confirm = useConfirm();

  const [showTranslit, setShowTranslit] = useState(true);
  const [showTr, setShowTr] = useState(progress.settings.readerShowTrDefault);
  const [inspectedWordId, setInspectedWordId] = useState<string | null>(null);
  const [inspectedUnknownToken, setInspectedUnknownToken] = useState<string | null>(null);
  const [addingToken, setAddingToken] = useState(false);

  const [genModalOpen, setGenModalOpen] = useState(false);
  const [genTopic, setGenTopic] = useState("");
  const [generatingDlg, setGeneratingDlg] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [speakingLineIdx, setSpeakingLineIdx] = useState<number | null>(null);
  const [speakingTokenIdx, setSpeakingTokenIdx] = useState<number | null>(null);

  void curriculumVersion;
  const dialogues = curriculum.dialogues;
  const dlg = dialogues.find((d) => d.id === selectedDialogueId) ?? dialogues[0];
  const inspectedWord = curriculum.words.find((w) => w.id === inspectedWordId) || null;

  useEffect(() => {
    return () => {
      stopPersianAudio();
    };
  }, []);

  const dialogueWords = useMemo(() => {
    if (!dlg) return [];
    const ids = new Set<string>();
    for (const line of dlg.lines) {
      for (const tok of tokenizeLine(line, register, curriculum.words)) {
        if (tok.wordId) ids.add(tok.wordId);
      }
    }
    return Array.from(ids)
      .map((id) => curriculum.words.find((w) => w.id === id))
      .filter((w): w is NonNullable<typeof w> => Boolean(w));
  }, [dlg, register, curriculumVersion]);

  const handleGenerateDialogue = async (topicOverride?: string) => {
    if (generatingDlg) return;
    setGeneratingDlg(true);
    setGenError(null);
    try {
      const weakCardIds = new Set(getWeakItems(progress, register).map((x) => x.rawId));
      const weakWords = curriculum.words.filter((w) => weakCardIds.has(w.id));
      const generated = await generateDialogueWithAi({
        topic: topicOverride ?? genTopic,
        vocabWords: curriculum.words,
        weakWords
      });
      const saved = await farscaActions.addDialogue(generated);
      setGenTopic("");
      setGenModalOpen(false);
      setInspectedWordId(null);
      setInspectedUnknownToken(null);
      toast({
        variant: "success",
        title: "Yeni diyalog hazır",
        description: `${saved.title} (${saved.lines.length} satır)`
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Diyalog üretilemedi, tekrar dene.";
      setGenError(msg);
      toast({
        variant: "danger",
        title: "Diyalog üretilemedi",
        description: msg
      });
    } finally {
      setGeneratingDlg(false);
    }
  };

  const handleAddUnknownTokenToVocab = async (token: string) => {
    if (!token.trim() || addingToken) return;
    setAddingToken(true);
    try {
      const generated = await generateWordsWithAi(token, curriculum.words);
      const { added } = await farscaActions.addWords(generated);
      if (added[0]) {
        setInspectedUnknownToken(null);
        setInspectedWordId(added[0].id);
        toast({
          variant: "success",
          title: "Sözlüğüne eklendi",
          description: `${added[0].fa} (${added[0].tr}) artık SM-2 havuzunda.`
        });
        if (
          isVerbWord(added[0]) &&
          !curriculum.verbs.some((v) => v.infinitiveFa.trim() === added[0]!.fa.trim())
        ) {
          void generateVerbWithAiOnce(added[0].fa, `${added[0].fa} (${added[0].tr})`)
            .then((verbData) => farscaActions.addVerb(verbData))
            .catch(() => undefined);
        }
      } else {
        toast({ variant: "info", title: "Bu kelime zaten sözlüğünde mevcut" });
      }
    } catch (err) {
      toast({
        variant: "danger",
        title: "Kelime eklenemedi",
        description: err instanceof Error ? err.message : "Tekrar dene."
      });
    } finally {
      setAddingToken(false);
    }
  };

  const handleDeleteCurrentDialogue = async () => {
    if (!dlg || dlg.source !== "ai") return;
    const ok = await confirm({
      title: `"${dlg.title}" silinsin mi?`,
      description: "Bu yapay zeka diyaloğu kütüphanenden kaldırılır.",
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await farscaActions.deleteDialogue(dlg.id);
    setInspectedWordId(null);
    setInspectedUnknownToken(null);
    toast({ variant: "info", title: "Diyalog silindi" });
  };

  const generateModal = (
    <Modal
      open={genModalOpen}
      onClose={() => {
        if (!generatingDlg) {
          setGenModalOpen(false);
          setGenError(null);
        }
      }}
      title="Diyalog Üret"
      footer={
        <div className="fa-row" style={{ justifyContent: "flex-end", gap: 8 }}>
          <Button
            variant="secondary"
            size="sm"
            disabled={generatingDlg}
            onClick={() => {
              setGenModalOpen(false);
              setGenError(null);
            }}
          >
            Vazgeç
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={generatingDlg}
            leftIcon={<Sparkles size={14} strokeWidth={1.8} />}
            onClick={() => void handleGenerateDialogue()}
          >
            {generatingDlg ? "Üretiliyor..." : "AI ile Üret"}
          </Button>
        </div>
      }
    >
      <form
        className="fa-stack-sm"
        style={{ gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          void handleGenerateDialogue();
        }}
      >
        <p className="fa-note" style={{ margin: 0 }}>
          İstediğin konuyu, senaryoyu veya seviyeyi yaz (ya da boş bırak); sözlüğündeki kelimeleri
          kullanarak sesli yeni bir Farsça diyalog üretsin.
        </p>
        <Input
          autoFocus
          placeholder="Örn: A1 seviyesinde kafede çay siparişi..."
          value={genTopic}
          onChange={(e) => setGenTopic(e.target.value)}
          disabled={generatingDlg}
          aria-label="Diyalog konusu"
        />
        {genError && (
          <div
            role="alert"
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              border: "1px solid var(--danger)",
              color: "var(--danger)",
              fontSize: "0.82rem"
            }}
          >
            {genError}
          </div>
        )}
      </form>
    </Modal>
  );

  if (!dlg) {
    return (
      <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
        <EmptyState
          icon={<MessageSquare size={22} />}
          title="Henüz diyalog eklenmedi"
          description="Sözlüğündeki kelimelerle tek tıkla sesli bir Farsça diyalog üretebilirsin."
          action={
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus size={14} strokeWidth={2} />}
              onClick={() => setGenModalOpen(true)}
            >
              Diyalog Üret
            </Button>
          }
        />
        {generateModal}
      </div>
    );
  }

  const pickDialogue = (id: string) => {
    stopPersianAudio();
    setSpeakingLineIdx(null);
    setSpeakingTokenIdx(null);
    farscaActions.setSelectedDialogue(id);
    setInspectedWordId(null);
    setInspectedUnknownToken(null);
  };

  const handleSpeakDialogueLine = (
    lineIdx: number,
    speakText: string,
    tokens: Array<{ surface: string }>
  ) => {
    if (tokens.length === 0) {
      void farscaActions.speakToggle(speakText);
      return;
    }
    const weights = tokens.map((t) => Math.max(2, t.surface.length + 1));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    setSpeakingLineIdx(lineIdx);
    setSpeakingTokenIdx(0);

    void farscaActions
      .speakToggle(speakText, undefined, (ratio) => {
        if (ratio >= 1) {
          setSpeakingTokenIdx(tokens.length - 1);
          return;
        }
        const target = ratio * totalWeight;
        let acc = 0;
        let picked = 0;
        for (let i = 0; i < weights.length; i += 1) {
          acc += weights[i]!;
          if (target <= acc) {
            picked = i;
            break;
          }
        }
        setSpeakingTokenIdx(picked);
      })
      .finally(() => {
        setSpeakingLineIdx((cur) => (cur === lineIdx ? null : cur));
        setSpeakingTokenIdx(null);
      });
  };

  const inspectKnownWord = (wordId: string) => {
    setInspectedUnknownToken(null);
    setInspectedWordId(wordId);
    const w = curriculum.words.find((x) => x.id === wordId);
    if (w) farscaActions.speak(getWordDisplay(w, register).fa);
  };

  const inspectUnknownToken = (cleanToken: string) => {
    if (!cleanToken) return;
    setInspectedWordId(null);
    setInspectedUnknownToken(cleanToken);
    farscaActions.speak(cleanToken);
  };

  return (
    <div className="fa-page" data-fa-scale={progress.settings.persianFontScale}>
      <div className="fa-page-toolbar">
        <div className="fa-page-toolbar-left">
          <div className="fa-header-select">
            <Select
              value={dlg.id}
              backdrop
              onChange={pickDialogue}
              options={dialogues.map((d, idx) => ({
                value: d.id,
                label: `${idx + 1}. ${d.title}`,
                description: `${d.level} · ${d.lines.length} satır`
              }))}
            />
          </div>
          {dlg.source === "ai" && (
            <Tooltip content="Bu diyaloğu sil" placement="bottom">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                aria-label="Diyaloğu sil"
                onClick={() => void handleDeleteCurrentDialogue()}
              >
                <Trash2 size={14} strokeWidth={1.8} />
              </Button>
            </Tooltip>
          )}
        </div>

        <Button
          variant="primary"
          size="sm"
          leftIcon={<Plus size={14} strokeWidth={2} />}
          onClick={() => setGenModalOpen(true)}
        >
          Diyalog Üret
        </Button>
      </div>

      <div className="fa-grid-12">
        <FarscaPanel
          className="fa-col-8"
          title={dlg.title}
          description={
            dlg.description ||
            (register === "spoken" ? "Konuşma dili görünümü" : "Kitap dili görünümü")
          }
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
              const isSpkA = idx % 2 === 0;
              const tokens = tokenizeLine(line, register, curriculum.words);
              return (
                <div
                  key={idx}
                  className={`fa-script-row${speakingLineIdx === idx ? " is-playing" : ""}`}
                >
                  <div className="fa-reader-controls">
                    <span className={`fa-speaker-badge ${isSpkA ? "is-a" : "is-b"}`}>
                      {line.speaker}
                    </span>
                    <Tooltip content="Dinle · Tekrar tıkla: yavaş (0.75x)" placement="top">
                      <Button
                        variant="secondary"
                        size="sm"
                        iconOnly
                        onClick={() => handleSpeakDialogueLine(idx, speakText, tokens)}
                        aria-label="Satırı dinle"
                      >
                        <SpeakerIcon size={15} />
                      </Button>
                    </Tooltip>
                  </div>

                  <div className="fa-reader-body">
                    <div className="fa-text fa-sz-lg" lang="fa" dir="rtl">
                      {tokens.map((tok, rIdx) => {
                        const isSelected = tok.wordId
                          ? inspectedWordId === tok.wordId
                          : inspectedUnknownToken === tok.clean;
                        const isSpeaking = speakingLineIdx === idx && speakingTokenIdx === rIdx;
                        return (
                          <button
                            key={`${tok.surface}-${rIdx}`}
                            type="button"
                            className={`fa-reader-token${tok.wordId ? " is-known" : ""}${isSelected ? " is-selected" : ""}${isSpeaking ? " is-speaking" : ""}`}
                            onClick={() =>
                              tok.wordId
                                ? inspectKnownWord(tok.wordId)
                                : inspectUnknownToken(tok.clean)
                            }
                          >
                            {tok.surface}
                          </button>
                        );
                      })}
                    </div>
                    {register === "spoken" && line.spokenFa && line.spokenFa !== line.fa && (
                      <div className="fa-text fa-diff" lang="fa" dir="rtl">
                        Kitap: {line.fa}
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
          title={
            inspectedWord
              ? "Kelime Çözümleyici"
              : inspectedUnknownToken
                ? "Yeni Kelime"
                : `Sözlüğünden Eşleşenler (${dialogueWords.length})`
          }
          description={
            !inspectedWord && !inspectedUnknownToken
              ? "Diyalogda herhangi bir kelimeye tıkla"
              : undefined
          }
          action={
            inspectedWord || inspectedUnknownToken ? (
              <button
                type="button"
                className="fa-link-btn"
                onClick={() => {
                  setInspectedWordId(null);
                  setInspectedUnknownToken(null);
                }}
              >
                Listeye Dön
              </button>
            ) : undefined
          }
          noPadding={!inspectedWord && !inspectedUnknownToken}
        >
          {inspectedWord ? (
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
                      <Tooltip content="Dinle · Tekrar tıkla: yavaş (0.75x)" placement="top">
                        <Button
                          variant="secondary"
                          size="sm"
                          iconOnly
                          onClick={() => farscaActions.speakToggle(d.fa)}
                          aria-label="Dinle"
                        >
                          <SpeakerIcon size={15} />
                        </Button>
                      </Tooltip>
                    </div>
                  </div>

                  <div className="fa-letter-chips is-center">
                    {inspectedWord.letters.map((ch, idx) => (
                      <span key={`${ch}-${idx}`} className="fa-text fa-letter-chip" lang="fa">
                        {ch}
                      </span>
                    ))}
                  </div>

                  {inspectedWord.note && <p className="fa-letter-tip">{inspectedWord.note}</p>}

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
          ) : inspectedUnknownToken ? (
            <div className="fa-stack">
              <div className="fa-letter-stage">
                <div className="fa-text fa-sz-hero" lang="fa">
                  {inspectedUnknownToken}
                </div>
                <div className="fa-actions" style={{ marginTop: 6 }}>
                  <Tooltip content="Dinle · Tekrar tıkla: yavaş (0.75x)" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      onClick={() => farscaActions.speakToggle(inspectedUnknownToken)}
                      aria-label="Dinle"
                    >
                      <SpeakerIcon size={15} />
                    </Button>
                  </Tooltip>
                </div>
              </div>
              <p className="fa-note">
                Bu kelime henüz kişisel sözlüğünde yok. Tek tıkla yapay zeka ile sözlüğüne ve SM-2
                tekrar kuyruğuna ekleyebilirsin.
              </p>
              <Button
                variant="primary"
                size="md"
                loading={addingToken}
                leftIcon={<Plus size={15} strokeWidth={2} />}
                onClick={() => void handleAddUnknownTokenToVocab(inspectedUnknownToken)}
              >
                {addingToken ? "Ekleniyor..." : "AI ile Sözlüğüme Ekle"}
              </Button>
            </div>
          ) : dialogueWords.length === 0 ? (
            <div className="fa-weak-empty">
              Diyalogdaki herhangi bir Farsça kelimeye tıklayarak dinleyebilir ve tek tıkla AI ile
              sözlüğüne ekleyebilirsin.
            </div>
          ) : (
            <Scroll className="fa-scroll-420" fadeEdges>
              <div className="fa-glossary-list">
                {dialogueWords.map((w) => {
                  const d = getWordDisplay(w, register);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      className="fa-glossary-row"
                      onClick={() => inspectKnownWord(w.id)}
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
          )}
        </FarscaPanel>
      </div>

      {generateModal}
    </div>
  );
}

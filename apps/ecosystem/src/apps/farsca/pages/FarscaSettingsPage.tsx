import { useEffect, useState, type FormEvent } from "react";
import { Download, Plus, RefreshCw } from "lucide-react";
import {
  Button,
  Card,
  Input,
  SegmentedControl,
  SettingsList,
  SettingsRow,
  Switch,
  useConfirm,
  useToast
} from "@malik/ui";
import { FarscaPanel } from "../FarscaPanel";
import type { AppRuntimeContext } from "../../../core/types";
import { curriculum, farscaActions, getWeakItems, useFarscaStore } from "../store";
import { SpeakerIcon } from "../icons";
import type { PersianFontScale, PersianVoice, RegisterMode } from "../types";

export function FarscaSettingsPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register, curriculumVersion } = useFarscaStore();
  const confirm = useConfirm();
  const { toast } = useToast();
  const [cacheInfo, setCacheInfo] = useState<{ count: number; dir: string }>({
    count: 0,
    dir: ""
  });
  const [refreshing, setRefreshing] = useState(false);
  const [addingWord, setAddingWord] = useState(false);

  const defaultLessonNum =
    curriculum.lessons[curriculum.lessons.length - 1]?.number ?? Math.max(1, curriculum.lessons.length);

  const [wordFa, setWordFa] = useState("");
  const [wordTranslit, setWordTranslit] = useState("");
  const [wordTr, setWordTr] = useState("");
  const [wordLesson, setWordLesson] = useState(String(defaultLessonNum));

  const isDesktop = ctx.runtime.kind === "desktop";
  const isMobile = ctx.runtime.kind === "mobile";
  const s = progress.settings;
  const weakCount = getWeakItems(progress, register).length;

  useEffect(() => {
    setWordLesson(String(defaultLessonNum));
  }, [defaultLessonNum, curriculumVersion]);

  useEffect(() => {
    if (!isDesktop && !isMobile) return;
    void ctx.services.tts.cacheInfo().then(setCacheInfo).catch(() => null);
  }, [ctx.services.tts, isDesktop, isMobile]);

  const handleClearMistakes = async () => {
    const ok = await confirm({
      title: "Zayıf nokta listesi temizlensin mi?",
      description: `${weakCount} adet hata kaydı sıfırlanacak. SM-2 tekrar kartların korunur.`,
      confirmLabel: "Temizle",
      cancelLabel: "Vazgeç"
    });
    if (!ok) return;
    await farscaActions.clearMistakes();
    toast({ variant: "success", title: "Zayıf nokta listesi temizlendi" });
  };

  const handleClearAudioCache = async () => {
    const res = await ctx.services.tts.clearCache().catch(() => ({ ok: false, removed: 0 }));
    const next = await ctx.services.tts.cacheInfo().catch(() => cacheInfo);
    setCacheInfo(next);
    toast({
      variant: "info",
      title: "Ses önbelleği temizlendi",
      description: `${res.removed} adet .mp3 dosyası silindi.`
    });
  };

  const handleRefreshCurriculum = async () => {
    setRefreshing(true);
    try {
      const res = await farscaActions.refreshCurriculum();
      toast({
        variant: "success",
        title: "Müfredat buluttan yenilendi",
        description: `${res.lessonCount} ders · ${res.wordCount} kelime cihaz önbelleğine ve buluta kaydedildi.`
      });
    } catch (err) {
      toast({
        variant: "danger",
        title: "Müfredat yenilenemedi",
        description: err instanceof Error ? err.message : "Bağlantını kontrol edip tekrar dene."
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportCurriculum = () => {
    try {
      const json = farscaActions.exportCurriculumJson();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `farsca-curriculum-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({
        variant: "success",
        title: "Müfredat dışa aktarıldı",
        description: `${curriculum.lessons.length} ders ve ${curriculum.words.length} kelime indirildi.`
      });
    } catch {
      toast({ variant: "danger", title: "Dışa aktarma başarısız" });
    }
  };

  const handleAddWord = async (e: FormEvent) => {
    e.preventDefault();
    if (!wordFa.trim() || !wordTranslit.trim() || !wordTr.trim()) {
      toast({
        variant: "warning",
        title: "Eksik alan",
        description: "Farsça, okunuş ve Türkçe anlam alanlarını doldur."
      });
      return;
    }

    setAddingWord(true);
    try {
      const lessonNum = Math.max(1, Number.parseInt(wordLesson, 10) || defaultLessonNum || 1);
      const added = await farscaActions.addWord({
        fa: wordFa.trim(),
        translit: wordTranslit.trim(),
        tr: wordTr.trim(),
        lessonId: lessonNum
      });
      setWordFa("");
      setWordTranslit("");
      setWordTr("");
      toast({
        variant: "success",
        title: "Kelime eklendi ve buluta eşitlendi",
        description: `${added.fa} (${added.translit}) — ${added.tr}`
      });
    } catch (err) {
      toast({
        variant: "danger",
        title: "Kelime eklenemedi",
        description: err instanceof Error ? err.message : "Bilinmeyen hata"
      });
    } finally {
      setAddingWord(false);
    }
  };

  return (
    <div className="fa-page" data-fa-scale={s.persianFontScale}>
      <Card
        variant="header"
        kicker="AYARLAR · FARSÇA STÜDYOSU"
        title="Farsça Stüdyosu Ayarları"
        description="Farsça metin ölçeği, seslendirme hızı ve çalışma davranışları; tüm tercihler cihazların arasında eşitlenir."
      />

      <div className="fa-stack">
        <FarscaPanel title="Müfredat & Kelime Yönetimi (Bulut + Önbellek)" noPadding>
          <SettingsList>
            <SettingsRow
              label="Müfredat Durumu"
              description={`${curriculum.lessons.length} ders · ${curriculum.words.length} kelime${curriculum.meta.lastUpdated ? ` · Güncelleme: ${curriculum.meta.lastUpdated}` : ""}`}
              control={
                <div className="fa-row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<RefreshCw size={14} />}
                    loading={refreshing}
                    onClick={() => void handleRefreshCurriculum()}
                  >
                    Buluttan Yenile
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Download size={14} />}
                    onClick={handleExportCurriculum}
                  >
                    Dışa Aktar (.json)
                  </Button>
                </div>
              }
            />
          </SettingsList>

          <form
            onSubmit={(e) => void handleAddWord(e)}
            style={{
              padding: "14px 16px 16px",
              borderTop: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
              gap: 10
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>
              Hızlı Kelime Ekle
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                gap: 8
              }}
            >
              <Input
                value={wordFa}
                onChange={(e) => setWordFa(e.target.value)}
                placeholder="Farsça (ör. کتاب)"
                dir="rtl"
                aria-label="Farsça kelime"
              />
              <Input
                value={wordTranslit}
                onChange={(e) => setWordTranslit(e.target.value)}
                placeholder="Okunuş (ör. ketâb)"
                aria-label="Okunuş"
              />
              <Input
                value={wordTr}
                onChange={(e) => setWordTr(e.target.value)}
                placeholder="Türkçe anlam"
                aria-label="Türkçe anlam"
              />
              <Input
                type="number"
                min={1}
                value={wordLesson}
                onChange={(e) => setWordLesson(e.target.value)}
                placeholder="Ders No"
                aria-label="Ders numarası"
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                leftIcon={<Plus size={14} />}
                loading={addingWord}
              >
                Kelimeyi Ekle & Eşitle
              </Button>
            </div>
          </form>
        </FarscaPanel>

        <FarscaPanel title="Tipografi & Dil Biçimi" noPadding>
          <SettingsList>
            <SettingsRow
              label="Farsça Yazı Boyutu"
              description="Tüm ders, kart ve diyaloglardaki Farsça (Vazirmatn) metin ölçeği."
              control={
                <SegmentedControl
                  value={s.persianFontScale}
                  onChange={(v) =>
                    void farscaActions.updateSettings({
                      persianFontScale: v as PersianFontScale
                    })
                  }
                  options={[
                    { value: "normal", label: "Normal" },
                    { value: "large", label: "Büyük" },
                    { value: "xlarge", label: "Çok Büyük" }
                  ]}
                />
              }
            />
            <SettingsRow
              label="Varsayılan Dil Biçimi"
              description="Açılışta resmî kitap dili veya günlük İran konuşma dili (Mohāverei)."
              control={
                <SegmentedControl
                  value={s.defaultRegister}
                  onChange={(v) =>
                    void farscaActions.updateSettings({
                      defaultRegister: v as RegisterMode
                    })
                  }
                  options={[
                    { value: "formal", label: "Kitap Dili" },
                    { value: "spoken", label: "Konuşma Dili" }
                  ]}
                />
              }
            />
          </SettingsList>
        </FarscaPanel>

        <FarscaPanel title="Seslendirme (İran Farsçası Neural TTS)" noPadding>
          <SettingsList>
            <SettingsRow
              label="Farsça Yapay Zekâ Sesi"
              description="Microsoft Edge Neural İran Farsçası kadın (Dilara) veya erkek (Farid) sesi."
              control={
                <div className="fa-row">
                  <SegmentedControl
                    value={s.voice}
                    onChange={(v) => {
                      const voice = v as PersianVoice;
                      void farscaActions.updateSettings({ voice });
                      void farscaActions.speak("سلام! این کتاب فارسی است.", undefined, voice);
                    }}
                    options={[
                      { value: "fa-IR-DilaraNeural", label: "Dilara (Kadın)" },
                      { value: "fa-IR-FaridNeural", label: "Farid (Erkek)" }
                    ]}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<SpeakerIcon size={16} />}
                    onClick={() => void farscaActions.speak("سلام! این کتاب فارسی است.")}
                  >
                    Dene
                  </Button>
                </div>
              }
            />
            <SettingsRow
              label="Varsayılan Seslendirme Hızı"
              description="Tüm kelime ve cümle dinlemelerindeki okuma hızı."
              control={
                <SegmentedControl
                  value={String(s.speechRate)}
                  onChange={(v) => void farscaActions.updateSettings({ speechRate: Number(v) })}
                  options={[
                    { value: "0.75", label: "0.75x" },
                    { value: "0.9", label: "0.9x" },
                    { value: "1", label: "1.0x" }
                  ]}
                />
              }
            />
            {(isDesktop || isMobile) && (
              <SettingsRow
                label="Ses Önbelleği"
                description={`${cacheInfo.count} adet çevrimdışı .mp3 telaffuz dosyası önbellekte.`}
                control={
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={cacheInfo.count === 0}
                    onClick={() => void handleClearAudioCache()}
                  >
                    Önbelleği Temizle
                  </Button>
                }
              />
            )}
          </SettingsList>
        </FarscaPanel>

        <FarscaPanel title="Çalışma Davranışı" noPadding>
          <SettingsList>
            <Switch
              label="Alıştırmalarda Otomatik Seslendirme"
              description="Yeni kelime kartı açıldığında (veya ters yönde çevrildiğinde) sesi otomatik çal."
              checked={s.autoAudioSrs}
              onChange={(checked) =>
                void farscaActions.updateSettings({ autoAudioSrs: checked })
              }
            />
            <Switch
              label="Diyaloglarda Türkçe Çeviri Varsayılanı"
              description="Okuma & Diyalog açıldığında Türkçe çeviri satırları açık gelsin."
              checked={s.readerShowTrDefault}
              onChange={(checked) =>
                void farscaActions.updateSettings({ readerShowTrDefault: checked })
              }
            />
            <SettingsRow
              label="Zayıf Nokta Listesi"
              description={`${weakCount} adet hata kaydı alıştırma kuyruğunda öncelikli tutuluyor.`}
              control={
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={weakCount === 0}
                  onClick={() => void handleClearMistakes()}
                >
                  Listeyi Temizle
                </Button>
              }
            />
          </SettingsList>
        </FarscaPanel>
      </div>
    </div>
  );
}

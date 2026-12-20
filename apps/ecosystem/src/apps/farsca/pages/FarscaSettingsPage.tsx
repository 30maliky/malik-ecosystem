import { useEffect, useState } from "react";
import {
  Card,
  Button,
  SegmentedControl,
  SettingsList,
  SettingsRow,
  Switch,
  useConfirm,
  useToast
} from "@malik/ui";
import { FarscaPanel } from "../FarscaPanel";
import type { AppRuntimeContext } from "../../../core/types";
import { farscaActions, getWeakItems, useFarscaStore } from "../store";
import { SpeakerIcon } from "../icons";
import type { PersianFontScale, PersianVoice, RegisterMode } from "../types";

export function FarscaSettingsPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, register } = useFarscaStore();
  const confirm = useConfirm();
  const { toast } = useToast();
  const [cacheInfo, setCacheInfo] = useState<{ count: number; dir: string }>({
    count: 0,
    dir: ""
  });

  const isDesktop = ctx.runtime.kind === "desktop";
  const s = progress.settings;
  const weakCount = getWeakItems(progress, register).length;

  useEffect(() => {
    if (!isDesktop) return;
    void ctx.services.tts.cacheInfo().then(setCacheInfo).catch(() => null);
  }, [ctx.services.tts, isDesktop]);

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

  return (
    <div className="fa-page" data-fa-scale={s.persianFontScale}>
      <Card variant="header"
        kicker="AYARLAR · FARSÇA STÜDYOSU"
        title="Farsça Stüdyosu Ayarları"
        description="Farsça metin ölçeği, seslendirme hızı ve çalışma davranışları; tüm tercihler cihazların arasında eşitlenir."
      />

      <div className="fa-stack">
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
            {isDesktop && (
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

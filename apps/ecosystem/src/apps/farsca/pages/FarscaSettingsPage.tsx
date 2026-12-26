import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import {
  Button,
  SegmentedControl,
  SettingsList,
  SettingsRow,
  Switch,
  Tooltip,
  useConfirm,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import {
  curriculum,
  farscaActions,
  initFarscaStore,
  useFarscaStore
} from "../store";
import { SpeakerIcon } from "../icons";
import type { PersianFontScale, PersianVoice, RegisterMode } from "../types";

const PREVIEW_SAMPLE: Record<RegisterMode, { fa: string; translit: string; tr: string }> = {
  formal: {
    fa: "سلام! خوش آمدید.",
    translit: "salâm! xoş âmadid.",
    tr: "Kitap dili"
  },
  spoken: {
    fa: "سلام! خوش اومدین.",
    translit: "salâm! xoş umadin.",
    tr: "Konuşma dili"
  }
};

const SCALE_PREVIEW_PX: Record<PersianFontScale, string> = {
  normal: "1.2rem",
  large: "1.55rem",
  xlarge: "1.95rem"
};

export function FarscaSettingsPage({ ctx: _ctx }: { ctx: AppRuntimeContext }) {
  const { progress, curriculumVersion } = useFarscaStore();
  const confirm = useConfirm();
  const { toast } = useToast();
  const [refreshing, setRefreshing] = useState(false);

  const s = progress.settings;
  const preview = PREVIEW_SAMPLE[s.defaultRegister] ?? PREVIEW_SAMPLE.formal;
  const fontSize = SCALE_PREVIEW_PX[s.persianFontScale] ?? SCALE_PREVIEW_PX.large;

  useEffect(() => {
    void initFarscaStore();
  }, []);

  const handleRefreshCurriculum = async () => {
    setRefreshing(true);
    try {
      const res = await farscaActions.refreshCurriculum();
      toast({
        variant: "success",
        title: "Müfredat güncellendi",
        description: `${res.lessonCount} ders · ${res.letterCount}/32 harf · ${res.wordCount} kelime`
      });
    } catch (err) {
      toast({
        variant: "danger",
        title: "Müfredat yenilenemedi",
        description: err instanceof Error ? err.message : "İnternet bağlantını kontrol et."
      });
    } finally {
      setRefreshing(false);
    }
  };

  const handleResetProgress = async () => {
    const ok = await confirm({
      title: "Farsça ilerlemesi sıfırlansın mı?",
      description:
        "Tüm kart tekrar geçmişi ve tamamlanan ders kayıtları buluttan silinir; müfredat korunur.",
      confirmLabel: "Sıfırla",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await farscaActions.resetAllProgress();
    toast({ variant: "success", title: "Farsça ilerlemesi sıfırlandı" });
  };

  void curriculumVersion;
  const summary = `${curriculum.lessons.length} ders · ${curriculum.letters.length}/32 harf · ${curriculum.words.length} kelime`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }} data-fa-scale={s.persianFontScale}>
      <div className="fa-settings-preview">
        <div className="fa-settings-preview-meta">
          <span className="fa-settings-preview-translit">{preview.translit}</span>
          <span className="fa-settings-preview-tr">{preview.tr}</span>
        </div>
        <div className="fa-settings-preview-right">
          <span
            className="fa-text fa-settings-preview-fa"
            lang="fa"
            dir="rtl"
            style={{ fontSize }}
          >
            {preview.fa}
          </span>
          <Tooltip content="Örneği dinle" placement="top">
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              aria-label="Örneği dinle"
              onClick={() => void farscaActions.speak(preview.fa)}
            >
              <SpeakerIcon size={15} />
            </Button>
          </Tooltip>
        </div>
      </div>

      <SettingsList>
        <SettingsRow
          label="Yazı Boyutu"
          control={
            <SegmentedControl
              value={s.persianFontScale}
              onChange={(v) =>
                void farscaActions.updateSettings({ persianFontScale: v as PersianFontScale })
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
          label="Dil Biçimi"
          control={
            <SegmentedControl
              value={s.defaultRegister}
              onChange={(v) =>
                void farscaActions.updateSettings({ defaultRegister: v as RegisterMode })
              }
              options={[
                { value: "formal", label: "Kitap" },
                { value: "spoken", label: "Konuşma" }
              ]}
            />
          }
        />
        <SettingsRow
          label="Ses Profili"
          control={
            <SegmentedControl
              value={s.voice}
              onChange={(v) => {
                const voice = v as PersianVoice;
                void farscaActions.updateSettings({ voice });
                void farscaActions.speak(preview.fa, undefined, voice);
              }}
              options={[
                { value: "fa-IR-DilaraNeural", label: "Dilara" },
                { value: "fa-IR-FaridNeural", label: "Farid" }
              ]}
            />
          }
        />
        <SettingsRow
          label="Okuma Hızı"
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
        <Switch
          label="Kartlarda Otomatik Ses"
          checked={s.autoAudioSrs}
          onChange={(checked) => void farscaActions.updateSettings({ autoAudioSrs: checked })}
        />
        <Switch
          label="Diyaloglarda Türkçe Çeviri"
          checked={s.readerShowTrDefault}
          onChange={(checked) =>
            void farscaActions.updateSettings({ readerShowTrDefault: checked })
          }
        />
      </SettingsList>

      <SettingsList>
        <SettingsRow
          label="Bulut Müfredat"
          description={summary}
          control={
            <Button
              variant="secondary"
              size="sm"
              loading={refreshing}
              leftIcon={<RotateCw size={13} strokeWidth={1.8} />}
              onClick={() => void handleRefreshCurriculum()}
            >
              Yenile
            </Button>
          }
        />
        <SettingsRow
          label="İlerlemeyi Sıfırla"
          description="Tüm kart geçmişini temizler."
          control={
            <Button variant="danger" size="sm" onClick={() => void handleResetProgress()}>
              Sıfırla
            </Button>
          }
        />
      </SettingsList>
    </div>
  );
}

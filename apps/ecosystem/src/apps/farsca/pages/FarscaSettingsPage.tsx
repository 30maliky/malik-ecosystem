import { useEffect, useState } from "react";
import { Check, ExternalLink, RotateCw, Sparkles } from "lucide-react";
import {
  Button,
  Input,
  SegmentedControl,
  SettingsList,
  SettingsRow,
  Switch,
  Tooltip,
  useConfirm,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { getGeminiApiKey, setGeminiApiKey, testGeminiApiKey } from "../ai";
import { SpeakerIcon } from "../icons";
import {
  curriculum,
  farscaActions,
  initFarscaStore,
  useFarscaStore
} from "../store";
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
  const [geminiKey, setGeminiKey] = useState("");
  const [keyLoaded, setKeyLoaded] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);

  const s = progress.settings;
  const preview = PREVIEW_SAMPLE[s.defaultRegister] ?? PREVIEW_SAMPLE.formal;
  const fontSize = SCALE_PREVIEW_PX[s.persianFontScale] ?? SCALE_PREVIEW_PX.large;

  useEffect(() => {
    void initFarscaStore();
    void getGeminiApiKey().then((k) => {
      setGeminiKey(k);
      setKeyLoaded(true);
    });
  }, []);

  const handleSaveGeminiKey = async () => {
    setSavingKey(true);
    try {
      await setGeminiApiKey(geminiKey);
      toast({
        variant: "success",
        title: geminiKey.trim() ? "Gemini API anahtarı kaydedildi" : "Gemini API anahtarı temizlendi",
        description: geminiKey.trim()
          ? "Tüm cihazlarınla (PC & Android) otomatik eşitlenir."
          : undefined
      });
    } finally {
      setSavingKey(false);
    }
  };

  const handleTestGeminiKey = async () => {
    const trimmed = geminiKey.trim();
    if (!trimmed) {
      toast({ variant: "warning", title: "Önce bir Gemini API anahtarı gir" });
      return;
    }
    setTestingKey(true);
    try {
      const res = await testGeminiApiKey(trimmed);
      if (res.ok) {
        await setGeminiApiKey(trimmed);
        toast({
          variant: "success",
          title: "Bağlantı başarılı",
          description: "Gemini Flash hazır ve anahtar kaydedildi."
        });
      } else {
        toast({
          variant: "danger",
          title: "Anahtar doğrulanamadı",
          description: res.error
        });
      }
    } finally {
      setTestingKey(false);
    }
  };

  const handleRefreshCurriculum = async () => {
    setRefreshing(true);
    try {
      const res = await farscaActions.refreshCurriculum();
      toast({
        variant: "success",
        title: "Dil çekirdeği güncellendi",
        description: `${res.letterCount}/32 harf · ${res.verbCount} fiil · ${res.wordCount} kişisel kelime`
      });
    } catch (err) {
      toast({
        variant: "danger",
        title: "Dil çekirdeği yenilenemedi",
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
        "Tüm kart tekrar geçmişin ve hata kayıtların silinir; kişisel sözlüğün ve diyalogların korunur.",
      confirmLabel: "Sıfırla",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await farscaActions.resetAllProgress();
    toast({ variant: "success", title: "Farsça ilerlemesi sıfırlandı" });
  };

  void curriculumVersion;
  const summary = `${curriculum.letters.length}/32 harf · ${curriculum.words.length} kelime · ${curriculum.dialogues.length} diyalog · ${curriculum.verbs.length} fiil`;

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
        <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <Sparkles size={15} strokeWidth={1.8} style={{ color: "var(--accent)" }} />
              <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Yapay Zeka (Gemini Flash)</span>
            </div>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontSize: "0.78rem",
                color: "var(--accent-text)",
                textDecoration: "none"
              }}
            >
              Ücretsiz anahtar al
              <ExternalLink size={12} strokeWidth={1.8} />
            </a>
          </div>
          <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
            Kelime ekleme, prompt ile düzenleme ve diyalog üretimi için Google AI Studio ücretsiz API
            anahtarını gir. Yalnızca senin private bulut hesabında saklanır.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <Input
                type="password"
                placeholder={keyLoaded ? "AQ... veya AIzaSy..." : "Yükleniyor..."}
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                aria-label="Gemini API Anahtarı"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={testingKey}
              onClick={() => void handleTestGeminiKey()}
            >
              Test Et
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={savingKey}
              leftIcon={<Check size={14} strokeWidth={2} />}
              onClick={() => void handleSaveGeminiKey()}
            >
              Kaydet
            </Button>
          </div>
        </div>
      </SettingsList>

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
          label="Dil Çekirdeği"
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
          description="Sadece kart tekrar geçmişini temizler; sözlüğün korunur."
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

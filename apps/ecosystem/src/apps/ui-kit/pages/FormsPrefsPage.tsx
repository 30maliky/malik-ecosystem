import { useState } from "react";
import { z } from "zod";
import {
  Button,
  Checkbox,
  ColorSwatches,
  DEFAULT_COLOR_SWATCHES,
  Form,
  FormActions,
  FormField,
  FormRow,
  Input,
  Rating,
  Select,
  SettingsList,
  SettingsRow,
  ShortcutRecorder,
  Switch,
  Textarea,
  useToast,
  useZodForm
} from "@malik/ui";
import { CodeSnippet } from "../CodeSnippet";
import "../ui-kit.css";

const recordSchema = z.object({
  title: z.string().trim().min(3, "Başlık en az 3 karakter olmalıdır."),
  category: z.string().min(1, "Bir kategori seçmelisin."),
  summary: z.string().trim().min(8, "Açıklama en az 8 karakter olmalıdır."),
  accepted: z.boolean().refine((v) => v === true, "Devam etmek için onayla.")
});

type RecordValues = z.infer<typeof recordSchema>;

const INITIAL_VALUES: RecordValues = {
  title: "",
  category: "farsca",
  summary: "",
  accepted: false
};

const CATEGORIES = [
  { value: "farsca", label: "Farsça Çalışma" },
  { value: "downloader", label: "Hızlı İndirici" },
  { value: "pdf", label: "PDF Tools" }
];

export function FormsPrefsPage() {
  const { toast } = useToast();
  const form = useZodForm<RecordValues>(recordSchema, INITIAL_VALUES);

  const [autoBackup, setAutoBackup] = useState(true);
  const [shortcut, setShortcut] = useState<string[]>(["Ctrl", "Shift", "F"]);
  const [accentColor, setAccentColor] = useState(DEFAULT_COLOR_SWATCHES[0]!.value);
  const [difficulty, setDifficulty] = useState(4);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const res = form.validate();
    if (!res.ok) {
      toast({
        title: "Eksik veya hatalı alanlar var",
        description: "Kırmızı ile işaretlenen alanları kontrol et.",
        variant: "warning"
      });
      return;
    }

    toast({
      title: "Form doğrulandı",
      description: `"${res.data.title}" (${res.data.category}) başarıyla kaydedildi.`,
      variant: "success"
    });
    form.reset();
  }

  return (
    <div className="uk-page">
      <header className="uk-head">
        <div className="uk-head-copy">
          <span className="uk-kicker">03 · BİLEŞENLER</span>
          <h1 className="uk-title">Form &amp; Tercihler</h1>
          <p className="uk-lead">
            Zod şema doğrulamalı form yönetimi ve tam genişlikte ayırıcılı masaüstü ayar satırları.
          </p>
        </div>
        <div className="uk-head-meta">
          <span className="uk-meta-chip">useZodForm</span>
          <span className="uk-meta-chip">SettingsList</span>
          <span className="uk-meta-chip">ShortcutRecorder</span>
        </div>
      </header>

      {/* 1. Zod-Validated Form */}
      <section className="uk-section" aria-label="Zod doğrulamalı form">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Form &amp; Zod Doğrulama</h2>
            <p className="uk-section-desc">
              Alanları boş bırakıp <strong>Kaydet</strong>'e basarak canlı doğrulama hatalarını
              test edebilirsin.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <Form onSubmit={handleSubmit}>
            <FormRow columns={2}>
              <FormField
                label="Kayıt Başlığı"
                htmlFor="uk-f-title"
                required
                error={form.errors.title}
              >
                <Input
                  id="uk-f-title"
                  value={form.values.title}
                  hasError={Boolean(form.errors.title)}
                  placeholder="Örn: Bernoulli Denklemi"
                  onChange={(e) => form.setField("title", e.target.value)}
                />
              </FormField>

              <FormField
                label="Hedef Uygulama"
                required
                error={form.errors.category}
              >
                <Select
                  value={form.values.category}
                  options={CATEGORIES}
                  onChange={(v) => form.setField("category", v)}
                />
              </FormField>
            </FormRow>

            <FormField
              label="Kısa Açıklama"
              htmlFor="uk-f-summary"
              required
              error={form.errors.summary}
            >
              <Textarea
                id="uk-f-summary"
                value={form.values.summary}
                hasError={Boolean(form.errors.summary)}
                placeholder="En az 8 karakterlik özet yaz..."
                maxLength={200}
                showCount
                onChange={(e) => form.setField("summary", e.target.value)}
              />
            </FormField>

            <FormField label="Onay" required error={form.errors.accepted}>
              <Checkbox
                variant="card"
                checked={form.values.accepted}
                onChange={(v) => form.setField("accepted", v)}
                label="Yerel SQLite veritabanına kaydı onayla"
                description="Bu alan Zod kuralıyla zorunlu tutulmuştur."
              />
            </FormField>

            <FormActions>
              <Button
                type="button"
                variant="ghost"
                disabled={!form.isDirty}
                onClick={() => form.reset()}
              >
                Sıfırla
              </Button>
              <Button type="submit" variant="primary">
                Kaydet ve Doğrula
              </Button>
            </FormActions>
          </Form>
        </div>
        <CodeSnippet
          code={`const form = useZodForm(recordSchema, INITIAL_VALUES);
const res = form.validate();
if (res.ok) saveRecord(res.data);`}
        />
      </section>

      {/* 2. Preferences & SettingsList */}
      <section className="uk-section" aria-label="Tercihler ve ayar listesi">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Tercihler &amp; Ayar Kontrolleri</h2>
            <p className="uk-section-desc">
              <code>SettingsList</code>, <code>SettingsRow</code>, <code>ShortcutRecorder</code>,{" "}
              <code>ColorSwatches</code> ve <code>Rating</code>.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <SettingsList>
            <Switch
              checked={autoBackup}
              onChange={setAutoBackup}
              label="Otomatik Günlük Yedekleme"
              description="Uygulama kapanırken veritabanının zaman damgalı kopyasını oluştur."
            />

            <SettingsRow
              label="Hızlı Arama Kısayolu"
              description="Tıkla ve istediğin tuş kombinasyonuna bas."
              badge="Klavye"
              control={<ShortcutRecorder value={shortcut} onChange={setShortcut} />}
            />

            <SettingsRow
              label="Kategori Vurgu Rengi"
              description="Etiket ve modül rozetleri için renk paleti."
              control={
                <ColorSwatches
                  value={accentColor}
                  options={DEFAULT_COLOR_SWATCHES}
                  onChange={setAccentColor}
                />
              }
            />

            <SettingsRow
              label="Varsayılan Zorluk Seviyesi"
              description="Yeni eklenen çalışma kartlarının başlangıç derecesi."
              control={<Rating value={difficulty} onChange={setDifficulty} />}
            />
          </SettingsList>
        </div>
        <CodeSnippet
          code={`<SettingsList>
  <Switch checked={autoBackup} onChange={setAutoBackup} label="Otomatik Yedekleme" />
  <SettingsRow label="Kısayol" control={<ShortcutRecorder value={keys} onChange={setKeys} />} />
  <SettingsRow label="Renk" control={<ColorSwatches value={color} options={DEFAULT_COLOR_SWATCHES} onChange={setColor} />} />
  <SettingsRow label="Zorluk" control={<Rating value={diff} onChange={setDiff} />} />
</SettingsList>`}
        />
      </section>
    </div>
  );
}

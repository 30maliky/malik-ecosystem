import { useState } from "react";
import {
  Checkbox,
  CheckboxGroup,
  DateInput,
  FileDropzone,
  FormField,
  FormRow,
  Input,
  MaskedInput,
  MultiSelect,
  NumberInput,
  OtpInput,
  RadioGroup,
  RangeSlider,
  SegmentedControl,
  Select,
  Switch,
  TagInput,
  Textarea,
  TimeInput,
  useToast
} from "@malik/ui";
import { CodeSnippet } from "../CodeSnippet";
import "../ui-kit.css";

const MODULE_OPTIONS = [
  { value: "farsca", label: "Farsça Çalışma", description: "Kelime & dilbilgisi" },
  { value: "downloader", label: "Hızlı İndirici", description: "Video, ses & dosya indirme" },
  { value: "pdf", label: "PDF Tools", description: "Birleştirme & sıkıştırma" },
  { value: "notlar", label: "Notlar", description: "Yerel Markdown arşivi" }
];

const QUALITY_MODES = [
  { value: "fast", label: "Hızlı" },
  { value: "balanced", label: "Dengeli" },
  { value: "max", label: "Yüksek" }
];

const PLAN_OPTIONS = [
  { value: "local", label: "Yerel SQLite", description: "Bulutsuz, tek dosya malik.db", badge: "Varsayılan" },
  { value: "backup", label: "SQLite + Drive Yedek", description: "Zaman damgalı kopya", badge: "Önerilen" }
];

const FEATURE_OPTIONS = [
  { value: "shortcuts", label: "Klavye Kısayolları", description: "Ctrl+K ve gezinme tuşları" },
  { value: "autosave", label: "Otomatik Kayıt", description: "Değişiklikleri anında diske yaz" }
];

export function InputsPage() {
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [note, setNote] = useState("Auto-grow destekli ve özel ScrollArea ile sarılı metin alanı.");
  const [selectedModule, setSelectedModule] = useState("farsca");
  const [selectedModules, setSelectedModules] = useState<string[]>(["farsca", "downloader"]);
  const [quality, setQuality] = useState("balanced");
  const [tags, setTags] = useState<string[]>(["Farsça", "SQLite", "Offline"]);
  const [storageMode, setStorageMode] = useState("backup");
  const [features, setFeatures] = useState<string[]>(["shortcuts", "autosave"]);
  const [confirmed, setConfirmed] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [minutes, setMinutes] = useState(45);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:30");
  const [score, setScore] = useState(80);
  const [files, setFiles] = useState<File[]>([]);

  return (
    <div className="uk-page">
      <header className="uk-head">
        <div className="uk-head-copy">
          <span className="uk-kicker">02 · BİLEŞENLER</span>
          <h1 className="uk-title">Girdi &amp; Seçim</h1>
          <p className="uk-lead">
            İşletim sisteminden bağımsız, tutarlı kenarlıklı tüm metin, seçim, onay, sayısal,
            tarih/saat ve dosya girdi kontrolleri.
          </p>
        </div>
        <div className="uk-head-meta">
          <span className="uk-meta-chip">15 Kontrol</span>
          <span className="uk-meta-chip">OS Bağımsız</span>
        </div>
      </header>

      {/* 1. Text & Code Inputs */}
      <section className="uk-section" aria-label="Metin ve kod girdileri">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Metin &amp; Kod Girdileri</h2>
            <p className="uk-section-desc">
              <code>Input</code>, <code>MaskedInput</code>, <code>OtpInput</code> ve otomatik
              büyüyen <code>Textarea</code>.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <FormRow columns={2}>
            <FormField label="Standart Girdi (Input)" htmlFor="uk-in-text">
              <Input
                id="uk-in-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Kelime, başlık veya not yaz..."
              />
            </FormField>

            <FormField label="Maskeli Girdi (MaskedInput)" htmlFor="uk-in-phone" hint="0 (5##) ### ## ##">
              <MaskedInput
                id="uk-in-phone"
                mask="0 (5##) ### ## ##"
                value={phone}
                onChange={setPhone}
              />
            </FormField>
          </FormRow>

          <FormRow columns={2}>
            <FormField label="Kod Kutuları (OtpInput)" hint="Ctrl+V yapıştırma ve ok tuşlarını destekler.">
              <OtpInput length={6} alphanumeric value={otp} onChange={setOtp} />
            </FormField>

            <FormField label="Çok Satırlı Not (Textarea)" htmlFor="uk-in-note">
              <Textarea
                id="uk-in-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={240}
                showCount
                copyable
                onClear={() => setNote("")}
              />
            </FormField>
          </FormRow>
        </div>
        <CodeSnippet
          code={`<Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Yaz..." />
<MaskedInput mask="0 (5##) ### ## ##" value={phone} onChange={setPhone} />
<OtpInput length={6} alphanumeric value={otp} onChange={setOtp} />
<Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={240} showCount copyable />`}
        />
      </section>

      {/* 2. Selection Controls */}
      <section className="uk-section" aria-label="Seçim ve etiket kontrolleri">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Seçim, Mod &amp; Etiketler</h2>
            <p className="uk-section-desc">
              <code>Select</code>, <code>MultiSelect</code>, <code>SegmentedControl</code> ve{" "}
              <code>TagInput</code>.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <FormRow columns={2}>
            <FormField label="Tekli Seçim (Select)">
              <Select
                value={selectedModule}
                options={MODULE_OPTIONS}
                searchable
                clearable
                onChange={setSelectedModule}
              />
            </FormField>

            <FormField label="Çoklu Seçim (MultiSelect)">
              <MultiSelect
                values={selectedModules}
                options={MODULE_OPTIONS}
                onChange={setSelectedModules}
              />
            </FormField>
          </FormRow>

          <FormRow columns={2}>
            <FormField label="Hızlı Mod Seçici (SegmentedControl)">
              <SegmentedControl
                value={quality}
                options={QUALITY_MODES}
                onChange={setQuality}
              />
            </FormField>

            <FormField label="Etiket Kutusu (TagInput)" htmlFor="uk-in-tags" hint="Enter veya virgülle ekle.">
              <TagInput id="uk-in-tags" tags={tags} onChange={setTags} />
            </FormField>
          </FormRow>
        </div>
        <CodeSnippet
          code={`<Select value={mod} options={OPTIONS} searchable clearable onChange={setMod} />
<MultiSelect values={mods} options={OPTIONS} onChange={setMods} />
<SegmentedControl value={mode} options={MODES} onChange={setMode} />
<TagInput tags={tags} onChange={setTags} />`}
        />
      </section>

      {/* 3. Choice & Toggle Controls */}
      <section className="uk-section" aria-label="Onay, radyo ve anahtar kontrolleri">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Onay, Radyo &amp; Anahtar</h2>
            <p className="uk-section-desc">
              <code>RadioGroup</code>, <code>CheckboxGroup</code>, <code>Checkbox</code> ve{" "}
              <code>Switch</code>.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <FormRow columns={2}>
            <FormField label="Tekli Seçim Listesi (RadioGroup)">
              <RadioGroup
                name="uk-storage-mode"
                value={storageMode}
                options={PLAN_OPTIONS}
                onChange={setStorageMode}
              />
            </FormField>

            <FormField label="Çoklu Onay Listesi (CheckboxGroup)">
              <CheckboxGroup
                name="uk-features"
                values={features}
                options={FEATURE_OPTIONS}
                onChange={setFeatures}
              />
            </FormField>
          </FormRow>

          <FormRow columns={2}>
            <Checkbox
              variant="card"
              checked={confirmed}
              onChange={setConfirmed}
              label="Kart Onay Kutusu (Checkbox)"
              description="Tekil kritik onaylar için vurgulu kart görünümü."
            />
            <Switch
              checked={soundEnabled}
              onChange={setSoundEnabled}
              label="Sesli Telaffuz (Switch)"
              description="Kelime kartlarında otomatik ses oynatımı."
            />
          </FormRow>
        </div>
        <CodeSnippet
          code={`<RadioGroup name="storage" value={mode} options={PLANS} onChange={setMode} />
<CheckboxGroup name="features" values={features} options={FEATURES} onChange={setFeatures} />
<Checkbox variant="card" checked={ok} onChange={setOk} label="Onayla" />
<Switch checked={sound} onChange={setSound} label="Sesli Telaffuz" />`}
        />
      </section>

      {/* 4. Numeric, Date/Time & File Controls */}
      <section className="uk-section" aria-label="Sayısal, tarih, saat ve dosya kontrolleri">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Sayısal, Tarih/Saat &amp; Dosya</h2>
            <p className="uk-section-desc">
              <code>NumberInput</code>, <code>DateInput</code>, <code>TimeInput</code>,{" "}
              <code>RangeSlider</code> ve <code>FileDropzone</code>.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <FormRow columns={3}>
            <FormField label="Süre (NumberInput)" htmlFor="uk-in-min">
              <NumberInput
                id="uk-in-min"
                value={minutes}
                min={5}
                max={240}
                step={5}
                suffix="dk"
                onChange={setMinutes}
              />
            </FormField>

            <FormField label="Tarih (DateInput)" htmlFor="uk-in-date">
              <DateInput id="uk-in-date" value={date} onChange={setDate} />
            </FormField>

            <FormField label="Saat (TimeInput)" htmlFor="uk-in-time">
              <TimeInput id="uk-in-time" value={time} onChange={setTime} />
            </FormField>
          </FormRow>

          <FormField label="Hedef Oranı (RangeSlider)" htmlFor="uk-in-slider">
            <RangeSlider
              id="uk-in-slider"
              value={score}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={setScore}
            />
          </FormField>

          <FormField label="Dosya Alanı (FileDropzone)" hint="Maksimum 10 MB.">
            <FileDropzone
              files={files}
              maxSizeMb={10}
              onChange={setFiles}
              onError={(msg) =>
                toast({ title: "Dosya kabul edilmedi", description: msg, variant: "danger" })
              }
            />
          </FormField>
        </div>
        <CodeSnippet
          code={`<NumberInput value={min} min={5} max={240} step={5} suffix="dk" onChange={setMin} />
<DateInput value={date} onChange={setDate} />
<TimeInput value={time} onChange={setTime} />
<RangeSlider value={score} min={0} max={100} unit="%" onChange={setScore} />
<FileDropzone files={files} maxSizeMb={10} onChange={setFiles} />`}
        />
      </section>
    </div>
  );
}

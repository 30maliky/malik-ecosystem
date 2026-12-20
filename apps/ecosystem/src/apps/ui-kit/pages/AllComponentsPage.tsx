import { useState } from "react";
import {
  Bell,
  BookOpen,
  Check,
  Inbox,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  Trash2
} from "lucide-react";
import {
  Accordion,
  Badge,
  Button,
  Card,
  Checkbox,
  CheckboxGroup,
  ColorSwatches,
  DataTable,
  DateInput,
  DEFAULT_COLOR_SWATCHES,
  DropdownMenu,
  EmptyState,
  FileDropzone,
  Input,
  LogoLoader,
  MaskedInput,
  Modal,
  MultiSelect,
  NumberInput,
  OtpInput,
  Progress,
  RadioGroup,
  RangeSlider,
  Rating,
  Scroll,
  SegmentedControl,
  Select,
  SettingsList,
  SettingsRow,
  ShortcutRecorder,
  Switch,
  Tabs,
  TagInput,
  Textarea,
  TimeInput,
  Tooltip,
  useConfirm,
  useToast,
  type DataTableColumn
} from "@malik/ui";
import "../ui-kit.css";

interface DemoRow {
  id: string;
  name: string;
  category: string;
  status: "Aktif" | "Bekliyor";
  [key: string]: unknown;
}

const DEMO_ROWS: DemoRow[] = [
  { id: "1", name: "Farsça Ders 15", category: "Dil", status: "Aktif" },
  { id: "2", name: "Hızlı İndirici", category: "Araç", status: "Aktif" },
  { id: "3", name: "Fare Makrosu", category: "Masaüstü", status: "Bekliyor" }
];

const DEMO_COLUMNS: DataTableColumn<DemoRow>[] = [
  { key: "name", header: "Ad", sortable: true },
  { key: "category", header: "Kategori", sortable: true },
  {
    key: "status",
    header: "Durum",
    align: "right",
    render: (row) => (
      <Badge variant={row.status === "Aktif" ? "success" : "neutral"} dot>
        {row.status}
      </Badge>
    )
  }
];

function ShowcaseItem({
  num,
  name,
  desc,
  children
}: {
  num: string;
  name: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <section className="uk-section">
      <div className="uk-section-head">
        <div className="uk-section-titles">
          <h2 className="uk-section-title">{`#${num} · ${name}`}</h2>
          <p className="uk-section-desc">{desc}</p>
        </div>
        <Badge variant="neutral">#{num}</Badge>
      </div>
      <div className="uk-body">{children}</div>
    </section>
  );
}

export function AllComponentsPage() {
  const { toast } = useToast();
  const confirm = useConfirm();

  const [modalOpen, setModalOpen] = useState(false);
  const [text, setText] = useState("Örnek metin");
  const [textarea, setTextarea] = useState("Çok satırlı açıklama alanı...");
  const [numVal, setNumVal] = useState(42);
  const [selectVal, setSelectVal] = useState("farsca");
  const [multiVal, setMultiVal] = useState<string[]>(["farsca", "downloader"]);
  const [checked, setChecked] = useState(true);
  const [checkGroup, setCheckGroup] = useState<string[]>(["a"]);
  const [radioVal, setRadioVal] = useState("local");
  const [switchVal, setSwitchVal] = useState(true);
  const [segVal, setSegVal] = useState("daily");
  const [sliderVal, setSliderVal] = useState(65);
  const [dateVal, setDateVal] = useState("2026-12-20");
  const [timeVal, setTimeVal] = useState("14:30");
  const [tags, setTags] = useState<string[]>(["Farsça", "SM-2"]);
  const [masked, setMasked] = useState("");
  const [otp, setOtp] = useState("123456");
  const [color, setColor] = useState(DEFAULT_COLOR_SWATCHES[0]!.value);
  const [rating, setRating] = useState(4);
  const [shortcut, setShortcut] = useState<string[]>(["Ctrl", "Shift", "K"]);
  const [tab, setTab] = useState("t1");
  const [files, setFiles] = useState<File[]>([]);

  return (
    <div className="uk-page" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Card
        variant="header"
        kicker="UI KIT · TEK SAYFA VİTRİN"
        title="Tüm @malik/ui Bileşenleri (#01 – #30)"
        description="Her bileşeni canlı incele; istemediklerinin numarasını söylemen yeterli."
        badges={<Badge variant="accent">30 Bileşen</Badge>}
      />

      {/* 01 Button */}
      <ShowcaseItem num="01" name="Button" desc="Primary, secondary, ghost ve danger butonlar">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button variant="primary" leftIcon={<Plus size={14} />}>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger" leftIcon={<Trash2 size={14} />}>Danger</Button>
          <Button variant="primary" size="sm">Küçük</Button>
        </div>
      </ShowcaseItem>

      {/* 02 DropdownMenu */}
      <ShowcaseItem num="02" name="DropdownMenu" desc="Portal tabanlı bölümlü açılır aksiyon menüsü">
        <DropdownMenu
          trigger={() => (
            <Button variant="secondary" rightIcon={<MoreHorizontal size={14} />}>
              Menüyü Aç
            </Button>
          )}
          sections={[
            {
              id: "actions",
              label: "İşlemler",
              items: [
                { id: "edit", label: "Düzenle", onSelect: () => toast({ title: "Düzenle seçildi" }) },
                { id: "dup", label: "Çoğalt", onSelect: () => toast({ title: "Çoğalt seçildi" }) }
              ]
            },
            {
              id: "danger",
              items: [
                { id: "del", label: "Sil", danger: true, onSelect: () => toast({ title: "Sil seçildi", variant: "danger" }) }
              ]
            }
          ]}
        />
      </ShowcaseItem>

      {/* 03 Tooltip */}
      <ShowcaseItem num="03" name="Tooltip" desc="Hover ile açılan açıklama ve kısayol balonu">
        <Tooltip content="Örnek ipucu metni" shortcut={["Ctrl", "K"]} placement="top">
          <Button variant="secondary">Üstüne Gel</Button>
        </Tooltip>
      </ShowcaseItem>

      {/* 04 Modal (Modal + useConfirm) */}
      <ShowcaseItem num="04" name="Modal & useConfirm" desc="Tek birleşik Modal modülü: özel pencere ve tek satırlık onay diyaloğu">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            Modalı Aç
          </Button>
          <Button
            variant="danger"
            onClick={async () => {
              const ok = await confirm({
                title: "Örnek onay penceresi",
                description: "Bu işlem geri alınamaz.",
                confirmLabel: "Onayla",
                danger: true
              });
              toast({ title: ok ? "Onaylandı" : "İptal edildi" });
            }}
          >
            Onay Penceresini Test Et
          </Button>
        </div>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Örnek Modal"
          maxWidth={440}
          footer={
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <Button variant="secondary" onClick={() => setModalOpen(false)}>Vazgeç</Button>
              <Button variant="primary" onClick={() => setModalOpen(false)}>Kapat</Button>
            </div>
          }
        >
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.86rem" }}>
            Odak ve scroll kilitli standart pencere bileşeni. Top (başlık), Middle (içerik) ve isteğe bağlı Bottom (aksiyon butonları) yapısını kullanır.
          </p>
        </Modal>
      </ShowcaseItem>

      {/* 05 useToast */}
      <ShowcaseItem num="05" name="ToastProvider / useToast" desc="Köşe bildirimleri">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button size="sm" variant="secondary" leftIcon={<Bell size={13} />} onClick={() => toast({ title: "Bilgi bildirimi", variant: "info" })}>Info</Button>
          <Button size="sm" variant="secondary" leftIcon={<Check size={13} />} onClick={() => toast({ title: "Kaydedildi", variant: "success" })}>Success</Button>
          <Button size="sm" variant="secondary" onClick={() => toast({ title: "Uyarı", variant: "warning" })}>Warning</Button>
          <Button size="sm" variant="danger" onClick={() => toast({ title: "Hata oluştu", variant: "danger" })}>Danger</Button>
        </div>
      </ShowcaseItem>

      {/* 06 CommandPalette */}
      <ShowcaseItem num="06" name="CommandPalette" desc="Ctrl+K hızlı arama ve komut paleti">
        <Button
          variant="secondary"
          leftIcon={<Search size={14} />}
          onClick={() => window.dispatchEvent(new CustomEvent("malik:open-command-palette"))}
        >
          Komut Paletini Aç (Ctrl+K)
        </Button>
      </ShowcaseItem>

      {/* 07 Card (header, summary, outline) */}
      <ShowcaseItem
        num="07"
        name="Card (header · summary · outline)"
        desc="Tek birleşik Card bileşeni: sayfa başlığı, tıklanabilir + tooltipli özet kartı ve her zaman sağa yaslı ders haritası"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div>
            <div style={{ fontSize: "0.72rem", fontWeight: 650, color: "var(--text-muted)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              variant=&quot;header&quot;
            </div>
            <Card
              variant="header"
              kicker="ÖRNEK KICKER"
              title="Örnek Sayfa Başlığı"
              description="Sayfanın kısa alt açıklaması burada yer alır."
              badges={<Badge variant="success" dot>Aktif</Badge>}
              actions={<Button size="sm" variant="primary">Aksiyon</Button>}
            />
          </div>

          <div>
            <div style={{ fontSize: "0.72rem", fontWeight: 650, color: "var(--text-muted)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              variant=&quot;summary&quot; (butonsuz · kart tıklanabilir · hover&apos;da özel tooltip)
            </div>
            <Card
              variant="summary"
              progress={23}
              title="141 kart tekrar bekliyor"
              description="15 ders · 32/32 harf · 115 kelime"
              metrics={[
                { label: "Kalıcı", value: 17, tone: "accent" },
                { label: "Doğruluk", value: "%82", tone: "success" },
                { label: "Tekrar", value: 122 }
              ]}
              onClick={() => toast({ title: "Tekrar ekranına yönlendirildi", variant: "info" })}
              tooltip="Tıklayınca Tekrar ekranına yönlendirir"
            />
          </div>

          <div>
            <div style={{ fontSize: "0.72rem", fontWeight: 650, color: "var(--text-muted)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              variant=&quot;outline&quot; (her zaman içeriğin en sağında · 12px shell boşluğu · uzun listede iç Scroll + fade)
            </div>
            <Card
              variant="outline"
              title="Örnek Ders Haritası"
              badge="1/6"
              maxHeight="220px"
              items={[
                { id: "1", label: "Ders 1 · Giriş (Tamamlandı)", status: "done", onClick: () => toast({ title: "Ders 1 seçildi" }) },
                { id: "2", label: "Ders 2 · Aktif Konu", status: "active", onClick: () => toast({ title: "Ders 2 seçildi" }) },
                { id: "3", label: "Ders 3 · Henüz Girilmedi", status: "default", onClick: () => toast({ title: "Ders 3 seçildi" }) },
                { id: "4", label: "Ders 4 · İlerideki Konu", status: "upcoming", onClick: () => toast({ title: "Ders 4 seçildi" }) },
                { id: "5", label: "Ders 5 · İlerideki Konu", status: "upcoming", onClick: () => toast({ title: "Ders 5 seçildi" }) },
                { id: "6", label: "Ders 6 · İlerideki Konu", status: "upcoming", onClick: () => toast({ title: "Ders 6 seçildi" }) }
              ]}
            >
              <div style={{ padding: "14px 16px", border: "1px dashed var(--border-strong)", borderRadius: 12 }}>
                <p style={{ margin: "0 0 6px", fontSize: "0.86rem", fontWeight: 650, color: "var(--text)" }}>
                  Serbest İçerik Alanı (children)
                </p>
                <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  Sol tarafa geliştirici ne isterse koyabilir (metin, tablo, form, özel tasarım). Sağdaki Outline haritası her zaman en sağda ve global <strong>12px</strong> boşlukla konumlanır.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </ShowcaseItem>

      {/* 08 DataTable */}
      <ShowcaseItem num="08" name="DataTable" desc="Arama, sıralama ve satır tıklamalı tablo">
        <DataTable<DemoRow>
          data={DEMO_ROWS}
          columns={DEMO_COLUMNS}
          rowKey={(r) => r.id}
          searchable
          searchPlaceholder="Tabloda ara..."
          searchFilter={(r, q) => `${r.name} ${r.category}`.toLowerCase().includes(q.toLowerCase())}
        />
      </ShowcaseItem>

      {/* 09 Badge */}
      <ShowcaseItem num="09" name="Badge" desc="Durum ve etiket rozetleri">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Badge variant="neutral">Neutral</Badge>
          <Badge variant="accent">Accent</Badge>
          <Badge variant="success" dot>Success</Badge>
          <Badge variant="warning" dot>Warning</Badge>
          <Badge variant="danger" dot>Danger</Badge>
        </div>
      </ShowcaseItem>

      {/* 10 Progress */}
      <ShowcaseItem num="10" name="Progress" desc="İlerleme çubuğu">
        <Progress value={68} variant="accent" />
      </ShowcaseItem>

      {/* 11 Tabs */}
      <ShowcaseItem num="11" name="Tabs" desc="Sekme çubuğu">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { id: "t1", label: "Genel", icon: <BookOpen size={13} />, content: <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-muted)" }}>Sekme 1 içeriği</p> },
            { id: "t2", label: "Detaylar", icon: <Sparkles size={13} />, content: <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-muted)" }}>Sekme 2 içeriği</p> }
          ]}
        />
      </ShowcaseItem>

      {/* 12 Accordion */}
      <ShowcaseItem num="12" name="Accordion" desc="Açılır-kapanır başlık listesi">
        <Accordion
          items={[
            { id: "a1", title: "Birinci Başlık", subtitle: "Kısa açıklama", badge: "Not", content: <p style={{ margin: 0 }}>Accordion birinci içerik.</p> },
            { id: "a2", title: "İkinci Başlık", content: <p style={{ margin: 0 }}>Accordion ikinci içerik.</p> }
          ]}
        />
      </ShowcaseItem>

      {/* 13 EmptyState */}
      <ShowcaseItem num="13" name="EmptyState" desc="Boş liste / sonuç bulunamadı ekranı">
        <EmptyState
          icon={<Inbox size={26} />}
          title="Henüz kayıt yok"
          description="Yeni bir öğe ekleyerek başlayabilirsin."
          action={<Button size="sm" variant="primary">Yeni Ekle</Button>}
        />
      </ShowcaseItem>

      {/* 14 LogoLoader */}
      <ShowcaseItem num="14" name="LogoLoader" desc="Marka yükleniyor animasyonu">
        <div style={{ display: "flex", justifyContent: "center", padding: 12 }}>
          <LogoLoader inline size={64} label="Yükleniyor..." />
        </div>
      </ShowcaseItem>

      {/* 15 Scroll */}
      <ShowcaseItem num="15" name="Scroll" desc="Tüm ekosistem için tek birleşik kaydırma bileşeni (mode='box' ve mode='window')">
        <div style={{ height: 110, border: "1px solid var(--border)", borderRadius: 10, padding: 10, display: "flex" }}>
          <Scroll>
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} style={{ padding: "4px 0", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Kaydırılabilir satır #{i + 1}
              </div>
            ))}
          </Scroll>
        </div>
      </ShowcaseItem>

      {/* 16 Input */}
      <ShowcaseItem num="16" name="Input" desc="Standart metin girdisi">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Bir şeyler yaz..." />
      </ShowcaseItem>

      {/* 17 Textarea */}
      <ShowcaseItem num="17" name="Textarea" desc="Çok satırlı metin alanı">
        <Textarea value={textarea} onChange={(e) => setTextarea(e.target.value)} rows={3} />
      </ShowcaseItem>

      {/* 18 NumberInput */}
      <ShowcaseItem num="18" name="NumberInput" desc="Artır/azalt butonlu sayısal girdi">
        <NumberInput value={numVal} onChange={setNumVal} min={0} max={100} step={1} />
      </ShowcaseItem>

      {/* 19 Select */}
      <ShowcaseItem num="19" name="Select" desc="Portal tabanlı tekli seçim menüsü">
        <Select
          value={selectVal}
          onChange={setSelectVal}
          options={[
            { value: "farsca", label: "Farsça Stüdyosu" },
            { value: "downloader", label: "Hızlı İndirici" },
            { value: "macro", label: "Fare Makrosu" }
          ]}
        />
      </ShowcaseItem>

      {/* 20 MultiSelect */}
      <ShowcaseItem num="20" name="MultiSelect" desc="Çoklu etiketli seçim menüsü">
        <MultiSelect
          values={multiVal}
          onChange={setMultiVal}
          options={[
            { value: "farsca", label: "Farsça" },
            { value: "downloader", label: "Hızlı İndirici" },
            { value: "macro", label: "Fare Makrosu" }
          ]}
        />
      </ShowcaseItem>

      {/* 21 Checkbox & CheckboxGroup */}
      <ShowcaseItem num="21" name="Checkbox & CheckboxGroup" desc="Tekli ve gruplu onay kutuları">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Checkbox checked={checked} onChange={setChecked} label="Tekli onay kutusu" />
          <CheckboxGroup
            name="demo-checks"
            values={checkGroup}
            onChange={setCheckGroup}
            options={[
              { value: "a", label: "Seçenek A" },
              { value: "b", label: "Seçenek B" }
            ]}
          />
        </div>
      </ShowcaseItem>

      {/* 22 RadioGroup */}
      <ShowcaseItem num="22" name="RadioGroup" desc="Tekli radyo seçim grubu">
        <RadioGroup
          name="demo-radio"
          value={radioVal}
          onChange={setRadioVal}
          options={[
            { value: "local", label: "Yerel Depolama", description: "Çevrimdışı hızlı kayıt" },
            { value: "cloud", label: "Bulut Senkron", description: "Firebase ile otomatik eşitle" }
          ]}
        />
      </ShowcaseItem>

      {/* 23 Switch */}
      <ShowcaseItem num="23" name="Switch" desc="Aç/kapa anahtarı">
        <Switch checked={switchVal} onChange={setSwitchVal} label="Otomatik yedekleme" />
      </ShowcaseItem>

      {/* 24 SegmentedControl */}
      <ShowcaseItem num="24" name="SegmentedControl" desc="Yan yana mod/filtre seçici">
        <SegmentedControl
          value={segVal}
          onChange={setSegVal}
          options={[
            { value: "daily", label: "Günlük" },
            { value: "weekly", label: "Haftalık" },
            { value: "monthly", label: "Aylık" }
          ]}
        />
      </ShowcaseItem>

      {/* 25 RangeSlider */}
      <ShowcaseItem num="25" name="RangeSlider" desc="Değer sürgüsü (slider)">
        <RangeSlider value={sliderVal} onChange={setSliderVal} min={0} max={100} step={5} unit="%" />
      </ShowcaseItem>

      {/* 26 DateInput & TimeInput */}
      <ShowcaseItem num="26" name="DateInput & TimeInput" desc="Portal tabanlı tarih ve saat seçiciler">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <DateInput value={dateVal} onChange={setDateVal} />
          <TimeInput value={timeVal} onChange={setTimeVal} />
        </div>
      </ShowcaseItem>

      {/* 27 TagInput */}
      <ShowcaseItem num="27" name="TagInput" desc="Enter ile etiket ekleme/silme girdisi">
        <TagInput tags={tags} onChange={setTags} placeholder="Etiket ekle..." />
      </ShowcaseItem>

      {/* 28 FileDropzone */}
      <ShowcaseItem num="28" name="FileDropzone" desc="Sürükle-bırak dosya yükleme alanı">
        <FileDropzone files={files} onChange={setFiles} />
      </ShowcaseItem>

      {/* 29 MaskedInput & OtpInput */}
      <ShowcaseItem num="29" name="MaskedInput & OtpInput" desc="Maskeli telefon girdisi ve 6 haneli OTP kodu">
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <MaskedInput value={masked} onChange={setMasked} mask="(999) 999 99 99" placeholder="(5XX) XXX XX XX" />
          <OtpInput value={otp} onChange={setOtp} length={6} />
        </div>
      </ShowcaseItem>

      {/* 30 Preferences: SettingsRow, ColorSwatches, Rating, ShortcutRecorder */}
      <ShowcaseItem num="30" name="SettingsList, SettingsRow, ColorSwatches, Rating & ShortcutRecorder" desc="Ayar ve tercih bileşenleri">
        <SettingsList>
          <SettingsRow
            label="Vurgu Rengi"
            description="ColorSwatches bileşeni"
            control={<ColorSwatches value={color} onChange={setColor} />}
          />
          <SettingsRow
            label="Puanlama"
            description="Rating bileşeni"
            control={<Rating value={rating} onChange={setRating} />}
          />
          <SettingsRow
            label="Kısayol Kaydedici"
            description="ShortcutRecorder bileşeni"
            control={<ShortcutRecorder value={shortcut} onChange={setShortcut} />}
          />
        </SettingsList>
      </ShowcaseItem>
    </div>
  );
}

import { useMemo, useState } from "react";
import {
  Accordion,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Progress,
  Tabs,
  useConfirm,
  useToast,
  type DataTableColumn,
  type DataTableFilterOption
} from "@malik/ui";
import { CodeSnippet } from "../CodeSnippet";
import "../ui-kit.css";

type StudyRow = {
  id: string;
  term: string;
  meaning: string;
  module: "Farsça" | "Sistem" | "PDF Tools";
  level: number;
  status: "Öğrenildi" | "Tekrar" | "Yeni";
  note: string;
};

const INITIAL_ROWS: StudyRow[] = [
  {
    id: "1",
    term: "آسمان (Âsemân)",
    meaning: "Gökyüzü",
    module: "Farsça",
    level: 1,
    status: "Öğrenildi",
    note: "Örnek: آسمان آبی است (Gökyüzü mavidir)."
  },
  {
    id: "2",
    term: "نیرو (Nîrû)",
    meaning: "Kuvvet / Güç",
    module: "Farsça",
    level: 2,
    status: "Tekrar",
    note: "Günlük konuşma ve edebiyatta sıkça geçer."
  },
  {
    id: "3",
    term: "SM-2 Tekrar Algoritması",
    meaning: "Aralıklı tekrar zamanlayıcısı",
    module: "Sistem",
    level: 3,
    status: "Tekrar",
    note: "Unutma eğrisine göre kart aralıklarını dinamik ayarlar."
  },
  {
    id: "4",
    term: "PDF Birleştirme",
    meaning: "Çoklu PDF dosyalarını tek çıktıya birleştirir",
    module: "PDF Tools",
    level: 1,
    status: "Öğrenildi",
    note: "Python arka plan motoruyla 100% çevrimdışı çalışır."
  },
  {
    id: "5",
    term: "کتابخانه (Ketâbhâne)",
    meaning: "Kütüphane",
    module: "Farsça",
    level: 2,
    status: "Yeni",
    note: "کتاب (kitap) + خانه (ev) bileşik ismi."
  },
  {
    id: "6",
    term: "Firebase Bulut Eşitleme",
    meaning: "Masaüstü ve mobil arasında canlı veri senkronizasyonu",
    module: "Sistem",
    level: 3,
    status: "Öğrenildi",
    note: "Çevrimdışı önbellek destekli Firestore mimarisi."
  },
  {
    id: "7",
    term: "Sayfa Ayırma",
    meaning: "Belirli aralıkları ayrı PDF olarak çıkarır",
    module: "PDF Tools",
    level: 1,
    status: "Yeni",
    note: "Aralık formatı: 1-3, 7, 10-12."
  }
];

const ACCORDION_ITEMS = [
  {
    id: "izafe",
    title: "Farsça İzafe (اضافه) Kuralı",
    subtitle: "İsim ve sıfat tamlamalarında bağlantı ünlüsü",
    badge: "Dilbilgisi",
    content: (
      <p style={{ margin: 0 }}>
        İki ismi veya isimle sıfatı bağlamak için ilk kelimenin sonuna kısa <strong>-e</strong>{" "}
        (ünlüyle bitiyorsa <strong>-ye</strong>) sesi eklenir. Örnek: <em>ketâb-e man</em>.
      </p>
    )
  },
  {
    id: "sm2",
    title: "SM-2 Aralıklı Tekrar",
    subtitle: "Uzun süreli hafıza planlaması",
    badge: "Sistem",
    content: (
      <p style={{ margin: 0 }}>
        Her kartın kolaylık katsayısı (ease factor) ve tekrar aralığı <code>1–4</code> puanlarına
        göre otomatik hesaplanır.
      </p>
    )
  },
  {
    id: "sqlite",
    title: "Yerel SQLite Mimarisi",
    subtitle: "Tek dosya, sıfır bulut bağımlılığı",
    badge: "Sistem",
    content: (
      <p style={{ margin: 0 }}>
        Tüm tercihler ve uygulama verileri <code>Documents/MalikEcosystem/malik.db</code> içinde
        saklanır.
      </p>
    )
  }
];

function statusVariant(status: StudyRow["status"]) {
  if (status === "Öğrenildi") return "success" as const;
  if (status === "Tekrar") return "warning" as const;
  return "accent" as const;
}

export function DataLayoutPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState<StudyRow[]>(INITIAL_ROWS);
  const [progress, setProgress] = useState(68);

  const columns = useMemo<DataTableColumn<StudyRow>[]>(
    () => [
      { key: "term", header: "Kayıt", sortable: true },
      { key: "meaning", header: "Açıklama / Anlam", sortable: true },
      { key: "module", header: "Modül", sortable: true },
      {
        key: "level",
        header: "Seviye",
        align: "center",
        sortable: true,
        sortValue: (row) => row.level,
        render: (row) => `Lv. ${row.level}`
      },
      {
        key: "status",
        header: "Durum",
        align: "center",
        sortable: true,
        render: (row) => (
          <Badge variant={statusVariant(row.status)} dot>
            {row.status}
          </Badge>
        )
      }
    ],
    []
  );

  const filters = useMemo<DataTableFilterOption<StudyRow>[]>(
    () => [
      { id: "farsca", label: "Farsça", predicate: (r) => r.module === "Farsça" },
      { id: "sistem", label: "Sistem", predicate: (r) => r.module === "Sistem" },
      { id: "pdf", label: "PDF Tools", predicate: (r) => r.module === "PDF Tools" },
      { id: "review", label: "Tekrar Gerekli", predicate: (r) => r.status === "Tekrar" }
    ],
    []
  );

  return (
    <div className="uk-page">
      <header className="uk-head">
        <div className="uk-head-copy">
          <span className="uk-kicker">05 · BİLEŞENLER</span>
          <h1 className="uk-title">Veri &amp; Düzen</h1>
          <p className="uk-lead">
            Sıralamalı veri tablosu, sekme geçişleri, açılır bilgi kartları, durum rozetleri,
            ilerleme çubukları ve boş durum kutuları.
          </p>
        </div>
        <div className="uk-head-meta">
          <span className="uk-meta-chip">DataTable</span>
          <span className="uk-meta-chip">Card</span>
          <span className="uk-meta-chip">Tabs · Accordion</span>
        </div>
      </header>

      {/* 1. DataTable */}
      <section className="uk-section" aria-label="DataTable bileşeni">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">DataTable</h2>
            <p className="uk-section-desc">
              Arama, tek satır filtre menüsü, toplu seçim (0px kayma), satır genişletme, özel sayfa
              boyutu ve CSV dışa aktarma.
            </p>
          </div>
          {rows.length < INITIAL_ROWS.length && (
            <Button size="sm" variant="ghost" onClick={() => setRows(INITIAL_ROWS)}>
              Silinenleri Geri Yükle
            </Button>
          )}
        </div>

        <div className="uk-body">
          <DataTable
            data={rows}
            columns={columns}
            rowKey={(r) => r.id}
            searchable
            searchPlaceholder="Kayıt, anlam veya modül ara..."
            filters={filters}
            selectable
            columnToggle
            densityToggle
            paginated
            defaultPageSize={5}
            pageSizeOptions={[5, 10, 25]}
            exportFilename="malik-ornek-kayitlar.csv"
            renderExpandedRow={(row) => (
              <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                <strong>Not:</strong> {row.note}
              </p>
            )}
            bulkActions={(selected, clear) => (
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  const ok = await confirm({
                    title: `${selected.length} kayıt silinsin mi?`,
                    description: "Seçili satırlar örnek tablodan kaldırılacak.",
                    confirmLabel: "Sil",
                    danger: true
                  });
                  if (!ok) return;
                  const ids = new Set(selected.map((s) => s.id));
                  setRows((prev) => prev.filter((r) => !ids.has(r.id)));
                  clear();
                  toast({ title: `${selected.length} kayıt silindi`, variant: "danger" });
                }}
              >
                Seçilenleri Sil ({selected.length})
              </Button>
            )}
          />
        </div>
        <CodeSnippet
          code={`<DataTable
  data={rows}
  columns={columns}
  rowKey={(r) => r.id}
  searchable
  selectable
  paginated
  exportFilename="kayitlar.csv"
/>`}
        />
      </section>

      {/* 2. Tabs & Accordion */}
      <section className="uk-section" aria-label="Tabs ve Accordion">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Tabs &amp; Accordion</h2>
            <p className="uk-section-desc">
              Aynı sayfada alt bölüm geçişleri (<code>Tabs</code>) ve açılır bilgi kartları (
              <code>Accordion</code>).
            </p>
          </div>
        </div>

        <div className="uk-split">
          <div className="uk-split-col" style={{ alignItems: "stretch" }}>
            <span className="uk-split-label">Sekmeler (Tabs)</span>
            <Tabs
              defaultValue="genel"
              items={[
                {
                  id: "genel",
                  label: "Genel Bakış",
                  badge: 4,
                  content: (
                    <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      Aktif modüllerin özet metrikleri ve hızlı kısayollar bu sekmede görünür.
                    </p>
                  )
                },
                {
                  id: "kayitlar",
                  label: "Kayıtlar",
                  badge: 128,
                  content: (
                    <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      Yerel SQLite veritabanındaki 128 kayıt tarih ve modül bazlı listelenir.
                    </p>
                  )
                },
                {
                  id: "gecmis",
                  label: "Yedekler",
                  content: (
                    <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      Son yedekleme bugün 14:20 saatinde tamamlandı.
                    </p>
                  )
                },
                { id: "pasif", label: "Pasif", disabled: true }
              ]}
            />
          </div>

          <div className="uk-split-col" style={{ alignItems: "stretch" }}>
            <span className="uk-split-label">Açılır Paneller (Accordion)</span>
            <Accordion items={ACCORDION_ITEMS} defaultOpenIds={["izafe"]} />
          </div>
        </div>
        <CodeSnippet
          code={`<Tabs defaultValue="genel" items={[{ id: "genel", label: "Genel", badge: 4, content: <div /> }]} />
<Accordion items={[{ id: "1", title: "Kural", content: <p>Açıklama</p> }]} />`}
        />
      </section>

      {/* 3. Badge, Progress & EmptyState */}
      <section className="uk-section" aria-label="Badge, Progress ve EmptyState">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Badge, Progress &amp; EmptyState</h2>
            <p className="uk-section-desc">
              Durum rozetleri, belirli/belirsiz ilerleme çubukları ve boş durum kutusu.
            </p>
          </div>
        </div>

        <div className="uk-split">
          <div className="uk-split-col" style={{ alignItems: "stretch", gap: "16px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <Badge variant="neutral">Varsayılan</Badge>
              <Badge variant="accent" dot>
                Aktif
              </Badge>
              <Badge variant="success" dot>
                Senkronize
              </Badge>
              <Badge variant="warning" dot>
                Tekrar
              </Badge>
              <Badge variant="danger" dot>
                Hata
              </Badge>
            </div>

            <div style={{ display: "grid", gap: "10px" }}>
              <Progress value={progress} label="Günlük Farsça Hedefi" variant="accent" />
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                <Button size="sm" variant="secondary" onClick={() => setProgress((v) => Math.max(0, v - 15))}>
                  -15%
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setProgress((v) => Math.min(100, v + 15))}>
                  +15%
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setProgress(100)}>
                  Tamamla
                </Button>
              </div>
              <Progress indeterminate label="Arka plan motoru hazırlanıyor..." size="sm" />
            </div>
          </div>

          <div className="uk-split-col" style={{ alignItems: "stretch", justifyContent: "center" }}>
            <EmptyState
              compact
              title="Henüz kayıt eklenmemiş"
              description="İlk kaydı oluşturarak çalışmaya başlayabilirsin."
              action={
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => toast({ title: "Yeni kayıt aksiyonu", variant: "info" })}
                >
                  Yeni Kayıt Ekle
                </Button>
              }
            />
          </div>
        </div>
        <CodeSnippet
          code={`<Badge variant="success" dot>Senkronize</Badge>
<Progress value={68} label="Günlük Hedef" variant="accent" />
<EmptyState compact title="Henüz kayıt yok" action={<Button variant="primary">Ekle</Button>} />`}
        />
      </section>

      {/* 4. Card (header & summary) */}
      <section className="uk-section" aria-label="Card varyantları">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Card (header &amp; summary)</h2>
            <p className="uk-section-desc">
              Ortak sayfa başlığı (<code>variant=&quot;header&quot;</code>) ve tıklanabilir, özel
              tooltipli özet kartı (<code>variant=&quot;summary&quot;</code>).
            </p>
          </div>
        </div>

        <div className="uk-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Card
            variant="header"
            kicker="MODÜL · ÖRNEK SAYFA"
            title="Çalışma Özeti"
            description="Her yeni uygulama bu ortak başlık, sağ üst rozet ve sağ alt aksiyon ritmini kullanır."
            badges={
              <Badge variant="success" dot>
                Tamamlandı
              </Badge>
            }
            actions={
              <Button
                size="sm"
                variant="primary"
                onClick={() => toast({ title: "Aksiyon tetiklendi", variant: "info" })}
              >
                Yeni Oturum
              </Button>
            }
          />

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
            onClick={() => toast({ title: "Özet kartına tıklandı", variant: "info" })}
            tooltip="Tıklayınca tekrar ekranına yönlendirir"
          />
        </div>

        <CodeSnippet
          code={`<Card variant="header" kicker="MODÜL" title="Başlık" description="Açıklama" />
<Card variant="summary" progress={23} title="141 kart tekrar bekliyor" metrics={[...]} onClick={...} tooltip="Tekrar ekranına git" />`}
        />
      </section>

      {/* 5. Card variant="outline" */}
      <section className="uk-section" aria-label="Card outline varyantı">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Card (variant=&quot;outline&quot;)</h2>
            <p className="uk-section-desc">
              İçeriği sardığında haritayı her zaman sağa sabitler, sol içerikle 24px mesafe bırakır
              ve uzun listelerde kendi içinde <code>Scroll</code> ile kayar.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <Card
            variant="outline"
            title="Konu Haritası"
            badge="4 Konu"
            items={[
              {
                id: "o1",
                label: "Vektörler ve Koordinat Sistemleri",
                status: "done",
                onClick: () => toast({ title: "01 seçildi", variant: "info" })
              },
              {
                id: "o2",
                label: "Tek Boyutta ve İki Boyutta Kinematik",
                status: "active",
                onClick: () => toast({ title: "02 seçildi", variant: "info" })
              },
              {
                id: "o3",
                label: "Newton'un Hareket Yasaları",
                status: "default",
                onClick: () => toast({ title: "03 seçildi", variant: "info" })
              },
              {
                id: "o4",
                label: "İş, Kinetik Enerji ve Korunum",
                status: "upcoming",
                onClick: () => toast({ title: "04 seçildi", variant: "info" })
              }
            ]}
          >
            <div style={{ padding: "14px 16px", border: "1px dashed var(--border-strong)", borderRadius: 12 }}>
              <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                Sol içerik alanı tamamen serbesttir ve <code>minmax(0, 1fr)</code> genişlik alır; sağdaki
                outline paneli her zaman en sağda ve global <code>12px</code> boşlukla yapışkan kalır.
              </p>
            </div>
          </Card>
        </div>

        <CodeSnippet
          code={`<Card variant="outline" title="Konu Kısımları" badge="4 Kısım" items={[...]}>
  {mainContent}
</Card>`}
        />
      </section>
    </div>
  );
}

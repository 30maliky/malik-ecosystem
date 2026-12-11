import { useState } from "react";
import {
  Button,
  DropdownMenu,
  SegmentedControl,
  Switch,
  Tooltip,
  useToast,
  type ButtonSize
} from "@malik/ui";
import { CodeSnippet } from "../CodeSnippet";
import "../ui-kit.css";

const SIZE_OPTIONS = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" }
];

export function ActionsPage() {
  const { toast } = useToast();
  const [btnSize, setBtnSize] = useState<ButtonSize>("md");
  const [btnLoading, setBtnLoading] = useState(false);
  const [btnDisabled, setBtnDisabled] = useState(false);
  const [sortKey, setSortKey] = useState<"recent" | "alpha" | "level">("recent");

  return (
    <div className="uk-page">
      <header className="uk-head">
        <div className="uk-head-copy">
          <span className="uk-kicker">01 · BİLEŞENLER</span>
          <h1 className="uk-title">Buton &amp; Aksiyon</h1>
          <p className="uk-lead">
            Tıklanabilir aksiyon butonları, bağlamsal açılır menüler ve kısayol destekli akıllı
            ipucu balonları.
          </p>
        </div>
        <div className="uk-head-meta">
          <span className="uk-meta-chip">Button</span>
          <span className="uk-meta-chip">DropdownMenu</span>
          <span className="uk-meta-chip">Tooltip</span>
        </div>
      </header>

      {/* 1. Button Interactive Playground */}
      <section className="uk-section" aria-label="Button bileşeni">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Button</h2>
            <p className="uk-section-desc">
              4 anlamsal varyant; boyut, yükleme ve devre dışı durumlarını sağdaki kontrollerden
              canlı dene.
            </p>
          </div>
          <div className="uk-section-controls">
            <SegmentedControl
              value={btnSize}
              options={SIZE_OPTIONS}
              onChange={(v) => setBtnSize(v as ButtonSize)}
            />
            <Switch checked={btnLoading} onChange={setBtnLoading} label="Yükleniyor" />
            <Switch checked={btnDisabled} onChange={setBtnDisabled} label="Pasif" />
          </div>
        </div>

        <div className="uk-stage">
          <Button
            variant="primary"
            size={btnSize}
            loading={btnLoading}
            disabled={btnDisabled}
            onClick={() => toast({ title: "Primary aksiyon", variant: "success", durationMs: 1600 })}
          >
            Primary
          </Button>
          <Button
            variant="secondary"
            size={btnSize}
            loading={btnLoading}
            disabled={btnDisabled}
          >
            Secondary
          </Button>
          <Button
            variant="danger"
            size={btnSize}
            loading={btnLoading}
            disabled={btnDisabled}
          >
            Danger
          </Button>
          <Button
            variant="ghost"
            size={btnSize}
            loading={btnLoading}
            disabled={btnDisabled}
          >
            Ghost
          </Button>
        </div>
        <CodeSnippet
          code={`<Button variant="primary" size="${btnSize}"${btnLoading ? " loading" : ""}${btnDisabled ? " disabled" : ""} onClick={onSave}>
  Kaydet
</Button>`}
        />
      </section>

      {/* 2. DropdownMenu Comparison */}
      <section className="uk-section" aria-label="DropdownMenu bileşeni">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">DropdownMenu</h2>
            <p className="uk-section-desc">
              Gruplu başlıklar, tam genişlikte ayırıcılar, kısayollar ve isteğe bağlı odak
              bulanıklığı (<code>backdrop</code>).
            </p>
          </div>
        </div>

        <div className="uk-split">
          <div className="uk-split-col">
            <span className="uk-split-label">Odak Blurlu (backdrop)</span>
            <p className="uk-split-sub">
              Açıldığında yalnızca buton ve menü net kalır; arka plan kayması ve kısayollar kilitlenir.
            </p>
            <DropdownMenu
              backdrop
              trigger={() => <Button variant="secondary">İşlemler Menüsü</Button>}
              sections={[
                {
                  id: "record",
                  label: "KAYIT İŞLEMLERİ",
                  items: [
                    {
                      id: "edit",
                      label: "Düzenle",
                      shortcut: "E",
                      onSelect: () => toast({ title: "Düzenleme açıldı", variant: "info" })
                    },
                    {
                      id: "duplicate",
                      label: "Kopyasını Oluştur",
                      shortcut: "Ctrl+D",
                      onSelect: () => toast({ title: "Kopya oluşturuldu", variant: "success" })
                    }
                  ]
                },
                {
                  id: "danger",
                  items: [
                    {
                      id: "delete",
                      label: "Kalıcı Olarak Sil",
                      danger: true,
                      onSelect: () => toast({ title: "Silme seçildi", variant: "danger" })
                    }
                  ]
                }
              ]}
            />
          </div>

          <div className="uk-split-col">
            <span className="uk-split-label">Hafif Seçim (blursız)</span>
            <p className="uk-split-sub">
              Araç çubukları ve hızlı sıralama gibi hafif seçimlerde arka planı karartmadan açılır.
            </p>
            <DropdownMenu
              trigger={() => (
                <Button variant="secondary">
                  Sıralama:{" "}
                  {sortKey === "recent" ? "En Yeni" : sortKey === "alpha" ? "Alfabetik" : "Seviye"}
                </Button>
              )}
              sections={[
                {
                  id: "sort",
                  label: "SIRALAMA ÖLÇÜTÜ",
                  items: [
                    {
                      id: "recent",
                      label: "En Yeni",
                      active: sortKey === "recent",
                      onSelect: () => setSortKey("recent")
                    },
                    {
                      id: "alpha",
                      label: "Alfabetik (A–Z)",
                      active: sortKey === "alpha",
                      onSelect: () => setSortKey("alpha")
                    },
                    {
                      id: "level",
                      label: "Zorluk Seviyesi",
                      active: sortKey === "level",
                      onSelect: () => setSortKey("level")
                    }
                  ]
                }
              ]}
            />
          </div>
        </div>
        <CodeSnippet
          code={`<DropdownMenu
  backdrop
  trigger={() => <Button variant="secondary">İşlemler</Button>}
  sections={[{ id: "main", label: "İŞLEMLER", items: [{ id: "edit", label: "Düzenle", shortcut: "E", onSelect }] }]}
/>`}
        />
      </section>

      {/* 3. Tooltip */}
      <section className="uk-section" aria-label="Tooltip bileşeni">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Tooltip</h2>
            <p className="uk-section-desc">
              Portal ile çizilen, ekran kenarından taşmayan ve klavye kısayolu gösterebilen ipucu
              balonu.
            </p>
          </div>
        </div>

        <div className="uk-stage">
          <Tooltip content="Üstte açılır (yer yoksa alta döner)" placement="top">
            <Button variant="secondary" size="sm">
              Üst (Top)
            </Button>
          </Tooltip>
          <Tooltip content="Altta açılır" placement="bottom">
            <Button variant="secondary" size="sm">
              Alt (Bottom)
            </Button>
          </Tooltip>
          <Tooltip content="Solda açılır" placement="left">
            <Button variant="secondary" size="sm">
              Sol (Left)
            </Button>
          </Tooltip>
          <Tooltip content="Sağda açılır" placement="right">
            <Button variant="secondary" size="sm">
              Sağ (Right)
            </Button>
          </Tooltip>
          <Tooltip content="Karanlık / Açık tema" shortcut={["K"]} placement="top">
            <Button variant="primary" size="sm">
              Kısayollu
            </Button>
          </Tooltip>
          <Tooltip content="Anında açılır" shortcut={["Alt", "H"]} placement="top" delayMs={0}>
            <Button variant="ghost" size="sm">
              0ms Gecikmesiz
            </Button>
          </Tooltip>
        </div>
        <CodeSnippet
          code={`<Tooltip content="Karanlık / Açık tema" shortcut={["K"]} placement="top">
  <Button variant="primary">Tema</Button>
</Tooltip>`}
        />
      </section>
    </div>
  );
}

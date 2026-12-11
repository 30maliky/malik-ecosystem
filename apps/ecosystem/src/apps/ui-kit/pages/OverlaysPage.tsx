import { useState } from "react";
import {
  Button,
  Modal,
  useConfirm,
  useToast,
  type ToastPosition,
  type ToastVariant
} from "@malik/ui";
import { CodeSnippet } from "../CodeSnippet";
import "../ui-kit.css";

const TOAST_POSITIONS: { value: ToastPosition; label: string }[] = [
  { value: "top-left", label: "Üst Sol" },
  { value: "top-center", label: "Üst Orta" },
  { value: "top-right", label: "Üst Sağ" },
  { value: "bottom-left", label: "Alt Sol" },
  { value: "bottom-center", label: "Alt Orta" },
  { value: "bottom-right", label: "Alt Sağ" }
];

const TOAST_VARIANTS: { value: ToastVariant; label: string; title: string; desc: string }[] = [
  {
    value: "success",
    label: "Başarılı",
    title: "İşlem tamamlandı",
    desc: "Değişiklikler yerel SQLite veritabanına güvenle kaydedildi."
  },
  {
    value: "info",
    label: "Bilgi",
    title: "Bilgilendirme",
    desc: "Arka plan Python motoru kullanıma hazır."
  },
  {
    value: "warning",
    label: "Uyarı",
    title: "Dikkat gerekiyor",
    desc: "Kaydedilmemiş değişiklikleriniz olabilir."
  },
  {
    value: "danger",
    label: "Hata",
    title: "İşlem başarısız",
    desc: "Beklenmeyen bir hata oluştu, lütfen tekrar deneyin."
  }
];

export function OverlaysPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [modalMode, setModalMode] = useState<"closed" | "info" | "locked" | "wide">("closed");
  const [toastPosition, setToastPosition] = useState<ToastPosition>("bottom-right");

  return (
    <div className="uk-page">
      <header className="uk-head">
        <div className="uk-head-copy">
          <span className="uk-kicker">04 · BİLEŞENLER</span>
          <h1 className="uk-title">Pencere &amp; Bildirim</h1>
          <p className="uk-lead">
            Odak kilitli pencereler, tek satır asenkron onay diyalogları ve 6 ekran konumlu süreli
            bildirim sistemi.
          </p>
        </div>
        <div className="uk-head-meta">
          <span className="uk-meta-chip">Modal</span>
          <span className="uk-meta-chip">useConfirm</span>
          <span className="uk-meta-chip">Toast</span>
        </div>
      </header>

      {/* 1. Modal & useConfirm Split */}
      <section className="uk-section" aria-label="Modal ve useConfirm">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Modal &amp; useConfirm()</h2>
            <p className="uk-section-desc">
              Genel amaçlı pencereler için <code>Modal</code>; hızlı silme/onay soruları için tek
              satır <code>await confirm(...)</code>.
            </p>
          </div>
        </div>

        <div className="uk-split">
          <div className="uk-split-col">
            <span className="uk-split-label">Modal Varyantları</span>
            <p className="uk-split-sub">
              Arka plan bulanıklaştırma, kaydırma kilidi, özel genişlik ve kilitli modda sallanma.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <Button variant="secondary" size="sm" onClick={() => setModalMode("info")}>
                Butonsuz Bilgi
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setModalMode("locked")}>
                Kilitli (Sallanan)
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setModalMode("wide")}>
                Geniş (680px)
              </Button>
            </div>
          </div>

          <div className="uk-split-col">
            <span className="uk-split-label">useConfirm() Kancası</span>
            <p className="uk-split-sub">
              Ayrı state yazmadan her yerden çağrılan asenkron onay penceresi.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  const ok = await confirm({
                    title: "Kaydı kalıcı olarak sil?",
                    description: "Bu işlem geri alınamaz ve yerel veritabanından silinir.",
                    confirmLabel: "Evet, Sil",
                    danger: true
                  });
                  toast({
                    title: ok ? "Silme onaylandı" : "İşlem iptal edildi",
                    variant: ok ? "danger" : "info",
                    position: toastPosition
                  });
                }}
              >
                Silme Onayı
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={async () => {
                  const ok = await confirm({
                    title: "Veritabanı yedeği alınsın mı?",
                    description: "Mevcut malik.db dosyasının tarihli kopyası oluşturulacak.",
                    confirmLabel: "Yedekle"
                  });
                  if (ok) {
                    toast({
                      title: "Yedekleme onaylandı",
                      variant: "success",
                      position: toastPosition
                    });
                  }
                }}
              >
                Standart Onay
              </Button>
            </div>
          </div>
        </div>
        <CodeSnippet
          code={`<Modal open={open} title="Başlık" maxWidth={560} onClose={() => setOpen(false)}>
  <p>İçerik</p>
</Modal>

const ok = await confirm({ title: "Kaydı sil?", danger: true });`}
        />
      </section>

      {/* 2. Toast */}
      <section className="uk-section" aria-label="Toast bildirim sistemi">
        <div className="uk-section-head">
          <div className="uk-section-titles">
            <h2 className="uk-section-title">Toast Bildirimleri</h2>
            <p className="uk-section-desc">
              Konumu seç ve 4 farklı durum bildirimini yönlü giriş-çıkış animasyonuyla dene.
            </p>
          </div>
        </div>

        <div className="uk-body">
          <div className="position-selector" role="group" aria-label="Bildirim konumu">
            {TOAST_POSITIONS.map((pos) => (
              <button
                key={pos.value}
                type="button"
                className={`pos-chip ${toastPosition === pos.value ? "active" : ""}`}
                onClick={() => setToastPosition(pos.value)}
              >
                {pos.label}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {TOAST_VARIANTS.map((item) => (
              <Button
                key={item.value}
                variant="secondary"
                size="sm"
                onClick={() =>
                  toast({
                    title: item.title,
                    description: item.desc,
                    variant: item.value,
                    position: toastPosition,
                    durationMs: 3200
                  })
                }
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>
        <CodeSnippet
          code={`const { toast } = useToast();
toast({ title: "Kaydedildi", variant: "success", position: "${toastPosition}" });`}
        />
      </section>

      {/* Live Modals */}
      <Modal
        open={modalMode === "info"}
        variant="info"
        title="Butonsuz Bilgi Penceresi"
        onClose={() => setModalMode("closed")}
      >
        <p className="modal-copy">
          <code>footer</code> verilmediğinde alt buton barı hiç oluşturulmaz; yalnızca başlık ve
          içerik alanından oluşur.
        </p>
      </Modal>

      <Modal
        open={modalMode === "locked"}
        title="Kritik İşlem Onayı"
        closeOnBackdropClick={false}
        onClose={() => setModalMode("closed")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalMode("closed")}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalMode("closed");
                toast({ title: "Kritik işlem onaylandı", variant: "success", position: toastPosition });
              }}
            >
              Onayla
            </Button>
          </>
        }
      >
        <p className="modal-copy">
          Bu pencerede dışarı tıklama ve <strong>Esc</strong> ile kapatma kapalıdır. Dışarı
          tıkladığında sallanarak reddeder.
        </p>
      </Modal>

      <Modal
        open={modalMode === "wide"}
        title="Geniş Pencere (maxWidth={680})"
        maxWidth={680}
        onClose={() => setModalMode("closed")}
        footer={
          <Button variant="secondary" onClick={() => setModalMode("closed")}>
            Kapat
          </Button>
        }
      >
        <p className="modal-copy">
          Tablo önizlemeleri, kısayol listeleri veya iki sütunlu formlar için <code>maxWidth</code>{" "}
          prop'u ile pencere genişliği serbestçe ayarlanabilir.
        </p>
      </Modal>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { Button, Card, EmptyState, Select, useConfirm, useToast } from "@malik/ui";
import { gymActions, useGymStore } from "../store";
import type { GymProgressPhoto } from "../types";
import "../gym.css";

function todayDateInput(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function compressImageFile(file: File, maxDim = 960, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Dosya okunamadı"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Görsel yüklenemedi"));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas desteklenmiyor"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function GymPhotosPage() {
  const { data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const unit = data.settings.weightUnit;
  const latestWeight = data.bodyEntries[0]?.weightKg;

  const [photos, setPhotos] = useState<GymProgressPhoto[]>([]);
  const [photosLoaded, setPhotosLoaded] = useState(false);
  const [beforePhotoId, setBeforePhotoId] = useState("");
  const [afterPhotoId, setAfterPhotoId] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void gymActions.loadPhotos().then((list) => {
      const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
      setPhotos(sorted);
      setPhotosLoaded(true);
      if (sorted.length >= 2) {
        setBeforePhotoId(sorted[sorted.length - 1]?.id ?? "");
        setAfterPhotoId(sorted[0]?.id ?? "");
      }
    });
  }, []);

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageFile(file);
      const item: GymProgressPhoto = {
        id: `pho-${Date.now()}`,
        date: todayDateInput(),
        dataUrl,
        weightKg: latestWeight
      };
      const next = await gymActions.addPhoto(item, photos);
      setPhotos(next);
      if (next.length >= 2) {
        setAfterPhotoId(item.id);
        if (!beforePhotoId) setBeforePhotoId(next[next.length - 1]?.id ?? "");
      }
      toast({ variant: "success", title: "Gelişim fotoğrafı kaydedildi ve eşitlendi" });
    } catch {
      toast({ variant: "danger", title: "Fotoğraf işlenemedi" });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleDeletePhoto(photo: GymProgressPhoto) {
    const ok = await confirm({
      title: "Fotoğrafı Sil",
      description: `${photo.date} tarihli gelişim fotoğrafı kalıcı olarak silinsin mi?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    const next = await gymActions.deletePhoto(photo.id, photos);
    setPhotos(next);
    toast({ variant: "info", title: "Fotoğraf silindi" });
  }

  const photoOptions = photos.map((p) => ({
    value: p.id,
    label: `${p.date}${p.weightKg ? ` (${p.weightKg} ${unit})` : ""}`
  }));
  const beforePhoto = photos.find((p) => p.id === beforePhotoId) ?? photos[photos.length - 1];
  const afterPhoto = photos.find((p) => p.id === afterPhotoId) ?? photos[0];

  return (
    <div className="gym-page">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => void handlePhotoSelected(e)}
      />

      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · GELİŞİM"
        title="Gelişim Fotoğrafları"
        description="Öncesi / Sonrası karşılaştırması yap; fotoğrafların yalnızca kendi hesabında cihazlar arası senkronize saklanır."
        actions={
          <Button
            variant="primary"
            size="md"
            leftIcon={<Camera size={14} />}
            disabled={uploadingPhoto}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploadingPhoto ? "Yükleniyor..." : "Fotoğraf Ekle"}
          </Button>
        }
      />

      {photosLoaded && photos.length === 0 ? (
        <EmptyState
          icon={<Camera size={28} strokeWidth={1.6} />}
          title="Henüz gelişim fotoğrafı yok"
          description="Aylık veya haftalık fotoğraf ekleyerek Öncesi / Sonrası yan yana karşılaştırma yapabilirsin."
          action={
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Camera size={14} />}
              onClick={() => fileInputRef.current?.click()}
            >
              İlk Fotoğrafı Ekle
            </Button>
          }
        />
      ) : (
        <div className="gym-body-stack">
          {photos.length >= 2 && beforePhoto && afterPhoto && (
            <section className="gym-panel">
              <div className="gym-panel-head">
                <div>
                  <h2 className="gym-panel-title">Öncesi / Sonrası Karşılaştırma</h2>
                  <p className="gym-panel-desc">İki tarihi seçip değişimini yan yana incele</p>
                </div>
              </div>
              <div className="gym-panel-body gym-compare-grid">
                <div className="gym-compare-col">
                  <Select
                    value={beforePhoto.id}
                    options={photoOptions}
                    backdrop
                    onChange={setBeforePhotoId}
                  />
                  <img src={beforePhoto.dataUrl} alt="Öncesi" className="gym-compare-img" />
                </div>
                <div className="gym-compare-col">
                  <Select
                    value={afterPhoto.id}
                    options={photoOptions}
                    backdrop
                    onChange={setAfterPhotoId}
                  />
                  <img src={afterPhoto.dataUrl} alt="Sonrası" className="gym-compare-img" />
                </div>
              </div>
            </section>
          )}

          <div className="gym-photo-grid">
            {photos.map((p) => (
              <div key={p.id} className="gym-photo-card">
                <img src={p.dataUrl} alt={p.date} className="gym-photo-thumb" />
                <div className="gym-photo-foot">
                  <div>
                    <div className="gym-photo-date">{p.date}</div>
                    {p.weightKg && (
                      <div className="gym-photo-weight">
                        {p.weightKg} {unit}
                      </div>
                    )}
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    iconOnly
                    onClick={() => void handleDeletePhoto(p)}
                    aria-label="Fotoğrafı sil"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

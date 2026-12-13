import { useMemo, useState } from "react";
import { Badge, Button, Tooltip, useConfirm, useToast } from "@malik/ui";
import { Cloud, FolderOpen, LogOut, RefreshCw, RotateCw } from "lucide-react";
import { cloudSync, useCloudSyncState } from "../../../core/cloudSync";
import { curriculum as farscaCurriculum, farscaActions, useFarscaStore } from "../../farsca/store";
import { fizikActions, useFizikStore } from "../../fizik/store";
import type { AppRuntimeContext } from "../../../core/types";
import "../settings.css";

interface DatabasePageProps {
  ctx: AppRuntimeContext;
}

export function DatabasePage({ ctx }: DatabasePageProps) {
  const { toast } = useToast();
  const confirm = useConfirm();
  const isDesktop = ctx.runtime.kind === "desktop";
  const [cloudBusy, setCloudBusy] = useState(false);
  const fizikState = useFizikStore();
  const farscaState = useFarscaStore();
  const cloudState = useCloudSyncState();

  const hubs = useMemo(() => {
    const fizikTopics = Object.values(fizikState.topics);
    const fizikQuestions = fizikTopics.reduce((acc, t) => acc + (t.questions?.length || 0), 0);
    const fizikFormulas = fizikTopics.reduce((acc, t) => acc + (t.formulas?.length || 0), 0);

    return [
      {
        id: "fizik",
        name: "Fizik Stüdyosu",
        tag: "PHYS 121",
        path: fizikState.rootDir,
        stats: `${fizikState.index.units.length} ünite · ${fizikTopics.length} konu · ${fizikQuestions} soru · ${fizikFormulas} formül`,
        onOpenFolder: () => void fizikActions.openWorkspaceFolder(),
        onReload: async () => {
          await fizikActions.reloadWorkspace();
          toast({ variant: "info", title: "Fizik içeriği yenilendi" });
        },
        onResetProgress: async () => {
          const ok = await confirm({
            title: "Fizik çalışma ilerlemesi sıfırlansın mı?",
            description:
              "Çözülen sorular ve SM-2 formül tekrar geçmişi buluttaki hesabından da silinir. Konu anlatımları ve sorular silinmez.",
            confirmLabel: "İlerlemeyi Sıfırla",
            danger: true
          });
          if (!ok) return;
          await fizikActions.resetAllProgress();
          toast({ variant: "success", title: "Fizik çalışma ilerlemesi sıfırlandı" });
        }
      },
      {
        id: "farsca",
        name: "Farsça Stüdyosu",
        tag: "Müfredat",
        path: farscaState.curriculumPath,
        stats: `${farscaCurriculum.lessons.length} ders · ${farscaCurriculum.words.length} kelime · ${farscaCurriculum.dialogues.length} diyalog`,
        onOpenFolder: () => {
          const folder = farscaState.curriculumPath
            ? farscaState.curriculumPath.replace(/[\\/][^\\/]+$/, "")
            : "";
          if (folder) void ctx.services.dialog.openPath(folder);
        },
        onReload: async () => {
          const res = await farscaActions.reloadCurriculum();
          toast({
            variant: "info",
            title: "Farsça müfredatı yenilendi",
            description: `${res.lessonCount} ders aktif`
          });
        },
        onResetProgress: async () => {
          const ok = await confirm({
            title: "Farsça çalışma ilerlemesi sıfırlansın mı?",
            description:
              "SRS kart geçmişi, seri, istatistikler ve tamamlanan ders kayıtları buluttaki hesabından da silinir. Müfredat ve ses tercihlerin korunur.",
            confirmLabel: "İlerlemeyi Sıfırla",
            danger: true
          });
          if (!ok) return;
          await farscaActions.resetAllProgress();
          toast({ variant: "success", title: "Farsça çalışma ilerlemesi sıfırlandı" });
        }
      }
    ];
  }, [fizikState, farscaState.curriculumPath, ctx.services.dialog, confirm, toast]);

  async function handleCloudGoogleSignIn() {
    setCloudBusy(true);
    const res = await cloudSync.signInWithGoogle();
    setCloudBusy(false);
    if (res.ok) {
      toast({ title: "Google ile giriş yapıldı, veriler eşitleniyor...", variant: "success" });
    } else {
      toast({ title: "Google ile giriş başarısız", description: res.error, variant: "danger" });
    }
  }

  async function handleCloudSyncNow() {
    setCloudBusy(true);
    await cloudSync.syncNow();
    setCloudBusy(false);
    toast({ title: "Bulut senkronizasyonu tamamlandı", variant: "success" });
  }

  async function handleCloudSignOut() {
    const ok = await confirm({
      title: "Oturum kapatılsın mı?",
      description:
        "Çıkış yaptığında ekosisteme tekrar Google ile giriş yapman gerekir. Bulut verilerin silinmez.",
      confirmLabel: "Çıkış Yap",
      danger: true
    });
    if (!ok) return;
    await cloudSync.signOut();
    toast({ title: "Oturum kapatıldı", variant: "info" });
  }

  const statusVariant =
    cloudState.status === "synced"
      ? "success"
      : cloudState.status === "syncing" || cloudState.status === "connecting"
        ? "accent"
        : cloudState.status === "error"
          ? "danger"
          : "neutral";

  const statusLabel =
    cloudState.status === "synced"
      ? "Bağlı & Senkron"
      : cloudState.status === "syncing"
        ? "Eşitleniyor..."
        : cloudState.status === "connecting"
          ? "Bağlanıyor..."
          : cloudState.status === "signed_out"
            ? "Giriş Bekleniyor"
            : cloudState.status === "error"
              ? "Bağlantı Hatası"
              : "Yapılandırılmadı";

  return (
    <div className="stg-page">
      <header className="stg-head">
        <div className="stg-head-copy">
          <span className="stg-kicker">AYARLAR · HESAP &amp; BULUT</span>
          <h1 className="stg-title">Hesap &amp; Bulut</h1>
          <p className="stg-lead">
            Tüm verilerin Firebase hesabında saklanır; telefon ve bilgisayar arasında gerçek zamanlı
            olarak eşitlenir.
          </p>
        </div>
        <Badge variant={statusVariant} dot>
          {statusLabel}
        </Badge>
      </header>

      <section className="stg-section" aria-label="Google hesabı ve bulut eşitleme">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Google Hesabı</h2>
            <p className="stg-section-desc">
              Oturumun cihazda kalıcı olarak saklanır; yalnızca senin Google hesabın erişebilir.
            </p>
          </div>
        </div>

        <div className="stg-body">
          {cloudState.error && (
            <div className="stg-path-box" style={{ color: "var(--danger)" }}>
              {cloudState.error}
            </div>
          )}

          {cloudState.userUid ? (
            <div style={{ display: "grid", gap: 12 }}>
              <div className="stg-path-box">
                <strong>{cloudState.userEmail}</strong>
                {cloudState.lastSyncedAt
                  ? ` · Son eşitleme: ${new Date(cloudState.lastSyncedAt).toLocaleString("tr-TR")}`
                  : ""}
              </div>
              <div className="stg-actions">
                <Button
                  variant="primary"
                  size="sm"
                  loading={cloudBusy || cloudState.status === "syncing"}
                  leftIcon={<RefreshCw size={14} strokeWidth={1.8} />}
                  onClick={() => void handleCloudSyncNow()}
                >
                  Şimdi Eşitle
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<LogOut size={14} strokeWidth={1.8} />}
                  onClick={() => void handleCloudSignOut()}
                >
                  Çıkış Yap
                </Button>
              </div>
            </div>
          ) : (
            <div className="stg-actions">
              <Button
                variant="primary"
                size="sm"
                loading={cloudBusy}
                leftIcon={<Cloud size={14} strokeWidth={1.8} />}
                onClick={() => void handleCloudGoogleSignIn()}
              >
                Google ile Giriş Yap
              </Button>
            </div>
          )}
        </div>
      </section>

      <section className="stg-section" aria-label="Hub içerikleri ve ilerleme">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Hub İçerikleri &amp; İlerleme</h2>
            <p className="stg-section-desc">
              {isDesktop
                ? "Yerel hub klasörleri değiştiğinde içerik hem PC'de hem telefonda anında güncellenir."
                : "İçeriklerin ve çalışma ilerlemen buluttan gerçek zamanlı olarak eşitlenir."}
            </p>
          </div>
        </div>

        <div className="stg-body">
          <div className="sys-shortcut-list">
            {hubs.map((hub) => (
              <div key={hub.id} className="sys-shortcut-row">
                <div className="sys-shortcut-copy" style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong>{hub.name}</strong>
                    <Badge variant="accent">{hub.tag}</Badge>
                  </div>
                  <span>{hub.stats}</span>
                </div>

                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    flexShrink: 0,
                    flexWrap: "wrap"
                  }}
                >
                  {isDesktop && (
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<FolderOpen size={14} strokeWidth={1.8} />}
                      onClick={hub.onOpenFolder}
                    >
                      Klasörü Aç
                    </Button>
                  )}
                  <Tooltip content="İçeriği yenile" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      aria-label={`${hub.name} yenile`}
                      onClick={() => void hub.onReload()}
                    >
                      <RotateCw size={14} strokeWidth={1.8} />
                    </Button>
                  </Tooltip>
                  <Button variant="danger" size="sm" onClick={() => void hub.onResetProgress()}>
                    İlerlemeyi Sıfırla
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

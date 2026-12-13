import { useCallback, useEffect, useMemo, useState } from "react";
import type { DatabaseInfo } from "@malik/shared";
import {
  Badge,
  Button,
  DataTable,
  Input,
  SettingsList,
  Switch,
  Textarea,
  Tooltip,
  useConfirm,
  useToast,
  type DataTableColumn
} from "@malik/ui";
import { Cloud, CloudOff, FolderOpen, LogOut, RefreshCw, RotateCw } from "lucide-react";
import { cloudSync, useCloudSyncState } from "../../../core/cloudSync";
import { curriculum as farscaCurriculum, farscaActions, useFarscaStore } from "../../farsca/store";
import { fizikActions, useFizikStore } from "../../fizik/store";
import { getAllApps } from "../../../core/registry";
import type { AppRuntimeContext } from "../../../core/types";
import "../settings.css";

interface DatabasePageProps {
  ctx: AppRuntimeContext;
}

type StorageRow = {
  id: string;
  appId: string;
  appName: string;
  key: string;
  sizeBytes: number;
  updatedAt: string;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatabasePage({ ctx }: DatabasePageProps) {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [dbInfo, setDbInfo] = useState<DatabaseInfo | null>(null);
  const [driveInfo, setDriveInfo] = useState<{
    found: boolean;
    rootPath: string | null;
    suggestedBackupDir: string | null;
  }>({ found: false, rootPath: null, suggestedBackupDir: null });
  const [autoBackupOnClose, setAutoBackupOnClose] = useState(false);
  const [rows, setRows] = useState<StorageRow[]>([]);
  const [backingUp, setBackingUp] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const fizikState = useFizikStore();
  const farscaState = useFarscaStore();
  const cloudState = useCloudSyncState();
  const [firebaseConfigInput, setFirebaseConfigInput] = useState("");
  const [cloudBusy, setCloudBusy] = useState(false);
  const [showConfigEditor, setShowConfigEditor] = useState(false);
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const loadAll = useCallback(async () => {
    const [info, drive, autoClose] = await Promise.all([
      ctx.services.db.info().catch(() => null),
      ctx.services.db
        .detectGoogleDrive()
        .catch(() => ({ found: false, rootPath: null, suggestedBackupDir: null })),
      ctx.services.db.getPref<boolean>("auto-backup-on-close").catch(() => null)
    ]);
    setDbInfo(info);
    setDriveInfo(drive);
    if (typeof autoClose === "boolean") setAutoBackupOnClose(autoClose);

    const apps = getAllApps();
    const collected: StorageRow[] = [];
    for (const app of apps) {
      const entries = await ctx.services.storage.list(app.id).catch(() => []);
      for (const entry of entries) {
        collected.push({
          id: `${app.id}:${entry.key}`,
          appId: app.id,
          appName: app.name,
          key: entry.key,
          sizeBytes: entry.sizeBytes,
          updatedAt: entry.updatedAt
        });
      }
    }
    setRows(collected);
  }, [ctx.services.db, ctx.services.storage]);

  useEffect(() => {
    void loadAll();
    const onCloudUpdate = () => void loadAll();
    window.addEventListener("malik:cloud-data-updated", onCloudUpdate);
    return () => window.removeEventListener("malik:cloud-data-updated", onCloudUpdate);
  }, [loadAll]);

  const liveWorkspaces = useMemo(() => {
    const fizikTopics = Object.values(fizikState.topics);
    const fizikQuestions = fizikTopics.reduce((acc, t) => acc + (t.questions?.length || 0), 0);
    const fizikFormulas = fizikTopics.reduce((acc, t) => acc + (t.formulas?.length || 0), 0);
    const baseDir = dbInfo?.dbPath ? dbInfo.dbPath.replace(/[\\/][^\\/]+$/, "") : "";
    const farscaPath = farscaState.curriculumPath || (baseDir ? `${baseDir}\\hubs\\farsca\\curriculum.json` : "");

    return [
      {
        id: "fizik",
        name: "Fizik Stüdyosu",
        tag: "PHYS 121",
        path: fizikState.rootDir || (baseDir ? `${baseDir}\\hubs\\fizik` : "Documents/MalikEcosystem/hubs/fizik"),
        stats: `${fizikState.index.units.length} ünite · ${fizikTopics.length} konu · ${fizikQuestions} soru · ${fizikFormulas} formül`,
        lastUpdated: fizikState.lastLiveUpdateAt
          ? new Date(fizikState.lastLiveUpdateAt).toLocaleTimeString("tr-TR")
          : null,
        onOpenFolder: () => void fizikActions.openWorkspaceFolder(),
        onReload: async () => {
          await fizikActions.reloadWorkspace();
          toast({ variant: "info", title: "Fizik çalışma alanı yenilendi" });
        },
        onResetProgress: async () => {
          const ok = await confirm({
            title: "Fizik çalışma ilerlemesi sıfırlansın mı?",
            description:
              "Çözülen sorular ve SM-2 formül tekrar geçmişi tamamen sıfırlanır. Konu anlatımları, animasyonlar ve sorular silinmez.",
            confirmLabel: "İlerlemeyi Sıfırla",
            danger: true
          });
          if (!ok) return;
          await fizikActions.resetAllProgress();
          await loadAll();
          toast({ variant: "success", title: "Fizik çalışma ilerlemesi sıfırlandı" });
        }
      },
      {
        id: "farsca",
        name: "Farsça Stüdyosu",
        tag: "Müfredat",
        path: farscaPath || "Documents/MalikEcosystem/hubs/farsca/curriculum.json",
        stats: `${farscaCurriculum.lessons.length} ders · ${farscaCurriculum.words.length} kelime · ${farscaCurriculum.dialogues.length} diyalog`,
        lastUpdated: null,
        onOpenFolder: () => {
          const folder = farscaPath ? farscaPath.replace(/[\\/][^\\/]+$/, "") : baseDir;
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
              "SRS kart geçmişi, seri, istatistikler ve tamamlanan ders kayıtları sıfırlanır. Müfredat dosyası ve ses tercihlerin korunur.",
            confirmLabel: "İlerlemeyi Sıfırla",
            danger: true
          });
          if (!ok) return;
          await farscaActions.resetAllProgress();
          await loadAll();
          toast({ variant: "success", title: "Farsça çalışma ilerlemesi sıfırlandı" });
        }
      }
    ];
  }, [fizikState, farscaState.curriculumPath, farscaState.curriculumVersion, dbInfo?.dbPath, ctx.services.dialog, confirm, loadAll, toast]);

  const isDriveConnected = Boolean(
    dbInfo?.backupDir &&
      ((driveInfo.rootPath &&
        dbInfo.backupDir.toLocaleLowerCase("tr-TR").startsWith(driveInfo.rootPath.toLocaleLowerCase("tr-TR"))) ||
        /drive'ım|my drive|google drive/i.test(dbInfo.backupDir))
  );
  const hasBackupDir = Boolean(dbInfo?.backupDir);

  async function handleConnectGoogleDrive() {
    setConnectingDrive(true);
    const res = await ctx.services.db.connectGoogleDrive();
    setConnectingDrive(false);

    if (res.ok && res.filePath) {
      await loadAll();
      toast({
        title: "Google Drive bağlandı ve ilk yedek alındı",
        description: res.filePath,
        variant: "success"
      });
    } else {
      toast({
        title: "Google Drive bağlanamadı",
        description: res.error ?? "Google Drive klasörü algılanamadı; manuel klasör seçebilirsin.",
        variant: "warning"
      });
    }
  }

  async function handlePickBackupDir() {
    const res = await ctx.services.db.pickBackupDir();
    if (res.changed && res.path) {
      await loadAll();
      toast({
        title: "Yedekleme klasörü güncellendi",
        description: res.path,
        variant: "success"
      });
    }
  }

  async function handleBackupNow() {
    setBackingUp(true);
    const res = await ctx.services.db.backupNow();
    setBackingUp(false);

    if (res.ok && res.filePath) {
      await loadAll();
      toast({
        title: "Veritabanı yedeklendi",
        description: res.filePath,
        variant: "success"
      });
    } else if (res.error && res.error !== "Yedekleme iptal edildi.") {
      toast({
        title: "Yedekleme başarısız",
        description: res.error,
        variant: "danger"
      });
    }
  }

  async function handleToggleAutoBackup(next: boolean) {
    setAutoBackupOnClose(next);
    await ctx.services.db.setPref("auto-backup-on-close", next);
    toast({
      title: next ? "Kapanışta otomatik yedekleme açıldı" : "Otomatik yedekleme kapatıldı",
      variant: "info",
      durationMs: 2000
    });
  }

  async function handleSaveFirebaseConfig() {
    setCloudBusy(true);
    const res = await cloudSync.saveConfig(firebaseConfigInput);
    setCloudBusy(false);
    if (res.ok) {
      setFirebaseConfigInput("");
      setShowConfigEditor(false);
      toast({ title: "Firebase yapılandırması kaydedildi", variant: "success" });
    } else {
      toast({
        title: "Geçersiz Firebase yapılandırması",
        description: res.error,
        variant: "danger"
      });
    }
  }

  async function handleCloudGoogleSignIn() {
    setCloudBusy(true);
    const res = await cloudSync.signInWithGoogle();
    setCloudBusy(false);
    if (res.ok) {
      toast({ title: "Google ile giriş yapıldı, veriler eşitleniyor...", variant: "success" });
    } else {
      toast({
        title: "Google ile giriş başarısız",
        description: res.error,
        variant: "danger"
      });
    }
  }

  async function handleCloudEmailSignIn() {
    if (!loginEmail.trim() || !loginPassword) return;
    setCloudBusy(true);
    const res = await cloudSync.signIn(loginEmail, loginPassword);
    setCloudBusy(false);
    if (res.ok) {
      setLoginPassword("");
      setShowEmailLogin(false);
      toast({ title: "Giriş yapıldı, veriler eşitleniyor...", variant: "success" });
    } else {
      toast({
        title: "E-posta ile giriş başarısız",
        description: res.error,
        variant: "danger"
      });
    }
  }

  async function handleCloudSyncNow() {
    setCloudBusy(true);
    await cloudSync.syncNow();
    await loadAll();
    setCloudBusy(false);
    toast({ title: "Bulut senkronizasyonu tamamlandı", variant: "success" });
  }

  async function handleCloudSignOut() {
    await cloudSync.signOut();
    toast({ title: "Firebase oturumu kapatıldı", variant: "info" });
  }

  async function handleRestoreBackup() {
    const ok = await confirm({
      title: "Yedekten geri yüklensin mi?",
      description:
        "Seçeceğin .db dosyası mevcut malik.db veritabanının üzerine yazılacak ve uygulama yeniden yüklenecek.",
      confirmLabel: "Dosya Seç ve Geri Yükle",
      danger: true
    });
    if (!ok) return;

    setRestoring(true);
    const res = await ctx.services.db.restoreBackup();
    setRestoring(false);

    if (res.ok) {
      toast({
        title: "Veritabanı geri yüklendi",
        description: "Değişiklikleri uygulamak için sayfa yenileniyor...",
        variant: "success"
      });
      setTimeout(() => window.location.reload(), 650);
    } else if (!res.canceled) {
      toast({
        title: "Geri yükleme başarısız",
        description: res.error ?? "Geçersiz dosya.",
        variant: "danger"
      });
    }
  }

  const columns = useMemo<DataTableColumn<StorageRow>[]>(
    () => [
      {
        key: "appName",
        header: "Uygulama",
        sortable: true,
        render: (r) => <Badge variant="accent">{r.appName}</Badge>
      },
      { key: "key", header: "Anahtar (Key)", sortable: true },
      {
        key: "sizeBytes",
        header: "Boyut",
        align: "right",
        sortable: true,
        sortValue: (r) => r.sizeBytes,
        render: (r) => formatBytes(r.sizeBytes)
      },
      {
        key: "updatedAt",
        header: "Son Güncelleme",
        align: "right",
        sortable: true,
        render: (r) => new Date(r.updatedAt).toLocaleString("tr-TR")
      }
    ],
    []
  );

  return (
    <div className="stg-page">
      <header className="stg-head">
        <div className="stg-head-copy">
          <span className="stg-kicker">AYARLAR · VERİ KATMANI</span>
          <h1 className="stg-title">Veritabanı &amp; Google Drive</h1>
          <p className="stg-lead">
            Tüm veriler yerel SQLite dosyasında saklanır; Google Drive for Desktop klasörüne tek
            tıkla veya kapanışta otomatik yedeklenir.
          </p>
        </div>
        {dbInfo && <Badge variant="success" dot>SQLite Aktif</Badge>}
      </header>

      {/* Firebase Cloud Sync (Desktop SQLite <-> Mobile IndexedDB) */}
      <section className="stg-section" aria-label="Firebase bulut senkronizasyonu">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Bulut Senkronizasyonu (Firebase Firestore)</h2>
            <p className="stg-section-desc">
              Masaüstü (SQLite) ve Mobil (Android) arasında Farsça, Fizik ilerlemesi ve tercihleri
              gerçek zamanlı iki yönlü eşitler. İnternet yokken yerel veritabanı kesintisiz çalışır.
            </p>
          </div>
          <Badge
            variant={
              cloudState.status === "synced"
                ? "success"
                : cloudState.status === "syncing" || cloudState.status === "connecting"
                  ? "accent"
                  : cloudState.status === "error"
                    ? "danger"
                    : "neutral"
            }
            dot
          >
            {cloudState.status === "synced"
              ? "Bağlı & Senkron"
              : cloudState.status === "syncing"
                ? "Eşitleniyor..."
                : cloudState.status === "connecting"
                  ? "Bağlanıyor..."
                  : cloudState.status === "signed_out"
                    ? "Giriş Bekleniyor"
                    : cloudState.status === "error"
                      ? "Bağlantı Hatası"
                      : "Yapılandırılmadı"}
          </Badge>
        </div>

        <div className="stg-body">
          {cloudState.error && (
            <div className="stg-path-box" style={{ color: "var(--danger)" }}>
              {cloudState.error}
            </div>
          )}

          {(!cloudState.configured || showConfigEditor) && (
            <div style={{ display: "grid", gap: 10 }}>
              <Textarea
                rows={5}
                value={firebaseConfigInput}
                onChange={(e) => setFirebaseConfigInput(e.target.value)}
                placeholder={'Firebase Console → Project Settings → Web app içindeki firebaseConfig nesnesini buraya yapıştır:\n{\n  apiKey: "...",\n  authDomain: "...",\n  projectId: "...",\n  appId: "..."\n}'}
                aria-label="Firebase yapılandırması"
              />
              <div className="stg-actions">
                <Button
                  variant="primary"
                  size="sm"
                  loading={cloudBusy}
                  leftIcon={<Cloud size={14} strokeWidth={1.8} />}
                  onClick={() => void handleSaveFirebaseConfig()}
                >
                  Yapılandırmayı Kaydet
                </Button>
                {cloudState.configured && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowConfigEditor(false)}
                  >
                    Vazgeç
                  </Button>
                )}
              </div>
            </div>
          )}

          {cloudState.configured && !showConfigEditor && !cloudState.userUid && (
            <div style={{ display: "grid", gap: 10 }}>
              <div className="stg-path-box">
                Proje: <strong>{cloudState.projectId}</strong>{" "}
                ({cloudState.configSource === "env" ? "Derleme içi yapılandırma" : "Yerel yapılandırma"})
              </div>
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
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowEmailLogin((prev) => !prev)}
                >
                  E-posta ile Giriş
                </Button>
                {cloudState.configSource !== "env" && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowConfigEditor(true)}
                  >
                    Yapılandırmayı Değiştir
                  </Button>
                )}
              </div>
              {showEmailLogin && (
                <div style={{ display: "grid", gap: 8, maxWidth: 360 }}>
                  <Input
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="E-posta adresi"
                    aria-label="Firebase giriş e-posta adresi"
                  />
                  <Input
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Şifre"
                    aria-label="Firebase giriş şifresi"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleCloudEmailSignIn();
                    }}
                  />
                  <div className="stg-actions">
                    <Button
                      variant="primary"
                      size="sm"
                      loading={cloudBusy}
                      disabled={!loginEmail.trim() || !loginPassword}
                      onClick={() => void handleCloudEmailSignIn()}
                    >
                      Giriş Yap
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowEmailLogin(false)}
                    >
                      Kapat
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {cloudState.configured && cloudState.userUid && (
            <div style={{ display: "grid", gap: 10 }}>
              <div className="stg-path-box">
                Hesap: <strong>{cloudState.userEmail}</strong> · Proje: <strong>{cloudState.projectId}</strong>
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
                {cloudState.configSource !== "env" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<CloudOff size={14} strokeWidth={1.8} />}
                    onClick={() => void cloudSync.clearConfig()}
                  >
                    Yapılandırmayı Kaldır
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Google Drive Sync & Backup */}
      <section className="stg-section" aria-label="Google Drive yedekleme">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Google Drive Yedekleme &amp; Geri Yükleme</h2>
            <p className="stg-section-desc">
              {driveInfo.found
                ? `Google Drive algılandı (${driveInfo.rootPath}) — doğrudan senkron klasörüne tarihli .db yedeği alır.`
                : "Google Drive for Desktop yüklüyse otomatik algılanır; dilersen herhangi bir klasörü manuel seçebilirsin."}
            </p>
          </div>
          <Badge
            variant={
              isDriveConnected || hasBackupDir
                ? "success"
                : driveInfo.found
                  ? "accent"
                  : "neutral"
            }
            dot
          >
            {isDriveConnected
              ? "Google Drive Bağlı"
              : hasBackupDir
                ? "Klasör Bağlı"
                : driveInfo.found
                  ? "Drive Algılandı"
                  : "Klasör Seçilmedi"}
          </Badge>
        </div>

        <div className="stg-body">
          <div className="stg-path-box">
            {dbInfo?.backupDir
              ? `${dbInfo.backupDir}${dbInfo.lastBackupAt ? ` · Son yedek: ${new Date(dbInfo.lastBackupAt).toLocaleString("tr-TR")}` : ""}`
              : driveInfo.suggestedBackupDir
                ? `Önerilen Google Drive yolu: ${driveInfo.suggestedBackupDir}`
                : "Henüz yedekleme klasörü seçilmedi."}
          </div>

          <div className="stg-actions">
            {driveInfo.found && !isDriveConnected && (
              <Button
                variant="primary"
                size="sm"
                loading={connectingDrive}
                disabled={!dbInfo}
                onClick={() => void handleConnectGoogleDrive()}
              >
                Google Drive'a Bağla &amp; Yedekle
              </Button>
            )}
            <Button
              variant={isDriveConnected || !driveInfo.found ? "primary" : "secondary"}
              size="sm"
              loading={backingUp}
              disabled={!dbInfo}
              onClick={() => void handleBackupNow()}
            >
              Şimdi Yedekle
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!dbInfo}
              onClick={() => void handlePickBackupDir()}
            >
              Klasör Seç
            </Button>
            {dbInfo?.backupDir && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (dbInfo.backupDir) void ctx.services.dialog.openPath(dbInfo.backupDir);
                }}
              >
                Yedek Klasörünü Aç
              </Button>
            )}
            <Button
              variant="danger"
              size="sm"
              loading={restoring}
              disabled={!dbInfo}
              onClick={() => void handleRestoreBackup()}
            >
              Yedekten Geri Yükle (.db)
            </Button>
          </div>

          <SettingsList>
            <Switch
              checked={autoBackupOnClose}
              disabled={!dbInfo || !dbInfo.backupDir}
              onChange={(v) => void handleToggleAutoBackup(v)}
              label="Kapanışta Otomatik Yedekle"
              description="Uygulama her kapandığında seçili Google Drive / yedek klasörüne güncel bir .db kopyası bırakır."
            />
          </SettingsList>
        </div>
      </section>

      {/* Live Hub Workspaces (fs.watch Sync) */}
      <section className="stg-section" aria-label="Canlı Hub çalışma alanları">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Canlı Hub Çalışma Alanları</h2>
            <p className="stg-section-desc">
              Antigravity veya dış araçlarla senkronize çalışan yerel klasörler — dosya değiştiğinde
              ilgili hub anında güncellenir.
            </p>
          </div>
          <Badge variant="success" dot>
            {liveWorkspaces.length} Hub Aktif
          </Badge>
        </div>

        <div className="stg-body">
          <div className="sys-shortcut-list">
            {liveWorkspaces.map((ws) => (
              <div key={ws.id} className="sys-shortcut-row">
                <div className="sys-shortcut-copy" style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong>{ws.name}</strong>
                    <Badge variant="accent">{ws.tag}</Badge>
                    <Badge variant="success" dot>
                      Canlı İzleme Aktif
                    </Badge>
                    {ws.lastUpdated && (
                      <Badge variant="neutral">Son güncelleme: {ws.lastUpdated}</Badge>
                    )}
                  </div>
                  <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace", fontSize: "0.73rem" }}>
                    {ws.path}
                  </span>
                  <span>{ws.stats}</span>
                </div>

                <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<FolderOpen size={14} strokeWidth={1.8} />}
                    onClick={ws.onOpenFolder}
                  >
                    Klasörü Aç
                  </Button>
                  <Tooltip content="Çalışma alanını yenile" placement="top">
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      aria-label={`${ws.name} yenile`}
                      onClick={() => void ws.onReload()}
                    >
                      <RotateCw size={14} strokeWidth={1.8} />
                    </Button>
                  </Tooltip>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void ws.onResetProgress()}
                  >
                    İlerlemeyi Sıfırla
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live SQLite Files (Ecosystem + Per-Hub) */}
      <section className="stg-section" aria-label="Yerel SQLite veritabanları">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Ekosistem &amp; Hub Veritabanları</h2>
            <p className="stg-section-desc">
              Ekosistem tercihleri <code>malik.db</code> içinde, her Hub&apos;ın veritabanı ve canlı
              içeriği kendi <code>hubs/&lt;hub&gt;/</code> klasöründe izole saklanır.
            </p>
          </div>
          {dbInfo && <Badge variant="neutral">malik.db · {formatBytes(dbInfo.sizeBytes)}</Badge>}
        </div>

        <div className="stg-body">
          <div className="stg-path-box">
            {dbInfo
              ? dbInfo.dbPath
              : "Yalnızca Masaüstü (Electron) istemcisinde yerel SQLite dosyaları aktiftir."}
          </div>

          {dbInfo?.hubDbs && dbInfo.hubDbs.length > 0 && (
            <div className="sys-shortcut-list">
              {dbInfo.hubDbs.map((h) => (
                <div key={h.appId} className="sys-shortcut-row">
                  <div className="sys-shortcut-copy">
                    <strong>hubs/{h.appId}/{h.appId}.db</strong>
                    <span>{h.dbPath}</span>
                  </div>
                  <Badge variant="accent">{formatBytes(h.sizeBytes)}</Badge>
                </div>
              ))}
            </div>
          )}

          <div className="stg-actions">
            <Button
              variant="secondary"
              size="sm"
              disabled={!dbInfo}
              onClick={() => {
                if (!dbInfo) return;
                const folder = dbInfo.dbPath.replace(/[\\/][^\\/]+$/, "");
                void ctx.services.dialog.openPath(folder);
              }}
            >
              Veritabanı Klasörünü Aç
            </Button>
          </div>
        </div>
      </section>

      {/* App Data Table */}
      <section className="stg-section" aria-label="Uygulama veri kayıtları">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Uygulama Veri Kayıtları</h2>
            <p className="stg-section-desc">
              Tüm Hub veritabanlarında (<code>hubs/*.db</code>) saklanan kayıtlar.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => void loadAll()}>
            Yenile
          </Button>
        </div>

        <div className="stg-body">
          <DataTable
            data={rows}
            columns={columns}
            rowKey={(r) => r.id}
            searchable
            searchPlaceholder="Uygulama veya anahtar ara..."
            selectable
            paginated
            defaultPageSize={10}
            emptyTitle="Henüz uygulama verisi yok"
            emptyDescription="Yeni uygulamalar veri kaydettikçe bu tabloda anlık olarak listelenecek."
            bulkActions={(selected, clear) => (
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  const ok = await confirm({
                    title: `${selected.length} veri kaydı silinsin mi?`,
                    description: "Seçili anahtarlar yerel SQLite veritabanından kalıcı olarak silinir.",
                    confirmLabel: "Kalıcı Olarak Sil",
                    danger: true
                  });
                  if (!ok) return;
                  for (const item of selected) {
                    await ctx.services.storage.delete(item.appId, item.key);
                  }
                  clear();
                  await loadAll();
                  toast({ title: `${selected.length} kayıt silindi`, variant: "danger" });
                }}
              >
                Seçilenleri Sil ({selected.length})
              </Button>
            )}
          />
        </div>
      </section>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, LogOut, RefreshCw, X } from "lucide-react";
import { Tooltip, useBodyScrollLock, useConfirm, useToast } from "@malik/ui";
import { cloudSync, useCloudSyncState } from "../../core/cloudSync";
import type { ClientRuntime } from "../../lib/runtime";

type CardPhase = "closed" | "entering" | "idle" | "closing";
const ENTER_MS = 200;
const EXIT_MS = 180;

interface HubAccountPopoverProps {
  open: boolean;
  runtime: ClientRuntime;
  onClose: () => void;
}

function getInitials(name: string | null, email: string | null): string {
  const src = (name || email || "M").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return (src[0] || "M").toUpperCase();
}

function formatSyncTime(ts: string | number | null): { time: string; date: string } {
  if (!ts) return { time: "—", date: "Henüz eşitlenmedi" };
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return { time: "—", date: "Henüz eşitlenmedi" };
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  return {
    time: d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    date: isToday ? "Bugün" : d.toLocaleDateString("tr-TR")
  };
}

/**
 * Malik Ecosystem'e özgü ortalanmış Hesap & Bulut kartı (standart Modal chrome'u olmadan).
 * Mimari banner, büyük ortalanmış avatar, canlı eşitleme göstergeleri ve aksiyon satırları içerir.
 */
export function HubAccountPopover({ open, runtime, onClose }: HubAccountPopoverProps) {
  const { toast } = useToast();
  const confirm = useConfirm();
  const cloud = useCloudSyncState();

  const [phase, setPhase] = useState<CardPhase>(open ? "entering" : "closed");
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(open);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useBodyScrollLock(phase !== "closed");

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (open) {
      wasOpenRef.current = true;
      setPhase("entering");
      timerRef.current = setTimeout(() => setPhase("idle"), ENTER_MS);
      return;
    }

    if (!wasOpenRef.current) {
      setPhase("closed");
      return;
    }

    wasOpenRef.current = false;
    setPhase("closing");
    timerRef.current = setTimeout(() => setPhase("closed"), EXIT_MS);
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [cloud.userPhotoUrl]);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs.length > 1) return;

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab" && cardRef.current) {
        const focusables = Array.from(
          cardRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (!cardRef.current.contains(active) || active === cardRef.current) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (prevFocus && document.contains(prevFocus)) prevFocus.focus();
    };
  }, [open, onClose]);

  if (phase === "closed") return null;

  const isSyncing = syncBusy || cloud.status === "syncing" || cloud.status === "connecting";
  const statusTone =
    cloud.status === "synced"
      ? "is-success"
      : isSyncing
        ? "is-accent"
        : cloud.status === "error"
          ? "is-danger"
          : "is-neutral";

  const statusText =
    cloud.status === "synced"
      ? "Bağlı & Senkron"
      : cloud.status === "syncing"
        ? "Eşitleniyor..."
        : cloud.status === "connecting"
          ? "Bağlanıyor..."
          : cloud.status === "error"
            ? "Eşitleme Hatası"
            : "Oturum Kapalı";

  const runtimeLabel =
    runtime.kind === "desktop" ? "Masaüstü" : runtime.kind === "mobile" ? "Mobil" : "Web";
  const lastSync = formatSyncTime(cloud.lastSyncedAt);

  async function handleCopyEmail() {
    if (!cloud.userEmail) return;
    try {
      if (window.malikDesktop?.clipboard?.writeText) {
        await window.malikDesktop.clipboard.writeText(cloud.userEmail);
      } else {
        await navigator.clipboard.writeText(cloud.userEmail);
      }
      setCopiedEmail(true);
      toast({ title: "E-posta kopyalandı", description: cloud.userEmail, variant: "success", durationMs: 1600 });
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  }

  async function handleSyncNow() {
    if (isSyncing) return;
    setSyncBusy(true);
    await cloudSync.syncNow();
    setSyncBusy(false);
    const latest = cloudSync.getState();
    if (latest.status === "error") {
      toast({
        title: "Bulut senkronizasyonu başarısız",
        description: latest.error || "İnternet bağlantını kontrol edip tekrar dene.",
        variant: "danger"
      });
    } else {
      toast({ title: "Bulut senkronizasyonu tamamlandı", variant: "success", durationMs: 1800 });
    }
  }

  async function handleSignOut() {
    const ok = await confirm({
      title: "Oturum kapatılsın mı?",
      description:
        "Google hesabından çıkış yapılacak. Tekrar giriş yaptığında bulut verilerin otomatik yüklenir.",
      confirmLabel: "Çıkış Yap",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    setSigningOut(true);
    try {
      await cloudSync.signOut();
      onClose();
      toast({ title: "Oturum kapatıldı", variant: "info" });
    } finally {
      setSigningOut(false);
    }
  }

  const animClass = phase === "entering" ? " is-entering" : phase === "closing" ? " is-closing" : "";

  return createPortal(
    <div
      className={`hub-acct-backdrop${animClass}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && phase !== "closing") onClose();
      }}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        className={`hub-acct-popover${animClass}`}
        role="dialog"
        aria-modal="true"
        aria-label="Hesap ve bulut"
      >
      {/* Architectural Hero Banner */}
      <div className="hub-acct-banner">
        <div className="hub-acct-banner-grid" aria-hidden="true" />
        <div className="hub-acct-banner-glow" aria-hidden="true" />

        <div className="hub-acct-banner-top">
          <span className={`hub-acct-live-pill ${statusTone}`}>
            <span className={`hub-acct-live-dot${isSyncing ? " is-pulse" : ""}`} aria-hidden="true" />
            <span>{statusText}</span>
          </span>
          <button
            type="button"
            className="hub-acct-close"
            onClick={onClose}
            aria-label="Hesap kartını kapat"
          >
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Large Centered Avatar Overlapping Banner */}
      <div className="hub-acct-hero">
        <div className="hub-acct-avatar-ring">
          <div className="hub-acct-avatar-xl" aria-hidden="true">
            {cloud.userPhotoUrl && !avatarFailed ? (
              <img
                src={cloud.userPhotoUrl}
                alt=""
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              <span>{getInitials(cloud.userName, cloud.userEmail)}</span>
            )}
          </div>
        </div>

        <div className="hub-acct-name">{cloud.userName || "Malik Ecosystem"}</div>

        {cloud.userEmail && (
          <Tooltip content={copiedEmail ? "Kopyalandı" : "E-postayı kopyala"} placement="bottom">
            <button type="button" className="hub-acct-email-btn" onClick={() => void handleCopyEmail()}>
              <span>{cloud.userEmail}</span>
              {copiedEmail ? (
                <Check size={11} strokeWidth={2.2} className="is-copied" aria-hidden="true" />
              ) : (
                <Copy size={11} strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          </Tooltip>
        )}
      </div>

      {cloud.error && <div className="hub-acct-error">{cloud.error}</div>}

      {/* Clean Editorial Key-Value Metadata */}
      <div className="hub-acct-kv">
        <div className="hub-acct-kv-row">
          <span className="hub-acct-kv-k">Son eşitleme</span>
          <span className="hub-acct-kv-v is-mono">
            {lastSync.time === "—" ? "—" : `${lastSync.date}, ${lastSync.time}`}
          </span>
        </div>
        <div className="hub-acct-kv-row">
          <span className="hub-acct-kv-k">Bulut</span>
          <span className="hub-acct-kv-v">Firestore · {runtimeLabel}</span>
        </div>
      </div>

      {/* Compact Action Bar */}
      {cloud.userUid && (
        <div className="hub-acct-footer-actions">
          <button
            type="button"
            className="hub-acct-btn hub-acct-btn-danger"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
          >
            <LogOut size={12} strokeWidth={1.9} aria-hidden="true" />
            <span>{signingOut ? "Çıkılıyor..." : "Çıkış Yap"}</span>
          </button>

          <button
            type="button"
            className="hub-acct-btn hub-acct-btn-primary"
            disabled={isSyncing}
            onClick={() => void handleSyncNow()}
          >
            <RefreshCw
              size={12}
              strokeWidth={2}
              className={isSyncing ? "hub-acct-spin" : ""}
              aria-hidden="true"
            />
            <span>{isSyncing ? "Eşitleniyor..." : "Şimdi Eşitle"}</span>
          </button>
        </div>
      )}
      </div>
    </div>,
    document.body
  );
}

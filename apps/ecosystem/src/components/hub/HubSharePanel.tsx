import { useEffect, useState, type FormEvent } from "react";
import { Mail, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { Badge, Button, Input, Switch } from "@malik/ui";
import { useCloudSyncState } from "../../core/cloudSync";
import {
  loadSharedHubConfig,
  normalizeShareEmail,
  saveSharedHubConfig,
  type SharedHubConfig
} from "../../core/hubSharing";

interface HubSharePanelProps {
  hubId: string;
  hubTitle: string;
}

export function HubSharePanel({ hubId, hubTitle }: HubSharePanelProps) {
  const cloud = useCloudSyncState();
  const [config, setConfig] = useState<SharedHubConfig | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (cloud.role !== "owner") return;
    let active = true;
    void loadSharedHubConfig(hubId, hubTitle).then((loaded) => {
      if (active) setConfig(loaded);
    });
    return () => {
      active = false;
    };
  }, [hubId, hubTitle, cloud.role]);

  if (cloud.role !== "owner") return null;

  const persist = async (next: { enabled: boolean; allowedEmails: string[] }, okText: string) => {
    setSaving(true);
    setMessage(null);
    const res = await saveSharedHubConfig({
      hubId,
      title: hubTitle,
      enabled: next.enabled,
      allowedEmails: next.allowedEmails
    });
    setSaving(false);
    if (res.ok && res.config) {
      setConfig(res.config);
      setMessage({ kind: "ok", text: okText });
    } else {
      setMessage({ kind: "err", text: res.error || "Kaydedilemedi." });
    }
  };

  const handleToggleEnabled = (checked: boolean) => {
    const current = config ?? { hubId, title: hubTitle, enabled: false, allowedEmails: [], updatedAt: "" };
    void persist(
      { enabled: checked, allowedEmails: current.allowedEmails },
      checked ? "Salt okunur paylaşım açıldı." : "Paylaşım kapatıldı."
    );
  };

  const handleAddEmail = (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeShareEmail(emailInput);
    if (!clean) {
      setMessage({ kind: "err", text: "Geçerli bir Gmail / e-posta adresi gir." });
      return;
    }
    const current = config ?? { hubId, title: hubTitle, enabled: true, allowedEmails: [], updatedAt: "" };
    if (current.allowedEmails.includes(clean)) {
      setMessage({ kind: "err", text: "Bu e-posta zaten listede." });
      return;
    }
    setEmailInput("");
    void persist(
      { enabled: true, allowedEmails: [...current.allowedEmails, clean] },
      `${clean} okuyucu olarak eklendi.`
    );
  };

  const handleRemoveEmail = (email: string) => {
    if (!config) return;
    const nextEmails = config.allowedEmails.filter((item) => item !== email);
    void persist(
      { enabled: config.enabled, allowedEmails: nextEmails },
      `${email} erişimi kaldırıldı.`
    );
  };

  const enabled = Boolean(config?.enabled);
  const emails = config?.allowedEmails ?? [];

  return (
    <div
      style={{
        border: "1px solid var(--border)",
        borderRadius: "10px",
        background: "var(--surface)",
        padding: "16px",
        display: "grid",
        gap: "14px"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Users size={16} strokeWidth={1.8} style={{ color: "var(--accent)" }} />
          <div>
            <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>Salt Okunur Hub Paylaşımı</div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              Eklediğin Gmail hesapları yalnızca bu hub&apos;ı okuyabilir; hiçbir verini değiştiremez.
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Badge variant={enabled ? "success" : "neutral"} dot>
            {enabled ? `Açık · ${emails.length} kişi` : "Kapalı"}
          </Badge>
          <Switch label="Paylaş" checked={enabled} onChange={handleToggleEnabled} disabled={saving} />
        </div>
      </div>

      <form onSubmit={handleAddEmail} style={{ display: "flex", gap: "8px", alignItems: "stretch" }}>
        <div style={{ flex: 1 }}>
          <Input
            type="email"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="arkadasin@gmail.com"
            disabled={saving}
          />
        </div>
        <Button
          type="submit"
          variant="primary"
          leftIcon={<Plus size={14} strokeWidth={2} />}
          disabled={saving || !emailInput.trim()}
        >
          Ekle
        </Button>
      </form>

      {emails.length > 0 ? (
        <div style={{ display: "grid", gap: "6px" }}>
          {emails.map((email) => (
            <div
              key={email}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                padding: "8px 10px",
                borderRadius: "8px",
                border: "1px solid var(--border)",
                background: "var(--canvas)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                <Mail size={14} strokeWidth={1.75} style={{ color: "var(--text-muted)" }} />
                <span
                  style={{
                    fontSize: "0.84rem",
                    fontWeight: 500,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap"
                  }}
                >
                  {email}
                </span>
                <Badge variant="neutral">Okuyucu</Badge>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleRemoveEmail(email)}
                disabled={saving}
              >
                <Trash2 size={14} strokeWidth={1.75} />
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "0.8rem",
            color: "var(--text-muted)",
            padding: "8px 10px",
            borderRadius: "8px",
            border: "1px dashed var(--border)"
          }}
        >
          <ShieldCheck size={14} strokeWidth={1.75} />
          Henüz kimse eklenmedi. Sadece sen erişebiliyorsun.
        </div>
      )}

      {message && (
        <div
          style={{
            fontSize: "0.8rem",
            color: message.kind === "ok" ? "var(--accent)" : "var(--danger, #e5534b)"
          }}
        >
          {message.text}
        </div>
      )}
    </div>
  );
}

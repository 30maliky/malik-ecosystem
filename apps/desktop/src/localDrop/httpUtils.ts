import { API_FILE_PREFIX } from "./constants";

/** HTTP isteklerine ait saf ayrıştırma yardımcıları (Electron/ağ/fs bağımsız). */

export type RangeResult =
  | { kind: "none" }
  | { kind: "partial"; start: number; end: number }
  | { kind: "unsatisfiable" };

/**
 * `Range` başlığını RFC 7233 uyumlu çözer. Başlık yoksa veya biçimi tanınmıyorsa `none`;
 * geçerli aralıkta (suffix `bytes=-N` dahil) `partial`; dosya dışına taşan aralıkta
 * `unsatisfiable` (416) döner.
 */
export function resolveByteRange(header: string | undefined, size: number): RangeResult {
  if (!header) return { kind: "none" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (!m[1] && !m[2])) return { kind: "none" };
  if (size <= 0) return { kind: "unsatisfiable" };

  if (!m[1] && m[2]) {
    const suffixLength = Number(m[2]);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return { kind: "unsatisfiable" };
    const start = Math.max(0, size - suffixLength);
    return { kind: "partial", start, end: size - 1 };
  }

  const start = Number(m[1]);
  const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= size || start > end) {
    return { kind: "unsatisfiable" };
  }
  return { kind: "partial", start, end };
}

/**
 * `/api/file/<id>` yolundan öğe kimliğini çıkarır. Hatalı yüzde-kodlaması (ör. `%E0%A4%A`)
 * `URIError` fırlatıp ana süreci düşürmesin diye `null` döner.
 */
export function parseFileId(pathname: string): string | null {
  if (!pathname.startsWith(API_FILE_PREFIX)) return null;
  try {
    return decodeURIComponent(pathname.slice(API_FILE_PREFIX.length));
  } catch {
    return null;
  }
}

/** RFC 5987 `filename*` biçiminde indirme başlığı. */
export function buildContentDisposition(name: string): string {
  return `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export type TextPayloadResult = { ok: true; text: string } | { ok: false; reason: "empty" | "invalid" };

/** `{ "text": "..." }` JSON gövdesini çözer; boş metin `empty`, bozuk/uyumsuz JSON `invalid` olur. */
export function parseTextPayload(body: Buffer): TextPayloadResult {
  try {
    const parsed = JSON.parse(body.toString("utf-8")) as { text?: string };
    const text = (parsed.text || "").trim();
    if (!text) return { ok: false, reason: "empty" };
    return { ok: true, text };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

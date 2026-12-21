import path from "node:path";
import { MAX_FILENAME_LENGTH } from "./constants";

/** Dosya adı sanitizasyonu ve çakışma çözümü (Electron/ağ/fs bağımsız). */

/**
 * Uzaktan gelen dosya adını yalnızca bir `basename` olacak şekilde temizler:
 * dizin bileşenlerini atar, yasaklı/kontrol karakterlerini `_` yapar, `.` / `..` geçişlerini
 * reddeder ve 180 karakterle sınırlar.
 */
export function sanitizeFilename(raw: string, now: number = Date.now()): string {
  const base = path.win32
    .basename(raw || "dosya")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
    .trim();
  if (base.length === 0 || base === "." || base === "..") {
    return `dosya-${now}`;
  }
  return base.slice(0, MAX_FILENAME_LENGTH);
}

/**
 * Temizlenmiş `clean` adı için `exists` true döndürdükçe `ad (1).uzantı`, `ad (2).uzantı` … üretir.
 */
export function buildUniqueName(clean: string, exists: (candidate: string) => boolean): string {
  const ext = path.extname(clean);
  const stem = ext ? clean.slice(0, -ext.length) : clean;
  let candidate = clean;
  let idx = 1;
  while (exists(candidate)) {
    candidate = `${stem} (${idx})${ext}`;
    idx += 1;
  }
  return candidate;
}

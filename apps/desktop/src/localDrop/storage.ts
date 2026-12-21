import fs from "node:fs";
import path from "node:path";
import { resolveSafeChildPath } from "../security";
import { buildUniqueName, sanitizeFilename } from "./filenames";

/** Alma klasöründe çakışmayan, güvenli bir hedef dosya yolu üretir (klasörü gerekirse oluşturur). */
export function resolveUniqueFilePath(dir: string, filename: string): { fullPath: string; finalName: string } {
  fs.mkdirSync(dir, { recursive: true });
  const clean = sanitizeFilename(filename);
  const finalName = buildUniqueName(clean, (candidate) => {
    const safe = resolveSafeChildPath(dir, candidate);
    return safe ? fs.existsSync(safe) : true;
  });
  const safePath = resolveSafeChildPath(dir, finalName);
  if (!safePath) {
    const fallbackName = `dosya-${Date.now()}`;
    return { fullPath: path.join(path.resolve(dir), fallbackName), finalName: fallbackName };
  }
  return { fullPath: safePath, finalName };
}

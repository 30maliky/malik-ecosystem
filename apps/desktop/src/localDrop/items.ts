import crypto from "node:crypto";
import type { LocalDropItem } from "@malik/shared";
import { ITEM_NAME_PREVIEW_LENGTH, MAX_ITEMS } from "./constants";

/** Aktarım öğelerinin (dosya/metin) saf oluşturma ve liste yönetimi yardımcıları. */

export type PublicLocalDropItem = Omit<LocalDropItem, "filePath">;

/** `<önek>-<zaman>-<6 hex>` biçiminde kimlik üretir. */
export function createItemId(prefix: string, now: number = Date.now()): string {
  return `${prefix}-${now}-${crypto.randomBytes(3).toString("hex")}`;
}

/** Yeni öğeyi başa ekler ve listeyi `max` ile sınırlar (özgün liste değiştirilmez). */
export function prependItem(list: LocalDropItem[], item: LocalDropItem, max: number = MAX_ITEMS): LocalDropItem[] {
  return [item, ...list].slice(0, max);
}

/** Ağa açılan listeden yerel dosya yolunu çıkarır (yol bilgisi istemcilere sızmaz). */
export function toPublicItems(list: LocalDropItem[]): PublicLocalDropItem[] {
  return list.map(({ filePath: _filePath, ...rest }) => rest);
}

export function buildTextItem(params: {
  idPrefix: string;
  direction: LocalDropItem["direction"];
  text: string;
  fromDevice: string;
}): LocalDropItem {
  return {
    id: createItemId(params.idPrefix),
    kind: "text",
    direction: params.direction,
    name: params.text.slice(0, ITEM_NAME_PREVIEW_LENGTH),
    text: params.text,
    createdAt: new Date().toISOString(),
    fromDevice: params.fromDevice
  };
}

export function buildFileItem(params: {
  idPrefix: string;
  direction: LocalDropItem["direction"];
  name: string;
  sizeBytes: number;
  mimeType: string;
  filePath: string;
  fromDevice: string;
}): LocalDropItem {
  return {
    id: createItemId(params.idPrefix),
    kind: "file",
    direction: params.direction,
    name: params.name,
    sizeBytes: params.sizeBytes,
    mimeType: params.mimeType,
    filePath: params.filePath,
    createdAt: new Date().toISOString(),
    fromDevice: params.fromDevice
  };
}

import crypto from "node:crypto";

/** Electron/ağ bağımsız PIN üretimi ve doğrulama yardımcıları. */

const PIN_PATTERN = /^\d{6}$/;

/** Kayıtlı bir PIN değerinin 6 haneli rakam olup olmadığını denetler. */
export function isWellFormedPin(value: unknown): value is string {
  return typeof value === "string" && PIN_PATTERN.test(value);
}

/** 6 haneli rastgele PIN üretir (kriptografik RNG). `randomInt` testler için enjekte edilebilir. */
export function generatePin(randomInt: (min: number, max: number) => number = crypto.randomInt): string {
  return String(randomInt(100000, 1000000));
}

/** `X-Malik-Pin` başlığı (string ise) önceliklidir; aksi halde `?pin=` sorgu parametresi kullanılır. */
export function extractProvidedPin(headerValue: string | string[] | undefined, queryValue: string | null): string | null {
  return typeof headerValue === "string" ? headerValue : queryValue;
}

/**
 * Sabit zamanlı PIN karşılaştırması. Beklenen PIN boşsa (yapılandırılmamış sunucu) her zaman reddeder.
 * Girdiler SHA-256 ile aynı uzunluğa getirilir; böylece uzunluk bilgisi de sızmaz.
 */
export function pinsMatch(provided: string | null | undefined, expected: string): boolean {
  if (typeof provided !== "string" || typeof expected !== "string" || expected.length === 0) {
    return false;
  }
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

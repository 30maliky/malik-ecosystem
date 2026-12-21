/**
 * Son görülme zamanına göre aktif LAN istemcilerini izler (TTL tabanlı).
 * Saf mantık: zaman kaynağı `now` parametresiyle enjekte edilir.
 */
export class ClientTracker {
  private readonly seen = new Map<string, number>();

  constructor(private readonly ttlMs: number) {}

  get size(): number {
    return this.seen.size;
  }

  touch(key: string, now: number = Date.now()): void {
    this.seen.set(key, now);
  }

  /** TTL'i aşan istemcileri siler; en az biri silindiyse true döner. */
  prune(now: number = Date.now()): boolean {
    let removed = false;
    for (const [key, lastSeen] of this.seen.entries()) {
      if (now - lastSeen > this.ttlMs) {
        this.seen.delete(key);
        removed = true;
      }
    }
    return removed;
  }

  clear(): void {
    this.seen.clear();
  }
}

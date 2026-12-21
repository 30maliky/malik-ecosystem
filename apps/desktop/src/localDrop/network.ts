import os from "node:os";

/** LAN IP keşfi ve istemci adresi normalizasyonu (Electron bağımsız). */

type NetworkInterfaces = ReturnType<typeof os.networkInterfaces>;

/** RFC1918 özel IPv4 aralıkları: 10/8, 172.16/12, 192.168/16. */
export function isPrivateLanIpv4(addr: string): boolean {
  if (typeof addr !== "string") return false;
  const segments = addr.split(".");
  if (segments.length !== 4) return false;
  const octets: number[] = [];
  for (const seg of segments) {
    if (!/^\d{1,3}$/.test(seg)) return false;
    const n = Number(seg);
    if (n < 0 || n > 255) return false;
    octets.push(n);
  }
  const a = octets[0] ?? -1;
  const b = octets[1] ?? -1;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

const VIRTUAL_ADAPTER_MARKERS = [
  "vethernet",
  "wsl",
  "hyper-v",
  "virtualbox",
  "vmware",
  "docker",
  "tailscale",
  "zerotier",
  "loopback",
  "nord",
  "vpn"
];

/** Sanal/VPN adaptör adlarını (WSL, Docker, VPN …) tanır; bunlar IP listesinde en sona atılır. */
export function isVirtualAdapterName(name: string): boolean {
  const low = name.toLowerCase();
  return VIRTUAL_ADAPTER_MARKERS.some((marker) => low.includes(marker));
}

/**
 * Arayüz tablosundan LAN IPv4 adreslerini seçer ve sıralar:
 * önce fiziksel 192.168.x (en yeni önde), sonra diğer fiziksel özel ağlar, en sonda sanal adaptörler.
 */
export function selectLanIps(nets: NetworkInterfaces): string[] {
  const preferred: string[] = [];
  const fallback: string[] = [];

  for (const [ifaceName, list] of Object.entries(nets)) {
    if (!list) continue;
    const virt = isVirtualAdapterName(ifaceName);
    for (const info of list) {
      if (info.family !== "IPv4" || info.internal) continue;
      if (!isPrivateLanIpv4(info.address)) continue;
      if (virt) {
        fallback.push(info.address);
      } else if (info.address.startsWith("192.168.")) {
        preferred.unshift(info.address);
      } else {
        preferred.push(info.address);
      }
    }
  }
  return Array.from(new Set([...preferred, ...fallback]));
}

export function detectLanIps(): string[] {
  return selectLanIps(os.networkInterfaces());
}

/** Uzak adresten IPv4-mapped IPv6 öneki (`::ffff:`) temizlenir; adres yoksa "unknown". */
export function normalizeRemoteAddress(addr: string | undefined | null): string {
  return (addr || "unknown").replace(/^::ffff:/, "");
}

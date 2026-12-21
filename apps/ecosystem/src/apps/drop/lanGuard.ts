/**
 * Yerel Aktarım (mobil istemci) için düz-metin HTTP koruması.
 *
 * Android `network_security_config.xml` CIDR bloklarını (192.168.0.0/16, 10.0.0.0/8 vb.)
 * desteklemediği için yerel LAN IP'lerine `http://<ip>:<port>` ile bağlanabilmek adına
 * base-config cleartext açık tutulur; dış Google/Firebase/GitHub alan adları ise OS düzeyinde
 * HTTPS'e zorlanır. Uygulama katmanında da bu modül yalnızca özel/LAN IPv4 adresleri ve
 * localhost için HTTP URL üretir; dış ağ HTTP hedeflerini kesin olarak reddeder.
 */

const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** Yalnızca RFC1918 (10/8, 172.16/12, 192.168/16), link-local (169.254/16) ve loopback adreslerine izin verir. */
export function isPrivateLanHost(host: string): boolean {
  const value = host.trim().toLowerCase();
  if (value === "localhost" || value === "::1" || value === "[::1]") return true;

  const match = IPV4_PATTERN.exec(value);
  if (!match) return false;

  const parts = match.slice(1, 5);
  const octets = parts.map(Number);
  if (octets.some((octet, i) => octet > 255 || String(octet) !== parts[i])) return false;

  const [a, b] = octets as [number, number, number, number];
  if (a === 10 || a === 127) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

/** Geçerli bir LAN hedefi için `http://ip:port` üretir; aksi halde `null` döner. */
export function buildLanBaseUrl(ip: string, port: number): string | null {
  const host = ip.trim();
  if (!host || !isPrivateLanHost(host)) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  const formattedHost = host === "::1" ? "[::1]" : host;
  return `http://${formattedHost}:${port}`;
}

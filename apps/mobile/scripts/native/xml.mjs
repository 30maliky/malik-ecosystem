import fs from "node:fs";
import path from "node:path";

const UPDATE_PATHS_XML = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="apk_updates" path="apk_updates/" />
</paths>
`;

/**
 * Android network_security_config.xml
 *
 * Neden base-config cleartextTrafficPermitted="true"?
 * - Android'in <domain-config> yapısı CIDR bloklarını (192.168.0.0/16, 10.0.0.0/8, 172.16.0.0/12)
 *   ve joker IP aralıklarını desteklemez.
 * - Yerel Aktarım (localDrop), aynı Wi-Fi'daki PC'nin dinamik LAN IP'sine (http://<LAN-IP>:47831)
 *   internetsiz doğrudan HTTP bağlantısı kurar.
 *
 * En dar kapsamlı güvenlik dengesi:
 * 1. Üretimde kullanılan tüm bilinen harici alan adları (Google, Firebase, GitHub) aşağıda
 *    <domain-config cleartextTrafficPermitted="false"> ile işletim sistemi düzeyinde HTTPS'e zorlanır.
 * 2. Trust anchors yalnızca sistem sertifikalarıyla (<certificates src="system" />) sınırlandırılır.
 * 3. Uygulama katmanında apps/ecosystem/src/apps/drop/lanGuard.ts yalnızca RFC1918 / link-local /
 *    localhost IP'lerine HTTP isteği üretir; dış ağ HTTP hedeflerini reddeder.
 */
const NETWORK_SECURITY_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <!--
        Android domain-config CIDR desteklemediği için Yerel Aktarım (localDrop) kapsamında
        dinamik LAN IP'lerine (192.168.x.x, 10.x.x.x, 172.16-31.x.x) HTTP erişimi base-config
        üzerinden açık tutulur. Uygulama katmanında lanGuard.ts dış ağ HTTP hedeflerini engeller.
    -->
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>

    <!-- Üretimdeki tüm harici servis alan adları işletim sistemi düzeyinde yalnızca HTTPS'e zorlanır. -->
    <domain-config cleartextTrafficPermitted="false">
        <domain includeSubdomains="true">googleapis.com</domain>
        <domain includeSubdomains="true">google.com</domain>
        <domain includeSubdomains="true">gstatic.com</domain>
        <domain includeSubdomains="true">firebaseapp.com</domain>
        <domain includeSubdomains="true">firebaseio.com</domain>
        <domain includeSubdomains="true">cloudfunctions.net</domain>
        <domain includeSubdomains="true">github.com</domain>
        <domain includeSubdomains="true">githubusercontent.com</domain>
        <domain includeSubdomains="true">jsdelivr.net</domain>
        <domain includeSubdomains="true">huggingface.co</domain>
    </domain-config>
</network-security-config>
`;

/**
 * res/xml altındaki FileProvider ve Network Security Config XML dosyalarını yazar.
 * @param {string} appDir - android/app dizini
 */
export function writeAndroidXmlResources(appDir) {
  const resXmlDir = path.join(appDir, "src", "main", "res", "xml");
  fs.mkdirSync(resXmlDir, { recursive: true });
  fs.writeFileSync(path.join(resXmlDir, "malik_update_paths.xml"), UPDATE_PATHS_XML, "utf8");
  fs.writeFileSync(
    path.join(resXmlDir, "network_security_config.xml"),
    NETWORK_SECURITY_CONFIG_XML,
    "utf8"
  );
}

import fs from "node:fs";
import path from "node:path";

const REQUIRED_PERMISSIONS = [
  `<uses-permission android:name="android.permission.RECORD_AUDIO" />`,
  `<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />`,
  `<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />`,
  `<uses-permission android:name="android.permission.VIBRATE" />`,
  `<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />`
];

/**
 * AndroidManifest.xml dosyasını izinler, networkSecurityConfig, Share Target ve
 * FileProvider ile idempotent biçimde günceller.
 * @param {string} appDir - android/app dizini
 */
export function patchAndroidManifest(appDir) {
  const manifestPath = path.join(appDir, "src", "main", "AndroidManifest.xml");
  if (!fs.existsSync(manifestPath)) return;

  let manifest = fs.readFileSync(manifestPath, "utf8");

  const missingPerms = REQUIRED_PERMISSIONS.filter((p) => !manifest.includes(p));
  if (missingPerms.length > 0) {
    manifest = manifest.replace(
      `<uses-permission android:name="android.permission.INTERNET" />`,
      `<uses-permission android:name="android.permission.INTERNET" />\n    ${missingPerms.join("\n    ")}`
    );
  }

  // minSdkVersion=24+ ile genel usesCleartextTraffic bayrağı yerine network_security_config.xml
  // tek yetkili ağ güvenliği politikası olarak kullanılır.
  manifest = manifest.replace(/\r?\n?[ \t]*android:usesCleartextTraffic="(?:true|false)"/g, "");

  if (!manifest.includes("android:networkSecurityConfig")) {
    manifest = manifest.replace(
      "<application",
      `<application\n        android:networkSecurityConfig="@xml/network_security_config"`
    );
  }

  // Android Share Target intent-filter (YouTube/Instagram/X/TikTok -> Paylaş -> Malik Ecosystem)
  if (!manifest.includes("android.intent.action.SEND")) {
    manifest = manifest.replace(
      "</activity>",
      `            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>
        </activity>`
    );
  }

  // Uygulama içi APK güncelleyici için özel FileProvider
  if (!manifest.includes("malik_update_paths")) {
    manifest = manifest.replace(
      "</application>",
      `        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.apkprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/malik_update_paths" />
        </provider>
    </application>`
    );
  }

  fs.writeFileSync(manifestPath, manifest, "utf8");
}

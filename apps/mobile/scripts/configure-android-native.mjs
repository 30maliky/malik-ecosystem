import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const androidDir = path.resolve(__dirname, "..", "android");
const appDir = path.join(androidDir, "app");
const resXmlDir = path.join(appDir, "src", "main", "res", "xml");
const javaPkgDir = path.join(appDir, "src", "main", "java", "com", "malik", "ecosystem");
const manifestPath = path.join(appDir, "src", "main", "AndroidManifest.xml");
const appBuildGradlePath = path.join(appDir, "build.gradle");
const variablesGradlePath = path.join(androidDir, "variables.gradle");
const mainActivityPath = path.join(javaPkgDir, "MainActivity.java");

// Increment this integer ONLY when native Android shell capabilities change.
export const NATIVE_SHELL_VERSION = 3;

const isDirectRun =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runConfigure();
}

function runConfigure() {
  if (!fs.existsSync(appDir)) {
    console.error("[android-native] Android app directory not found:", appDir);
    process.exit(1);
  }

// 0. Bump minSdkVersion from 23 -> 24 (required by youtubedl-android 0.18.1)
if (fs.existsSync(variablesGradlePath)) {
  let vars = fs.readFileSync(variablesGradlePath, "utf8");
  vars = vars.replace(/minSdkVersion\s*=\s*2[0-3]/, "minSdkVersion = 24");
  fs.writeFileSync(variablesGradlePath, vars, "utf8");
}

// 1. Write FileProvider paths XML for in-app APK self-updater
fs.mkdirSync(resXmlDir, { recursive: true });
fs.writeFileSync(
  path.join(resXmlDir, "malik_update_paths.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="apk_updates" path="apk_updates/" />
</paths>
`,
  "utf8"
);

// 2. Patch AndroidManifest.xml: RECORD_AUDIO, REQUEST_INSTALL_PACKAGES, VIBRATE, FileProvider, and Share Target (ACTION_SEND)
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, "utf8");

  const perms = [
    `<uses-permission android:name="android.permission.RECORD_AUDIO" />`,
    `<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />`,
    `<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />`,
    `<uses-permission android:name="android.permission.VIBRATE" />`
  ];
  const missingPerms = perms.filter((p) => !manifest.includes(p));
  if (missingPerms.length > 0) {
    manifest = manifest.replace(
      `<uses-permission android:name="android.permission.INTERNET" />`,
      `<uses-permission android:name="android.permission.INTERNET" />\n    ${missingPerms.join("\n    ")}`
    );
  }

  // Allow cleartext HTTP for local LAN Yerel Aktarım (192.168.x.x / 10.x.x.x) inside WebView
  if (!manifest.includes("android:usesCleartextTraffic")) {
    manifest = manifest.replace(
      "<application",
      `<application\n        android:usesCleartextTraffic="true"`
    );
  }

  // Add Android Share Target intent-filter (YouTube/Instagram/X/TikTok -> Share -> Malik Ecosystem)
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

  // Add dedicated FileProvider for in-app APK installer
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

// 3. Patch app/build.gradle: deterministic signingConfigs, youtubedl-android 0.18.1, play-services-auth, packaging & ABI filters
if (fs.existsSync(appBuildGradlePath)) {
  let gradle = fs.readFileSync(appBuildGradlePath, "utf8");

  if (!gradle.includes("abiFilters")) {
    gradle = gradle.replace(
      /defaultConfig\s*\{/,
      `defaultConfig {\n        ndk {\n            abiFilters 'arm64-v8a', 'armeabi-v7a'\n        }`
    );
  }

  if (!gradle.includes("signingConfigs")) {
    gradle = gradle.replace(
      /buildTypes\s*\{/,
      `signingConfigs {
        debug {
            def persistentKeystore = file("\${System.getProperty('user.home')}/.android/malik-persistent.keystore")
            if (persistentKeystore.exists()) {
                storeFile persistentKeystore
                storePassword "android"
                keyAlias "androiddebugkey"
                keyPassword "android"
            }
        }
    }
    buildTypes {`
    );
  }

  if (!gradle.includes("useLegacyPackaging")) {
    gradle = gradle.replace(
      /android\s*\{/,
      `android {\n    packagingOptions {\n        jniLibs {\n            useLegacyPackaging = true\n        }\n    }`
    );
  }

  if (!gradle.includes("io.github.junkfood02.youtubedl-android:library")) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation "io.github.junkfood02.youtubedl-android:library:0.18.1"\n    implementation "io.github.junkfood02.youtubedl-android:ffmpeg:0.18.1"\n    implementation "com.google.android.gms:play-services-auth:21.3.0"`
    );
  }

  fs.writeFileSync(appBuildGradlePath, gradle, "utf8");
}

// 4. Write NativeDownloaderPlugin.java (yt-dlp + ffmpeg + Drive v3 + Clipboard + Haptics + Share Target + In-App APK Updater)
fs.mkdirSync(javaPkgDir, { recursive: true });
const pluginJava = `package com.malik.ecosystem;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;

import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import kotlin.Unit;

@CapacitorPlugin(name = "NativeDownloader")
public class NativeDownloaderPlugin extends Plugin {
    private static final int NATIVE_SHELL_VERSION = ${NATIVE_SHELL_VERSION};
    private static final String DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
    private static final Pattern URL_PATTERN = Pattern.compile("https?://\\\\S+");
    private static volatile boolean ytDlpInitialized = false;
    private static volatile String pendingSharedUrl = null;
    private static volatile NativeDownloaderPlugin activeInstance = null;

    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final Set<String> canceledJobs = ConcurrentHashMap.newKeySet();

    private ActivityResultLauncher<IntentSenderRequest> driveAuthLauncher;
    private PluginCall pendingAuthCall;

    public static void handleIncomingShareText(String text) {
        if (text == null || text.trim().isEmpty()) return;
        String extracted = text.trim();
        Matcher m = URL_PATTERN.matcher(extracted);
        if (m.find()) {
            extracted = m.group();
        }
        if (!extracted.startsWith("http://") && !extracted.startsWith("https://")) return;
        pendingSharedUrl = extracted;
        NativeDownloaderPlugin inst = activeInstance;
        if (inst != null) {
            JSObject data = new JSObject();
            data.put("url", extracted);
            inst.notifyListeners("sharedUrlReceived", data);
        }
    }

    @Override
    public void load() {
        super.load();
        activeInstance = this;
        driveAuthLauncher = getBridge().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            result -> {
                PluginCall call = pendingAuthCall;
                pendingAuthCall = null;
                if (call == null) return;
                if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
                    call.reject("Google Drive izni verilmedi.");
                    return;
                }
                try {
                    AuthorizationResult authResult = Identity.getAuthorizationClient(getActivity())
                        .getAuthorizationResultFromIntent(result.getData());
                    String token = authResult.getAccessToken();
                    if (token == null || token.isEmpty()) {
                        call.reject("Google Drive erişim anahtarı alınamadı.");
                        return;
                    }
                    JSObject ret = new JSObject();
                    ret.put("accessToken", token);
                    call.resolve(ret);
                } catch (Exception e) {
                    call.reject("Google Drive yetkilendirme hatası: " + e.getMessage());
                }
            }
        );
    }

    private synchronized void ensureEngineInitialized() throws Exception {
        if (ytDlpInitialized) return;
        YoutubeDL.getInstance().init(getContext().getApplicationContext());
        FFmpeg.getInstance().init(getContext().getApplicationContext());
        ytDlpInitialized = true;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", true);
        ret.put("nativeShellVersion", NATIVE_SHELL_VERSION);
        call.resolve(ret);
    }

    @PluginMethod
    public void getShellInfo(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", true);
        ret.put("nativeShellVersion", NATIVE_SHELL_VERSION);
        call.resolve(ret);
    }

    @PluginMethod
    public void readClipboard(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Aktif pencere bulunamadı.");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                ClipboardManager cm = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
                String text = "";
                if (cm != null && cm.hasPrimaryClip()) {
                    ClipData clip = cm.getPrimaryClip();
                    if (clip != null && clip.getItemCount() > 0) {
                        CharSequence cs = clip.getItemAt(0).coerceToText(activity);
                        if (cs != null) text = cs.toString();
                    }
                }
                JSObject ret = new JSObject();
                ret.put("text", text);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Pano okunamadı: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void hapticTap(PluginCall call) {
        try {
            Vibrator v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(18, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(18);
                }
            }
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void consumeSharedUrl(PluginCall call) {
        String url = pendingSharedUrl;
        pendingSharedUrl = null;
        JSObject ret = new JSObject();
        ret.put("url", url != null ? url : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void updateYtDlp(PluginCall call) {
        executor.execute(() -> {
            try {
                ensureEngineInitialized();
                YoutubeDL.UpdateStatus status = YoutubeDL.getInstance().updateYoutubeDL(
                    getContext().getApplicationContext(),
                    YoutubeDL.UpdateChannel._STABLE
                );
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("status", status != null ? status.name() : "DONE");
                call.resolve(ret);
            } catch (Exception e) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("error", e.getMessage() != null ? e.getMessage() : "yt-dlp güncellenemedi");
                call.resolve(ret);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) activeInstance = null;
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String apkUrl = call.getString("url", "");
        final String expectedChecksum = call.getString("checksum", "");
        if (apkUrl == null || (!apkUrl.startsWith("https://github.com/30maliky/malik-ecosystem/")
                && !apkUrl.startsWith("https://objects.githubusercontent.com/"))) {
            call.reject("Yalnızca resmi Malik Ecosystem APK bağlantıları kabul edilir.");
            return;
        }
        executor.execute(() -> {
            File updateDir = new File(getContext().getCacheDir(), "apk_updates");
            if (!updateDir.exists()) updateDir.mkdirs();
            File outApk = new File(updateDir, "MalikEcosystem-update.apk");
            if (outApk.exists()) outApk.delete();

            HttpURLConnection conn = null;
            try {
                emitApkProgress("downloading", 2);
                conn = (HttpURLConnection) new URL(apkUrl).openConnection();
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(60000);
                conn.setInstanceFollowRedirects(true);
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    throw new Exception("APK indirilemedi (HTTP " + code + ").");
                }
                long total = conn.getContentLengthLong();
                MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     OutputStream out = new FileOutputStream(outApk)) {
                    byte[] buf = new byte[65536];
                    long written = 0;
                    long lastEmit = 0;
                    int read;
                    while ((read = in.read(buf)) != -1) {
                        out.write(buf, 0, read);
                        sha256.update(buf, 0, read);
                        written += read;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 350) {
                            lastEmit = now;
                            int pct = total > 0 ? (int) Math.min(99, Math.max(3, (written * 99) / total)) : 35;
                            emitApkProgress("downloading", pct);
                        }
                    }
                    out.flush();
                }

                if (expectedChecksum != null && !expectedChecksum.trim().isEmpty()) {
                    byte[] digest = sha256.digest();
                    StringBuilder hex = new StringBuilder(digest.length * 2);
                    for (byte b : digest) {
                        hex.append(String.format("%02x", b));
                    }
                    if (!hex.toString().equalsIgnoreCase(expectedChecksum.trim())) {
                        outApk.delete();
                        throw new Exception("APK SHA-256 bütünlük doğrulaması başarısız oldu.");
                    }
                }

                emitApkProgress("applying", 100);
                Uri contentUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".apkprovider",
                    outApk
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getContext().startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "APK güncellemesi başlatılamadı.");
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void emitApkProgress(String phase, int percent) {
        JSObject data = new JSObject();
        data.put("phase", phase);
        data.put("percent", percent);
        notifyListeners("apkUpdateProgress", data);
    }

    @PluginMethod
    public void requestDriveToken(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Aktif pencere bulunamadı.");
            return;
        }
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(DRIVE_SCOPE)))
            .build();

        Identity.getAuthorizationClient(activity)
            .authorize(request)
            .addOnSuccessListener(authResult -> {
                if (authResult.hasResolution() && authResult.getPendingIntent() != null) {
                    pendingAuthCall = call;
                    IntentSenderRequest senderRequest = new IntentSenderRequest.Builder(
                        authResult.getPendingIntent().getIntentSender()
                    ).build();
                    driveAuthLauncher.launch(senderRequest);
                } else {
                    String token = authResult.getAccessToken();
                    if (token == null || token.isEmpty()) {
                        call.reject("Google Drive erişim anahtarı alınamadı.");
                        return;
                    }
                    JSObject ret = new JSObject();
                    ret.put("accessToken", token);
                    call.resolve(ret);
                }
            })
            .addOnFailureListener(e -> call.reject("Google Drive bağlantısı başarısız: " + e.getMessage()));
    }

    @PluginMethod
    public void cancel(PluginCall call) {
        String id = call.getString("id", "");
        if (id != null && !id.isEmpty()) {
            canceledJobs.add(id);
            try {
                YoutubeDL.getInstance().destroyProcessById(id);
            } catch (Exception ignored) {
            }
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadToDrive(PluginCall call) {
        final String id = call.getString("id", "dl-" + System.currentTimeMillis());
        final String url = call.getString("url", "");
        final String format = call.getString("format", "mp4");
        final String quality = call.getString("quality", "1080");
        final boolean subtitles = Boolean.TRUE.equals(call.getBoolean("subtitles", false));
        final String accessToken = call.getString("accessToken", "");
        final String folderName = call.getString("folderName", "İndirilenler");

        if (url == null || url.trim().isEmpty()) {
            call.reject("Geçersiz bağlantı.");
            return;
        }
        if (accessToken == null || accessToken.trim().isEmpty()) {
            call.reject("Google Drive erişim izni gerekli.");
            return;
        }

        canceledJobs.remove(id);

        executor.execute(() -> {
            String safeId = id.replaceAll("[^a-zA-Z0-9_-]", "");
            if (safeId.isEmpty()) safeId = "dl_" + System.currentTimeMillis();
            File tempDir = new File(new File(getContext().getCacheDir(), "malik_dl"), safeId);
            try {
                if (!tempDir.exists()) tempDir.mkdirs();

                emitProgress(id, "downloading", 2, "Motor hazırlanıyor...", "");
                File downloadedFile;

                if ("direct".equalsIgnoreCase(format)) {
                    downloadedFile = downloadDirectFile(id, url.trim(), tempDir);
                } else {
                    ensureEngineInitialized();
                    downloadedFile = downloadWithYtDlp(id, url.trim(), format, quality, subtitles, tempDir);
                }

                if (canceledJobs.contains(id)) {
                    emitProgress(id, "canceled", 0, "", "");
                    call.reject("İndirme iptal edildi.");
                    return;
                }

                if (downloadedFile == null || !downloadedFile.exists() || downloadedFile.length() == 0) {
                    throw new Exception("İndirilen dosya oluşturulamadı.");
                }

                emitProgress(id, "processing", 76, "Google Drive klasörü hazırlanıyor...", "");
                String folderId = findOrCreateDriveFolder(accessToken, folderName);

                emitProgress(id, "processing", 78, "Google Drive'a yükleniyor...", "");
                JSONObject uploaded = uploadFileToDriveResumable(id, accessToken, folderId, downloadedFile);

                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("fileName", downloadedFile.getName());
                res.put("fileSizeBytes", downloadedFile.length());
                res.put("driveFileId", uploaded.optString("id", ""));
                res.put("driveWebViewLink", uploaded.optString("webViewLink", ""));
                call.resolve(res);
            } catch (Exception e) {
                if (canceledJobs.contains(id)) {
                    emitProgress(id, "canceled", 0, "", "");
                    call.reject("İndirme iptal edildi.");
                } else {
                    String msg = e.getMessage() != null ? e.getMessage() : "İndirme hatası";
                    emitProgress(id, "error", 0, "", msg);
                    call.reject(msg);
                }
            } finally {
                canceledJobs.remove(id);
                deleteRecursive(tempDir);
            }
        });
    }

    private File downloadDirectFile(String id, String urlStr, File tempDir) throws Exception {
        if (!urlStr.startsWith("http://") && !urlStr.startsWith("https://")) {
            throw new Exception("Yalnızca HTTP/HTTPS bağlantıları desteklenir.");
        }
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setInstanceFollowRedirects(true);
        int code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            throw new Exception("Sunucu yanıtı: HTTP " + code);
        }

        String pathPart = new URL(urlStr).getPath();
        String fileName = "dosya.bin";
        if (pathPart != null && pathPart.contains("/")) {
            String candidate = pathPart.substring(pathPart.lastIndexOf('/') + 1);
            if (!candidate.isEmpty()) fileName = candidate.replaceAll("[^a-zA-Z0-9._-]", "_");
        }
        File outFile = new File(tempDir, fileName);
        long total = conn.getContentLengthLong();

        try (InputStream in = new BufferedInputStream(conn.getInputStream());
             OutputStream out = new FileOutputStream(outFile)) {
            byte[] buf = new byte[65536];
            long written = 0;
            long lastEmit = 0;
            int read;
            while ((read = in.read(buf)) != -1) {
                if (canceledJobs.contains(id)) throw new Exception("İptal edildi.");
                out.write(buf, 0, read);
                written += read;
                long now = System.currentTimeMillis();
                if (now - lastEmit > 500) {
                    lastEmit = now;
                    int pct = total > 0 ? (int) Math.min(74, Math.max(5, (written * 74) / total)) : 35;
                    emitProgress(id, "downloading", pct, "Dosya indiriliyor...", "");
                }
            }
        } finally {
            conn.disconnect();
        }
        return outFile;
    }

    private File downloadWithYtDlp(
        String id,
        String url,
        String format,
        String quality,
        boolean subtitles,
        File tempDir
    ) throws Exception {
        YoutubeDLRequest req = new YoutubeDLRequest(url);
        req.addOption("-o", new File(tempDir, "%(title).120s.%(ext)s").getAbsolutePath());
        req.addOption("--no-playlist");
        req.addOption("--no-mtime");
        req.addOption("--restrict-filenames");

        if ("mp3".equalsIgnoreCase(format) || "m4a".equalsIgnoreCase(format)) {
            req.addOption("-x");
            req.addOption("--audio-format", format.toLowerCase());
            String q = (quality != null && quality.matches("\\\\d+")) ? quality + "K" : "192K";
            req.addOption("--audio-quality", q);
        } else {
            String fmtExpr;
            if ("1080".equals(quality) || "720".equals(quality) || "480".equals(quality)) {
                fmtExpr = "bestvideo[height<=" + quality + "][ext=mp4]+bestaudio[ext=m4a]/best[height<=" + quality + "][ext=mp4]/best[height<=" + quality + "]/best";
            } else {
                fmtExpr = "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best";
            }
            req.addOption("-f", fmtExpr);
            req.addOption("--merge-output-format", "mp4");
        }

        if (subtitles) {
            req.addOption("--write-subs");
            req.addOption("--sub-langs", "tr,en");
        }

        final long[] lastEmit = {0};
        YoutubeDL.getInstance().execute(req, id, (progress, etaInSeconds, line) -> {
            long now = System.currentTimeMillis();
            if (now - lastEmit[0] > 450) {
                lastEmit[0] = now;
                int scaled = progress >= 0 ? (int) Math.min(74, Math.max(3, Math.round(progress * 0.74f))) : 10;
                String etaText = etaInSeconds > 0 ? (etaInSeconds + " sn") : "";
                emitProgress(id, "downloading", scaled, "Telefonda indiriliyor...", etaText);
            }
            return Unit.INSTANCE;
        });

        File[] files = tempDir.listFiles();
        if (files == null || files.length == 0) return null;
        File best = null;
        for (File f : files) {
            if (!f.isFile()) continue;
            String name = f.getName().toLowerCase();
            if (name.endsWith(".part") || name.endsWith(".ytdl")) continue;
            if (best == null || f.length() > best.length()) {
                best = f;
            }
        }
        return best;
    }

    private String findOrCreateDriveFolder(String accessToken, String folderName) throws Exception {
        String safeName = folderName.replace("\\\\", "\\\\\\\\").replace("'", "\\\\'");
        String q = "name='" + safeName + "' and mimeType='application/vnd.google-apps.folder' and trashed=false and 'root' in parents";
        String searchUrl = "https://www.googleapis.com/drive/v3/files?q="
            + URLEncoder.encode(q, "UTF-8")
            + "&fields=files(id,name)&pageSize=1";

        HttpURLConnection conn = (HttpURLConnection) new URL(searchUrl).openConnection();
        conn.setRequestMethod("GET");
        conn.setRequestProperty("Authorization", "Bearer " + accessToken);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(15000);
        int code = conn.getResponseCode();
        String body = readStream(code >= 200 && code < 300 ? conn.getInputStream() : conn.getErrorStream());
        conn.disconnect();

        if (code == 401 || code == 403) {
            throw new Exception("Google Drive API izni reddedildi (HTTP " + code + "). Google Cloud Console'da malik-ecosystem projesinde Google Drive API'nin açık olduğundan emin ol.");
        }
        if (code < 200 || code >= 300) {
            throw new Exception("Drive klasörü aranamadı (HTTP " + code + ").");
        }

        JSONObject parsed = new JSONObject(body);
        JSONArray files = parsed.optJSONArray("files");
        if (files != null && files.length() > 0) {
            return files.getJSONObject(0).getString("id");
        }

        HttpURLConnection createConn = (HttpURLConnection) new URL("https://www.googleapis.com/drive/v3/files?fields=id").openConnection();
        createConn.setRequestMethod("POST");
        createConn.setRequestProperty("Authorization", "Bearer " + accessToken);
        createConn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        createConn.setDoOutput(true);
        JSONObject meta = new JSONObject();
        meta.put("name", folderName);
        meta.put("mimeType", "application/vnd.google-apps.folder");
        byte[] metaBytes = meta.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream out = createConn.getOutputStream()) {
            out.write(metaBytes);
        }
        int createCode = createConn.getResponseCode();
        String createBody = readStream(createCode >= 200 && createCode < 300 ? createConn.getInputStream() : createConn.getErrorStream());
        createConn.disconnect();
        if (createCode < 200 || createCode >= 300) {
            throw new Exception("Drive klasörü oluşturulamadı (HTTP " + createCode + ").");
        }
        return new JSONObject(createBody).getString("id");
    }

    private JSONObject uploadFileToDriveResumable(String id, String accessToken, String folderId, File file) throws Exception {
        String mimeType = guessMimeType(file.getName());
        JSONObject meta = new JSONObject();
        meta.put("name", file.getName());
        JSONArray parents = new JSONArray();
        parents.put(folderId);
        meta.put("parents", parents);
        byte[] metaBytes = meta.toString().getBytes(StandardCharsets.UTF_8);

        HttpURLConnection initConn = (HttpURLConnection) new URL(
            "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink,size"
        ).openConnection();
        initConn.setRequestMethod("POST");
        initConn.setRequestProperty("Authorization", "Bearer " + accessToken);
        initConn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        initConn.setRequestProperty("X-Upload-Content-Type", mimeType);
        initConn.setRequestProperty("X-Upload-Content-Length", String.valueOf(file.length()));
        initConn.setDoOutput(true);
        try (OutputStream out = initConn.getOutputStream()) {
            out.write(metaBytes);
        }
        int initCode = initConn.getResponseCode();
        String uploadUrl = initConn.getHeaderField("Location");
        initConn.disconnect();
        if (initCode < 200 || initCode >= 300 || uploadUrl == null || uploadUrl.isEmpty()) {
            throw new Exception("Google Drive yükleme oturumu başlatılamadı (HTTP " + initCode + ").");
        }

        HttpURLConnection putConn = (HttpURLConnection) new URL(uploadUrl).openConnection();
        putConn.setRequestMethod("PUT");
        putConn.setRequestProperty("Content-Type", mimeType);
        putConn.setFixedLengthStreamingMode(file.length());
        putConn.setDoOutput(true);
        putConn.setConnectTimeout(20000);
        putConn.setReadTimeout(60000);

        long total = file.length();
        try (InputStream in = new BufferedInputStream(new FileInputStream(file));
             OutputStream out = putConn.getOutputStream()) {
            byte[] buf = new byte[262144];
            long sent = 0;
            long lastEmit = 0;
            int read;
            while ((read = in.read(buf)) != -1) {
                if (canceledJobs.contains(id)) throw new Exception("İptal edildi.");
                out.write(buf, 0, read);
                sent += read;
                long now = System.currentTimeMillis();
                if (now - lastEmit > 450) {
                    lastEmit = now;
                    int pct = 78 + (int) Math.min(21, (sent * 21) / Math.max(1, total));
                    emitProgress(id, "processing", pct, "Google Drive'a yükleniyor...", "");
                }
            }
            out.flush();
        }

        int putCode = putConn.getResponseCode();
        String putBody = readStream(putCode >= 200 && putCode < 300 ? putConn.getInputStream() : putConn.getErrorStream());
        putConn.disconnect();
        if (putCode < 200 || putCode >= 300) {
            throw new Exception("Google Drive yüklemesi başarısız (HTTP " + putCode + ").");
        }
        return new JSONObject(putBody);
    }

    private void emitProgress(String id, String status, int percent, String speed, String etaOrError) {
        JSObject data = new JSObject();
        data.put("id", id);
        data.put("status", status);
        data.put("percent", percent);
        if (speed != null && !speed.isEmpty()) data.put("speed", speed);
        if ("error".equals(status)) {
            data.put("error", etaOrError);
        } else if (etaOrError != null && !etaOrError.isEmpty()) {
            data.put("eta", etaOrError);
        }
        notifyListeners("nativeDownloadProgress", data);
    }

    private static String guessMimeType(String fileName) {
        String lower = fileName.toLowerCase();
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".webm")) return "video/webm";
        if (lower.endsWith(".mkv")) return "video/x-matroska";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".m4a")) return "audio/mp4";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".zip")) return "application/zip";
        return "application/octet-stream";
    }

    private static String readStream(InputStream stream) throws Exception {
        if (stream == null) return "";
        try (InputStream in = stream; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int r;
            while ((r = in.read(buf)) != -1) out.write(buf, 0, r);
            return out.toString("UTF-8");
        }
    }

    private static void deleteRecursive(File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File child : children) deleteRecursive(child);
            }
        }
        target.delete();
    }
}
`;
fs.writeFileSync(path.join(javaPkgDir, "NativeDownloaderPlugin.java"), pluginJava, "utf8");

// 5. Register NativeDownloaderPlugin & handle Android Share Target intents in MainActivity.java
if (fs.existsSync(mainActivityPath)) {
  const mainAct = `package com.malik.ecosystem;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeDownloaderPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView wv = getBridge().getWebView();
            wv.setVerticalScrollBarEnabled(false);
            wv.setHorizontalScrollBarEnabled(false);
            wv.setOverScrollMode(View.OVER_SCROLL_NEVER);
        }
        dispatchShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        dispatchShareIntent(intent);
    }

    private void dispatchShareIntent(Intent intent) {
        if (intent == null) return;
        if (Intent.ACTION_SEND.equals(intent.getAction()) && "text/plain".equals(intent.getType())) {
            String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (sharedText != null && !sharedText.isEmpty()) {
                NativeDownloaderPlugin.handleIncomingShareText(sharedText);
            }
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, mainAct, "utf8");
}

  console.log(`[android-native] Configured Super Shell v${NATIVE_SHELL_VERSION}: yt-dlp+ffmpeg, Drive v3, Clipboard, Haptics, Share Target, In-App APK Updater, and deterministic signingConfigs.`);
}

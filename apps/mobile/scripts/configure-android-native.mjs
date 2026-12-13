import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const androidDir = path.resolve(__dirname, "..", "android");
const appDir = path.join(androidDir, "app");
const javaPkgDir = path.join(appDir, "src", "main", "java", "com", "malik", "ecosystem");
const manifestPath = path.join(appDir, "src", "main", "AndroidManifest.xml");
const appBuildGradlePath = path.join(appDir, "build.gradle");
const variablesGradlePath = path.join(androidDir, "variables.gradle");
const mainActivityPath = path.join(javaPkgDir, "MainActivity.java");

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

// 1. Patch AndroidManifest.xml: RECORD_AUDIO (Farsça mic)
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, "utf8");
  if (!manifest.includes("android.permission.RECORD_AUDIO")) {
    manifest = manifest.replace(
      "<uses-permission android:name=\"android.permission.INTERNET\" />",
      "<uses-permission android:name=\"android.permission.INTERNET\" />\n    <uses-permission android:name=\"android.permission.RECORD_AUDIO\" />\n    <uses-permission android:name=\"android.permission.MODIFY_AUDIO_SETTINGS\" />"
    );
  }
  fs.writeFileSync(manifestPath, manifest, "utf8");
}

// 2. Patch app/build.gradle: youtubedl-android (library + ffmpeg 0.18.1), play-services-auth, packaging & ABI filters
if (fs.existsSync(appBuildGradlePath)) {
  let gradle = fs.readFileSync(appBuildGradlePath, "utf8");

  if (!gradle.includes("abiFilters")) {
    gradle = gradle.replace(
      /defaultConfig\s*\{/,
      `defaultConfig {\n        ndk {\n            abiFilters 'arm64-v8a', 'armeabi-v7a'\n        }`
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

// 3. Write NativeDownloaderPlugin.java (on-device yt-dlp + ffmpeg -> Google Drive API upload -> auto delete cache)
fs.mkdirSync(javaPkgDir, { recursive: true });
const pluginJava = `package com.malik.ecosystem;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;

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
import java.util.Collections;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import kotlin.Unit;

@CapacitorPlugin(name = "NativeDownloader")
public class NativeDownloaderPlugin extends Plugin {
    private static final String DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
    private static volatile boolean ytDlpInitialized = false;
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final Set<String> canceledJobs = ConcurrentHashMap.newKeySet();

    private ActivityResultLauncher<IntentSenderRequest> driveAuthLauncher;
    private PluginCall pendingAuthCall;

    @Override
    public void load() {
        super.load();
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
        call.resolve(ret);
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
            File tempDir = new File(new File(getContext().getCacheDir(), "malik_dl"), id);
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
        String safeName = folderName.replace("'", "\\\\'");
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
            throw new Exception("Google Drive API izni reddedildi (HTTP " + code + "). Google Cloud Console'da Google Drive API'nin açık olduğundan emin ol.");
        }
        if (code < 200 || code >= 300) {
            throw new Exception("Drive klasörü aranamadı (HTTP " + code + ").");
        }

        JSONObject parsed = new JSONObject(body);
        JSONArray files = parsed.optJSONArray("files");
        if (files != null && files.length() > 0) {
            return files.getJSONObject(0).getString("id");
        }

        // Folder not found -> create it in Google Drive root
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

// 4. Register NativeDownloaderPlugin in MainActivity.java
if (fs.existsSync(mainActivityPath)) {
  let mainAct = fs.readFileSync(mainActivityPath, "utf8");
  if (!mainAct.includes("NativeDownloaderPlugin")) {
    mainAct = `package com.malik.ecosystem;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeDownloaderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
    fs.writeFileSync(mainActivityPath, mainAct, "utf8");
  }
}

console.log("[android-native] Configured NativeDownloaderPlugin (youtubedl-android 0.18.1 + Drive v3 upload) and RECORD_AUDIO permission.");

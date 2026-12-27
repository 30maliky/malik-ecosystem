package com.malik.ecosystem;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.MediaStore;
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
import java.util.Iterator;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import kotlin.Unit;

@CapacitorPlugin(name = "NativeDownloader")
public class NativeDownloaderPlugin extends Plugin {
    private static final int NATIVE_SHELL_VERSION = __NATIVE_SHELL_VERSION__;
    private static final String DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
    private static final Pattern URL_PATTERN = Pattern.compile("https?://\\S+");
    private static volatile boolean ytDlpInitialized = false;
    private static volatile String pendingSharedUrl = null;
    private static volatile NativeDownloaderPlugin activeInstance = null;

    private final ExecutorService executor = Executors.newFixedThreadPool(4);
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
        if (apkUrl == null || (!apkUrl.startsWith("https://github.com/30maliky/malik-ecosystem/releases/download/")
                && !apkUrl.startsWith("https://objects.githubusercontent.com/"))) {
            call.reject("Yalnızca resmi Malik Ecosystem APK bağlantıları kabul edilir.");
            return;
        }
        final String trimmedChecksum = expectedChecksum == null ? "" : expectedChecksum.trim();
        if (!trimmedChecksum.matches("^[a-fA-F0-9]{64}$")) {
            call.reject("APK kurulumu için geçerli SHA-256 doğrulama kodu zorunludur.");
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

                byte[] digest = sha256.digest();
                StringBuilder hex = new StringBuilder(digest.length * 2);
                for (byte b : digest) {
                    hex.append(String.format("%02x", b));
                }
                if (!hex.toString().equalsIgnoreCase(trimmedChecksum)) {
                    outApk.delete();
                    throw new Exception("APK SHA-256 bütünlük doğrulaması başarısız oldu.");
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
    public void downloadToDevice(PluginCall call) {
        final String id = call.getString("id", "dl-" + System.currentTimeMillis());
        final String url = call.getString("url", "");
        final String format = call.getString("format", "mp4");
        final String quality = call.getString("quality", "best");

        if (url == null || url.trim().isEmpty()) {
            call.reject("Geçersiz bağlantı.");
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
                    downloadedFile = downloadWithYtDlp(id, url.trim(), format, quality, false, tempDir);
                }

                if (canceledJobs.contains(id)) {
                    emitProgress(id, "canceled", 0, "", "");
                    call.reject("İndirme iptal edildi.");
                    return;
                }

                if (downloadedFile == null || !downloadedFile.exists() || downloadedFile.length() == 0) {
                    throw new Exception("İndirilen dosya oluşturulamadı.");
                }

                emitProgress(id, "processing", 88, "Cihaza kaydediliyor...", "");
                String savedLocation = saveFileToDeviceStorage(downloadedFile);
                emitProgress(id, "completed", 100, "", "");

                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("fileName", downloadedFile.getName());
                res.put("fileSizeBytes", downloadedFile.length());
                res.put("savedLocation", savedLocation);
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

    private String saveFileToDeviceStorage(File sourceFile) throws Exception {
        Context ctx = getContext();
        String fileName = sourceFile.getName();
        String mimeType = guessMimeType(fileName);

        boolean isVideo = mimeType.startsWith("video/");
        boolean isImage = mimeType.startsWith("image/");
        boolean isAudio = mimeType.startsWith("audio/");

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = ctx.getContentResolver();
            Uri collection;
            String relativePath;
            String label;

            if (isVideo) {
                collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                relativePath = Environment.DIRECTORY_MOVIES + "/Malik";
                label = "Galeri (Videolar)";
            } else if (isImage) {
                collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                relativePath = Environment.DIRECTORY_PICTURES + "/Malik";
                label = "Galeri (Resimler)";
            } else if (isAudio) {
                collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
                relativePath = Environment.DIRECTORY_MUSIC + "/Malik";
                label = "Müzik";
            } else {
                collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                relativePath = Environment.DIRECTORY_DOWNLOADS;
                label = "İndirilenler";
            }

            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath);
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);

            Uri itemUri = resolver.insert(collection, values);
            if (itemUri == null) {
                throw new Exception("Cihaz depolama alanına kayıt oluşturulamadı.");
            }

            try (InputStream in = new FileInputStream(sourceFile);
                 OutputStream out = resolver.openOutputStream(itemUri)) {
                if (out == null) {
                    throw new Exception("Dosya yazma akışı açılamadı.");
                }
                byte[] buf = new byte[65536];
                int read;
                while ((read = in.read(buf)) != -1) {
                    out.write(buf, 0, read);
                }
                out.flush();
            } catch (Exception writeErr) {
                try { resolver.delete(itemUri, null, null); } catch (Exception ignored) {}
                throw writeErr;
            }

            ContentValues doneValues = new ContentValues();
            doneValues.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(itemUri, doneValues, null, null);
            return label;
        }

        // Legacy Android (< 10) fallback
        String dirType = isVideo
                ? Environment.DIRECTORY_MOVIES
                : isImage
                    ? Environment.DIRECTORY_PICTURES
                    : isAudio
                        ? Environment.DIRECTORY_MUSIC
                        : Environment.DIRECTORY_DOWNLOADS;
        File publicDir = Environment.getExternalStoragePublicDirectory(dirType);
        if (!publicDir.exists()) publicDir.mkdirs();
        File target = new File(publicDir, fileName);
        try (InputStream in = new FileInputStream(sourceFile);
             OutputStream out = new FileOutputStream(target)) {
            byte[] buf = new byte[65536];
            int read;
            while ((read = in.read(buf)) != -1) {
                out.write(buf, 0, read);
            }
            out.flush();
        }
        MediaScannerConnection.scanFile(ctx, new String[]{target.getAbsolutePath()}, new String[]{mimeType}, null);
        return isVideo || isImage ? "Galeri" : isAudio ? "Müzik" : "İndirilenler";
    }

    /**
     * Universal CORS-free HTTP bridge for OTA/JS features (e.g. X/Instagram photo resolvers,
     * external APIs) without requiring future APK rebuilds.
     */
    @PluginMethod
    public void httpFetch(PluginCall call) {
        final String urlStr = call.getString("url", "");
        final String method = call.getString("method", "GET").toUpperCase();
        final JSObject headers = call.getObject("headers", new JSObject());
        final String body = call.getString("body", null);
        final int rawTimeout = call.getInt("timeoutMs", 15000);
        final int timeoutMs = Math.max(1500, Math.min(rawTimeout, 60000));

        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("Geçersiz URL.");
            return;
        }

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(urlStr.trim()).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setRequestMethod(method);
                conn.setConnectTimeout(timeoutMs);
                conn.setReadTimeout(timeoutMs);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36");

                if (headers != null) {
                    Iterator<String> keys = headers.keys();
                    while (keys.hasNext()) {
                        String key = keys.next();
                        String val = headers.optString(key, null);
                        if (key != null && val != null) {
                            conn.setRequestProperty(key, val);
                        }
                    }
                }

                if (body != null && ("POST".equals(method) || "PUT".equals(method) || "PATCH".equals(method))) {
                    conn.setDoOutput(true);
                    byte[] payload = body.getBytes(StandardCharsets.UTF_8);
                    try (OutputStream out = conn.getOutputStream()) {
                        out.write(payload);
                        out.flush();
                    }
                }

                int status = conn.getResponseCode();
                String contentType = conn.getContentType() != null ? conn.getContentType() : "";
                String finalUrl = conn.getURL() != null ? conn.getURL().toString() : urlStr;
                InputStream stream = status >= 200 && status < 400 ? conn.getInputStream() : conn.getErrorStream();

                String responseBody = "";
                if (stream != null) {
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    byte[] buf = new byte[16384];
                    int total = 0;
                    int maxBytes = 2 * 1024 * 1024;
                    int read;
                    try (InputStream in = new BufferedInputStream(stream)) {
                        while ((read = in.read(buf)) != -1) {
                            int remaining = maxBytes - total;
                            if (remaining <= 0) break;
                            int toWrite = Math.min(read, remaining);
                            baos.write(buf, 0, toWrite);
                            total += toWrite;
                        }
                    }
                    responseBody = baos.toString(StandardCharsets.UTF_8.name());
                }

                JSObject res = new JSObject();
                res.put("ok", status >= 200 && status < 300);
                res.put("status", status);
                res.put("finalUrl", finalUrl);
                res.put("contentType", contentType);
                res.put("body", responseBody);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "HTTP isteği başarısız.");
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    /**
     * Universal direct-URL saver: downloads any URL (with optional custom headers & filename)
     * and writes straight to Android MediaStore (Galeri / Müzik / İndirilenler).
     */
    @PluginMethod
    public void saveUrlToDevice(PluginCall call) {
        final String id = call.getString("id", "save-" + System.currentTimeMillis());
        final String urlStr = call.getString("url", "");
        final JSObject headers = call.getObject("headers", new JSObject());
        final String requestedName = call.getString("fileName", "");
        final String requestedMime = call.getString("mimeType", "");

        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("Geçersiz bağlantı.");
            return;
        }

        canceledJobs.remove(id);

        executor.execute(() -> {
            String safeId = id.replaceAll("[^a-zA-Z0-9_-]", "");
            if (safeId.isEmpty()) safeId = "save_" + System.currentTimeMillis();
            File tempDir = new File(new File(getContext().getCacheDir(), "malik_dl"), safeId);
            HttpURLConnection conn = null;
            try {
                if (!tempDir.exists()) tempDir.mkdirs();
                emitProgress(id, "downloading", 10, "İndiriliyor...", "");

                conn = (HttpURLConnection) new URL(urlStr.trim()).openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(60000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36");
                if (headers != null) {
                    Iterator<String> keys = headers.keys();
                    while (keys.hasNext()) {
                        String key = keys.next();
                        String val = headers.optString(key, null);
                        if (key != null && val != null) {
                            conn.setRequestProperty(key, val);
                        }
                    }
                }

                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new Exception("Dosya indirilemedi (HTTP " + status + ").");
                }

                String contentType = conn.getContentType() != null ? conn.getContentType() : requestedMime;
                String baseName = requestedName != null ? requestedName.trim() : "";
                if (baseName.isEmpty()) {
                    baseName = "malik_" + System.currentTimeMillis();
                }
                baseName = baseName.replaceAll("[\\\\/:*?\"<>|\\r\\n]+", "_").trim();
                if (!baseName.matches(".*\\.[a-zA-Z0-9]{2,5}$")) {
                    String ext = extFromContentType(contentType);
                    if (!ext.isEmpty()) baseName = baseName + ext;
                }

                File tempFile = new File(tempDir, baseName);
                long totalLen = conn.getContentLengthLong();
                long downloaded = 0;
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     OutputStream out = new FileOutputStream(tempFile)) {
                    byte[] buf = new byte[32768];
                    int read;
                    long lastEmit = 0;
                    while ((read = in.read(buf)) != -1) {
                        if (canceledJobs.contains(id)) {
                            emitProgress(id, "canceled", 0, "", "");
                            call.reject("İndirme iptal edildi.");
                            return;
                        }
                        out.write(buf, 0, read);
                        downloaded += read;
                        long now = System.currentTimeMillis();
                        if (totalLen > 0 && now - lastEmit > 250) {
                            int pct = (int) Math.min(85, Math.max(12, (downloaded * 85L) / totalLen));
                            emitProgress(id, "downloading", pct, "", "");
                            lastEmit = now;
                        }
                    }
                    out.flush();
                }

                if (!tempFile.exists() || tempFile.length() == 0) {
                    throw new Exception("İndirilen dosya boş.");
                }

                emitProgress(id, "processing", 90, "Cihaza kaydediliyor...", "");
                String savedLocation = saveFileToDeviceStorage(tempFile);
                emitProgress(id, "completed", 100, "", "");

                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("fileName", tempFile.getName());
                res.put("fileSizeBytes", tempFile.length());
                res.put("savedLocation", savedLocation);
                call.resolve(res);
            } catch (Exception e) {
                if (!canceledJobs.contains(id)) {
                    String msg = e.getMessage() != null ? e.getMessage() : "Kaydetme hatası";
                    emitProgress(id, "error", 0, "", msg);
                    call.reject(msg);
                }
            } finally {
                if (conn != null) conn.disconnect();
                canceledJobs.remove(id);
                deleteRecursive(tempDir);
            }
        });
    }

    private String extFromContentType(String ct) {
        if (ct == null) return "";
        String lower = ct.toLowerCase();
        if (lower.contains("image/jpeg") || lower.contains("image/jpg")) return ".jpg";
        if (lower.contains("image/png")) return ".png";
        if (lower.contains("image/webp")) return ".webp";
        if (lower.contains("image/gif")) return ".gif";
        if (lower.contains("video/mp4")) return ".mp4";
        if (lower.contains("video/webm")) return ".webm";
        if (lower.contains("audio/mpeg") || lower.contains("audio/mp3")) return ".mp3";
        if (lower.contains("audio/mp4") || lower.contains("audio/m4a")) return ".m4a";
        if (lower.contains("application/pdf")) return ".pdf";
        return "";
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
            String q = (quality != null && quality.matches("\\d+")) ? quality + "K" : "192K";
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
        String safeName = folderName.replace("\\", "\\\\").replace("'", "\\'");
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

package com.malik.ecosystem;

import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "NativeTts")
public class NativeTtsPlugin extends Plugin {
    private static final int MAX_TEXT_LENGTH = 220;
    private static final int MIN_VALID_MP3_BYTES = 201;
    private static final int MAX_CACHE_FILES = 300;
    private static final long MAX_CACHE_BYTES = 30L * 1024L * 1024L;
    private static final int CONNECT_TIMEOUT_MS = 6000;
    private static final int READ_TIMEOUT_MS = 8000;
    private static final String USER_AGENT =
        "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

    private final ExecutorService executor = Executors.newFixedThreadPool(2);

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        executor.shutdownNow();
    }

    private File getCacheDirectory() {
        return new File(getContext().getCacheDir(), "farsca_tts");
    }

    private static String sha1Hex(String input) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-1");
        byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    private static byte[] readFileBytes(File file) throws IOException {
        try (FileInputStream fis = new FileInputStream(file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream((int) Math.max(file.length(), 256))) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        }
    }

    private static void writeFileAtomically(File targetFile, byte[] data) throws IOException {
        File parent = targetFile.getParentFile();
        if (parent != null && !parent.exists()) {
            parent.mkdirs();
        }
        File tempFile = new File(parent, targetFile.getName() + ".tmp." + System.nanoTime());
        try {
            try (FileOutputStream fos = new FileOutputStream(tempFile)) {
                fos.write(data);
                fos.flush();
            }
            if (!tempFile.renameTo(targetFile)) {
                if (targetFile.exists()) {
                    targetFile.delete();
                }
                if (!tempFile.renameTo(targetFile)) {
                    try (FileOutputStream fos = new FileOutputStream(targetFile)) {
                        fos.write(data);
                        fos.flush();
                    }
                }
            }
        } finally {
            if (tempFile.exists()) {
                tempFile.delete();
            }
        }
    }

    private static byte[] downloadGoogleTts(String text) throws IOException {
        String encoded = URLEncoder.encode(text, "UTF-8");
        String endpoint =
            "https://translate.google.com/translate_tts?ie=UTF-8&tl=fa&client=gtx&q=" + encoded;
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setRequestMethod("GET");
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setRequestProperty("Accept", "audio/mpeg, audio/*;q=0.9, */*;q=0.8");
            conn.setRequestProperty("Referer", "https://translate.google.com/");

            int status = conn.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK) {
                throw new IOException("TTS HTTP yanıt kodu: " + status);
            }

            String contentType = conn.getContentType();
            if (contentType != null && !contentType.toLowerCase(Locale.US).contains("audio/")) {
                throw new IOException("TTS beklenmeyen içerik türü döndürdü: " + contentType);
            }

            final int MAX_TTS_BYTES = 2 * 1024 * 1024; // 2 MB safety ceiling
            try (InputStream is = conn.getInputStream();
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int total = 0;
                int n;
                while ((n = is.read(buf)) != -1) {
                    total += n;
                    if (total > MAX_TTS_BYTES) {
                        throw new IOException("TTS yanıtı 2 MB sınırını aştı.");
                    }
                    bos.write(buf, 0, n);
                }
                return bos.toByteArray();
            }
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private static void pruneCacheIfNeeded(File cacheDir) {
        if (cacheDir == null || !cacheDir.isDirectory()) return;
        File[] files = cacheDir.listFiles((dir, name) -> name.endsWith(".mp3"));
        if (files == null || files.length == 0) return;

        long totalBytes = 0;
        for (File f : files) {
            totalBytes += f.length();
        }
        if (files.length <= MAX_CACHE_FILES && totalBytes <= MAX_CACHE_BYTES) {
            return;
        }

        java.util.Arrays.sort(files, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        int remaining = files.length;
        for (File f : files) {
            if (remaining <= MAX_CACHE_FILES && totalBytes <= MAX_CACHE_BYTES) break;
            long len = f.length();
            if (f.delete()) {
                totalBytes -= len;
                remaining--;
            }
        }
    }

    @PluginMethod
    public void synthesize(PluginCall call) {
        String rawText = call.getString("text", "");
        String clean = rawText == null ? "" : rawText.trim();
        if (clean.length() > MAX_TEXT_LENGTH) {
            clean = clean.substring(0, MAX_TEXT_LENGTH).trim();
        }
        if (clean.isEmpty()) {
            JSObject err = new JSObject();
            err.put("ok", false);
            err.put("error", "Seslendirilecek metin boş.");
            call.resolve(err);
            return;
        }

        final String finalClean = clean;

        executor.execute(() -> {
            try {
                File cacheDir = getCacheDirectory();
                // Google Translate TTS serves a single canonical Persian voice; deduplicate cache across voices.
                String hash = sha1Hex("tts-v2:fa:" + finalClean);
                File cacheFile = new File(cacheDir, hash + ".mp3");

                if (cacheFile.isFile() && cacheFile.length() >= MIN_VALID_MP3_BYTES) {
                    byte[] cachedBytes = readFileBytes(cacheFile);
                    if (cachedBytes.length >= MIN_VALID_MP3_BYTES) {
                        cacheFile.setLastModified(System.currentTimeMillis());
                        JSObject ret = new JSObject();
                        ret.put("ok", true);
                        ret.put("cached", true);
                        ret.put(
                            "dataUrl",
                            "data:audio/mpeg;base64," + Base64.encodeToString(cachedBytes, Base64.NO_WRAP)
                        );
                        call.resolve(ret);
                        return;
                    }
                }

                byte[] downloaded = downloadGoogleTts(finalClean);
                if (downloaded == null || downloaded.length < MIN_VALID_MP3_BYTES) {
                    JSObject err = new JSObject();
                    err.put("ok", false);
                    err.put("error", "TTS yanıtı geçersiz veya çok kısa.");
                    call.resolve(err);
                    return;
                }

                try {
                    writeFileAtomically(cacheFile, downloaded);
                    pruneCacheIfNeeded(cacheDir);
                } catch (Exception ignored) {
                    // Disk önbelleği yazılamasa bile ses oynatımı devam etsin
                }

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("cached", false);
                ret.put(
                    "dataUrl",
                    "data:audio/mpeg;base64," + Base64.encodeToString(downloaded, Base64.NO_WRAP)
                );
                call.resolve(ret);
            } catch (Exception e) {
                JSObject err = new JSObject();
                err.put("ok", false);
                err.put("error", e.getMessage() != null ? e.getMessage() : "Native TTS hatası.");
                call.resolve(err);
            }
        });
    }

    @PluginMethod
    public void cacheInfo(PluginCall call) {
        executor.execute(() -> {
            try {
                File cacheDir = getCacheDirectory();
                int count = 0;
                if (cacheDir.isDirectory()) {
                    File[] files = cacheDir.listFiles();
                    if (files != null) {
                        for (File f : files) {
                            if (f.isFile() && f.getName().endsWith(".mp3")) {
                                count++;
                            }
                        }
                    }
                }
                JSObject ret = new JSObject();
                ret.put("count", count);
                ret.put("dir", cacheDir.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                JSObject ret = new JSObject();
                ret.put("count", 0);
                ret.put("dir", "");
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void clearCache(PluginCall call) {
        executor.execute(() -> {
            try {
                File cacheDir = getCacheDirectory();
                int removed = 0;
                if (cacheDir.isDirectory()) {
                    File[] files = cacheDir.listFiles();
                    if (files != null) {
                        for (File f : files) {
                            if (f.isFile() && f.getName().endsWith(".mp3") && f.delete()) {
                                removed++;
                            }
                        }
                    }
                }
                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("removed", removed);
                call.resolve(ret);
            } catch (Exception e) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("removed", 0);
                call.resolve(ret);
            }
        });
    }
}

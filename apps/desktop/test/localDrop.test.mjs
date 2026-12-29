import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const auth = require("../dist/localDrop/auth.js");
const network = require("../dist/localDrop/network.js");
const filenames = require("../dist/localDrop/filenames.js");
const storage = require("../dist/localDrop/storage.js");
const mime = require("../dist/localDrop/mime.js");
const httpUtils = require("../dist/localDrop/httpUtils.js");
const items = require("../dist/localDrop/items.js");
const { ClientTracker } = require("../dist/localDrop/clients.js");
const constants = require("../dist/localDrop/constants.js");

// --- auth.ts ---

test("auth: isWellFormedPin accepts only 6-digit numeric strings", () => {
  assert.equal(auth.isWellFormedPin("000000"), true);
  assert.equal(auth.isWellFormedPin("482913"), true);
  assert.equal(auth.isWellFormedPin("12345"), false);
  assert.equal(auth.isWellFormedPin("1234567"), false);
  assert.equal(auth.isWellFormedPin("12345a"), false);
  assert.equal(auth.isWellFormedPin(" 123456"), false);
  assert.equal(auth.isWellFormedPin(123456), false);
  assert.equal(auth.isWellFormedPin(null), false);
});

test("auth: generatePin produces valid 6-digit PINs and supports injected RNG", () => {
  const generated = auth.generatePin();
  assert.equal(auth.isWellFormedPin(generated), true);

  let receivedBounds = null;
  const deterministic = auth.generatePin((min, max) => {
    receivedBounds = [min, max];
    return 654321;
  });
  assert.deepEqual(receivedBounds, [100000, 1000000]);
  assert.equal(deterministic, "654321");
});

test("auth: extractProvidedPin prefers string header over query parameter", () => {
  assert.equal(auth.extractProvidedPin("111111", "222222"), "111111");
  assert.equal(auth.extractProvidedPin(undefined, "222222"), "222222");
  assert.equal(auth.extractProvidedPin(["111111"], "222222"), "222222");
  assert.equal(auth.extractProvidedPin(undefined, null), null);
});

test("auth: pinsMatch performs constant-time comparison and rejects invalid/empty inputs", () => {
  assert.equal(auth.pinsMatch("123456", "123456"), true);
  assert.equal(auth.pinsMatch("123457", "123456"), false);
  assert.equal(auth.pinsMatch("12345", "123456"), false);
  assert.equal(auth.pinsMatch("1234567", "123456"), false);
  assert.equal(auth.pinsMatch("", "123456"), false);
  assert.equal(auth.pinsMatch("123456", ""), false);
  assert.equal(auth.pinsMatch("", ""), false);
  assert.equal(auth.pinsMatch(null, "123456"), false);
  assert.equal(auth.pinsMatch(undefined, "123456"), false);
});

// --- network.ts ---

test("network: isPrivateLanIpv4 validates RFC1918 ranges and rejects public/malformed IPs", () => {
  // Valid RFC1918
  assert.equal(network.isPrivateLanIpv4("10.0.0.1"), true);
  assert.equal(network.isPrivateLanIpv4("10.255.255.254"), true);
  assert.equal(network.isPrivateLanIpv4("172.16.0.1"), true);
  assert.equal(network.isPrivateLanIpv4("172.31.255.254"), true);
  assert.equal(network.isPrivateLanIpv4("192.168.0.1"), true);
  assert.equal(network.isPrivateLanIpv4("192.168.1.42"), true);

  // Out-of-range RFC1918 boundaries & public/special IPv4
  assert.equal(network.isPrivateLanIpv4("172.15.255.255"), false);
  assert.equal(network.isPrivateLanIpv4("172.32.0.1"), false);
  assert.equal(network.isPrivateLanIpv4("127.0.0.1"), false);
  assert.equal(network.isPrivateLanIpv4("169.254.1.1"), false);
  assert.equal(network.isPrivateLanIpv4("8.8.8.8"), false);
  assert.equal(network.isPrivateLanIpv4("192.169.1.1"), false);

  // Malformed strings
  assert.equal(network.isPrivateLanIpv4("192.168.999.1"), false);
  assert.equal(network.isPrivateLanIpv4("10.1.2"), false);
  assert.equal(network.isPrivateLanIpv4("10.1.2.3.4"), false);
  assert.equal(network.isPrivateLanIpv4("192.168.1.abc"), false);
  assert.equal(network.isPrivateLanIpv4("::1"), false);
  assert.equal(network.isPrivateLanIpv4(""), false);
});

test("network: isVirtualAdapterName detects virtual/VPN interfaces case-insensitively", () => {
  assert.equal(network.isVirtualAdapterName("vEthernet (WSL)"), true);
  assert.equal(network.isVirtualAdapterName("DockerNAT"), true);
  assert.equal(network.isVirtualAdapterName("Tailscale0"), true);
  assert.equal(network.isVirtualAdapterName("NordLynx VPN"), true);
  assert.equal(network.isVirtualAdapterName("Wi-Fi"), false);
  assert.equal(network.isVirtualAdapterName("Ethernet"), false);
});

test("network: selectLanIps prioritizes physical 192.168, then other private, then virtual", () => {
  const ips = network.selectLanIps({
    Loopback: [{ address: "127.0.0.1", family: "IPv4", internal: true }],
    "vEthernet (WSL)": [{ address: "172.25.0.1", family: "IPv4", internal: false }],
    Ethernet: [
      { address: "10.0.0.5", family: "IPv4", internal: false },
      { address: "fe80::1", family: "IPv6", internal: false },
      { address: "8.8.8.8", family: "IPv4", internal: false }
    ],
    "Wi-Fi": [
      { address: "192.168.1.20", family: "IPv4", internal: false },
      { address: "192.168.1.20", family: "IPv4", internal: false }
    ],
    Docker: [{ address: "172.17.0.1", family: "IPv4", internal: false }]
  });

  assert.deepEqual(ips, ["192.168.1.20", "10.0.0.5", "172.25.0.1", "172.17.0.1"]);
});

test("network: normalizeRemoteAddress strips IPv4-mapped IPv6 prefix and handles empty", () => {
  assert.equal(network.normalizeRemoteAddress("::ffff:192.168.1.10"), "192.168.1.10");
  assert.equal(network.normalizeRemoteAddress("192.168.1.10"), "192.168.1.10");
  assert.equal(network.normalizeRemoteAddress("::1"), "::1");
  assert.equal(network.normalizeRemoteAddress(undefined), "unknown");
  assert.equal(network.normalizeRemoteAddress(null), "unknown");
  assert.equal(network.normalizeRemoteAddress(""), "unknown");
});

// --- filenames.ts & storage.ts ---

test("filenames: sanitizeFilename strips paths, forbidden chars, traversal dots, and truncates", () => {
  assert.equal(filenames.sanitizeFilename("photo.jpg"), "photo.jpg");
  assert.equal(filenames.sanitizeFilename("../../etc/passwd"), "passwd");
  assert.equal(filenames.sanitizeFilename("..\\..\\Windows\\win.ini"), "win.ini");
  assert.equal(filenames.sanitizeFilename('bad<>:"|?*\x01name.txt'), "bad________name.txt");
  assert.equal(filenames.sanitizeFilename("..", 12345), "dosya-12345");
  assert.equal(filenames.sanitizeFilename(".", 12345), "dosya-12345");
  assert.equal(filenames.sanitizeFilename("   ", 12345), "dosya-12345");
  assert.equal(filenames.sanitizeFilename("", 12345), "dosya");

  const longName = "a".repeat(250) + ".mp4";
  const sanitizedLong = filenames.sanitizeFilename(longName);
  assert.equal(sanitizedLong.length, constants.MAX_FILENAME_LENGTH);
});

test("filenames: buildUniqueName appends numbered suffixes on collisions", () => {
  const existing = new Set(["rapor.pdf", "rapor (1).pdf", "not", "archive.tar.gz"]);
  const exists = (name) => existing.has(name);

  assert.equal(filenames.buildUniqueName("yeni.pdf", exists), "yeni.pdf");
  assert.equal(filenames.buildUniqueName("rapor.pdf", exists), "rapor (2).pdf");
  assert.equal(filenames.buildUniqueName("not", exists), "not (1)");
  assert.equal(filenames.buildUniqueName("archive.tar.gz", exists), "archive.tar (1).gz");
});

test("storage: resolveUniqueFilePath confines traversal names inside target dir and resolves collisions", (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "malik-localdrop-test-"));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const first = storage.resolveUniqueFilePath(tmpDir, "../../escape.txt");
  assert.equal(first.finalName, "escape.txt");
  assert.equal(first.fullPath, path.join(tmpDir, "escape.txt"));
  assert.ok(first.fullPath.startsWith(path.resolve(tmpDir) + path.sep));

  fs.writeFileSync(first.fullPath, "hello");
  const second = storage.resolveUniqueFilePath(tmpDir, "escape.txt");
  assert.equal(second.finalName, "escape (1).txt");
  assert.equal(second.fullPath, path.join(tmpDir, "escape (1).txt"));

  const dotdot = storage.resolveUniqueFilePath(tmpDir, "..");
  assert.ok(dotdot.finalName.startsWith("dosya-"));
  assert.ok(dotdot.fullPath.startsWith(path.resolve(tmpDir) + path.sep));
});

// --- mime.ts ---

test("mime: guessMime maps known extensions case-insensitively and falls back to octet-stream", () => {
  assert.equal(mime.guessMime("photo.JPG"), "image/jpeg");
  assert.equal(mime.guessMime("clip.mp4"), "video/mp4");
  assert.equal(mime.guessMime("doc.pdf"), "application/pdf");
  assert.equal(mime.guessMime("app.apk"), "application/vnd.android.package-archive");
  assert.equal(mime.guessMime("notes.txt"), "text/plain; charset=utf-8");
  assert.equal(mime.guessMime("unknown.xyz"), mime.FALLBACK_MIME);
  assert.equal(mime.guessMime("noextension"), mime.FALLBACK_MIME);
});

// --- httpUtils.ts ---

test("httpUtils: resolveByteRange handles missing, valid, clamped, and unsatisfiable ranges", () => {
  assert.deepEqual(httpUtils.resolveByteRange(undefined, 1000), { kind: "none" });
  assert.deepEqual(httpUtils.resolveByteRange("bytes=0-99", 1000), { kind: "partial", start: 0, end: 99 });
  assert.deepEqual(httpUtils.resolveByteRange("bytes=500-", 1000), { kind: "partial", start: 500, end: 999 });
  assert.deepEqual(httpUtils.resolveByteRange("bytes=900-5000", 1000), { kind: "partial", start: 900, end: 999 });
  assert.deepEqual(httpUtils.resolveByteRange("bytes=1000-", 1000), { kind: "unsatisfiable" });
  assert.deepEqual(httpUtils.resolveByteRange("bytes=500-100", 1000), { kind: "unsatisfiable" });
  assert.deepEqual(httpUtils.resolveByteRange("bytes=0-0", 0), { kind: "unsatisfiable" });
  // Suffix range (last N bytes) and unrecognized headers follow RFC 7233
  assert.deepEqual(httpUtils.resolveByteRange("bytes=-250", 1000), { kind: "partial", start: 750, end: 999 });
  assert.deepEqual(httpUtils.resolveByteRange("bytes=-5000", 1000), { kind: "partial", start: 0, end: 999 });
  assert.deepEqual(httpUtils.resolveByteRange("items=0-5", 100), { kind: "none" });
});

test("httpUtils: parseFileId decodes valid IDs and safely returns null on bad prefix or encoding", () => {
  assert.equal(httpUtils.parseFileId("/api/file/pc-123-abc"), "pc-123-abc");
  assert.equal(httpUtils.parseFileId("/api/file/id%20with%20space"), "id with space");
  assert.equal(httpUtils.parseFileId("/api/other/123"), null);
  assert.equal(httpUtils.parseFileId("/api/file/%E0%A4%A"), null);
});

test("httpUtils: buildContentDisposition encodes RFC 5987 UTF-8 filenames", () => {
  assert.equal(
    httpUtils.buildContentDisposition("rapor özeti 2026.pdf"),
    "attachment; filename*=UTF-8''rapor%20%C3%B6zeti%202026.pdf"
  );
});

test("httpUtils: parseTextPayload validates and trims JSON text payloads", () => {
  assert.deepEqual(httpUtils.parseTextPayload(Buffer.from('{"text":"  merhaba dünya  "}')), {
    ok: true,
    text: "merhaba dünya"
  });
  assert.deepEqual(httpUtils.parseTextPayload(Buffer.from('{"text":"   "}')), { ok: false, reason: "empty" });
  assert.deepEqual(httpUtils.parseTextPayload(Buffer.from("{}")), { ok: false, reason: "empty" });
  assert.deepEqual(httpUtils.parseTextPayload(Buffer.from("not-json")), { ok: false, reason: "invalid" });
  assert.deepEqual(httpUtils.parseTextPayload(Buffer.from("null")), { ok: false, reason: "invalid" });
  assert.deepEqual(httpUtils.parseTextPayload(Buffer.from('{"text":123}')), { ok: false, reason: "invalid" });
});

// --- items.ts ---

test("items: buildTextItem, buildFileItem, prependItem, and toPublicItems work purely", () => {
  const longText = "x".repeat(80);
  const txtItem = items.buildTextItem({
    idPrefix: "txt",
    direction: "device_to_pc",
    text: longText,
    fromDevice: "Telefon"
  });
  assert.ok(txtItem.id.startsWith("txt-"));
  assert.equal(txtItem.kind, "text");
  assert.equal(txtItem.name.length, constants.ITEM_NAME_PREVIEW_LENGTH);
  assert.equal(txtItem.text, longText);

  const fileItem = items.buildFileItem({
    idPrefix: "pc",
    direction: "pc_to_device",
    name: "video.mp4",
    sizeBytes: 2048,
    mimeType: "video/mp4",
    filePath: "C:\\Users\\secret\\video.mp4",
    fromDevice: "PC"
  });

  const initial = [txtItem];
  const updated = items.prependItem(initial, fileItem, 2);
  assert.equal(initial.length, 1); // original array is not mutated
  assert.deepEqual(
    updated.map((i) => i.id),
    [fileItem.id, txtItem.id]
  );

  // Enforces max cap
  const capped = items.prependItem(updated, txtItem, 2);
  assert.equal(capped.length, 2);

  // Strips local filePath before exposing over LAN
  const pub = items.toPublicItems(updated);
  assert.equal("filePath" in pub[0], false);
  assert.equal(pub[0].name, "video.mp4");
  assert.equal(pub[1].text, longText);
});

// --- clients.ts ---

test("clients: ClientTracker tracks active clients and prunes expired entries by TTL", () => {
  const tracker = new ClientTracker(1000);
  tracker.touch("192.168.1.10", 100);
  tracker.touch("192.168.1.11", 500);
  assert.equal(tracker.size, 2);

  // At t=1100: 1100 - 100 = 1000 (not strictly > ttlMs)
  assert.equal(tracker.prune(1100), false);
  assert.equal(tracker.size, 2);

  // At t=1101: .10 expires, .11 remains
  assert.equal(tracker.prune(1101), true);
  assert.equal(tracker.size, 1);

  // Refresh .11 at t=1400 extends its TTL to 2400
  tracker.touch("192.168.1.11", 1400);
  assert.equal(tracker.prune(2000), false);
  assert.equal(tracker.size, 1);

  tracker.clear();
  assert.equal(tracker.size, 0);
});

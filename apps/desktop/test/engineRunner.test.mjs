import assert from "node:assert/strict";
import test from "node:test";
import {
  callPythonEngine,
  parseWavPcm16,
  resolveSpeechProvider
} from "../dist/engineRunner.js";

function buildWavBuffer({ sampleRate = 16000, bitsPerSample = 16, pcmLength = 32 } = {}) {
  const buf = Buffer.alloc(44 + pcmLength);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + pcmLength, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * (bitsPerSample / 8), 28);
  buf.writeUInt16LE(bitsPerSample / 8, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(pcmLength, 40);
  buf.fill(0x11, 44);
  return buf;
}

test("parseWavPcm16 extracts sampleRate and PCM slice from valid 16-bit WAV", () => {
  const wav = buildWavBuffer({ sampleRate: 16000, bitsPerSample: 16, pcmLength: 64 });
  const parsed = parseWavPcm16(wav);
  assert.ok(!("error" in parsed));
  assert.equal(parsed.sampleRate, 16000);
  assert.equal(parsed.pcm.length, 64);
});

test("parseWavPcm16 rejects invalid header, non-16-bit depth, and empty PCM data", () => {
  assert.ok("error" in parseWavPcm16(Buffer.from("not-a-wav")));
  assert.ok("error" in parseWavPcm16(buildWavBuffer({ bitsPerSample: 8 })));
  assert.ok("error" in parseWavPcm16(buildWavBuffer({ pcmLength: 0 })));
});

test("resolveSpeechProvider prefers official Cloud Speech v1 when GOOGLE_CLOUD_SPEECH_API_KEY is set", () => {
  const cloud = resolveSpeechProvider({ GOOGLE_CLOUD_SPEECH_API_KEY: "test-cloud-key" });
  assert.equal(cloud.mode, "cloud-v1");
  assert.equal(cloud.apiKey, "test-cloud-key");
  assert.match(cloud.endpoint, /speech\.googleapis\.com\/v1\/speech:recognize/);

  const legacy = resolveSpeechProvider({});
  assert.equal(legacy.mode, "legacy-v2");
  assert.ok(legacy.apiKey.length > 10);
});

test("callPythonEngine handles system.ping, rejects unknown actions, and validates empty speech payload", async () => {
  const ping = await callPythonEngine({ engine: "system", action: "ping", payload: { n: 42 } });
  assert.equal(ping.ok, true);
  assert.equal(ping.data.pong, true);
  assert.deepEqual(ping.data.echo, { n: 42 });

  const unknown = await callPythonEngine({ engine: "nope", action: "run" });
  assert.equal(unknown.ok, false);

  const emptySpeech = await callPythonEngine({ engine: "speech", action: "recognize", payload: {} });
  assert.equal(emptySpeech.ok, false);
});

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ecosystemRoot = path.resolve(__dirname, "..");
const curriculumPath = path.join(ecosystemRoot, "public", "offline-hubs", "farsca", "curriculum.json");
const outDir = path.join(ecosystemRoot, "public", "offline-hubs", "farsca", "audio");
const localCacheDir = path.join(os.homedir(), "Documents", "MalikEcosystem", "hubs", "farsca", "audio-cache");

const VOICE = "fa-IR-FaridNeural";

function sanitizeForTts(text) {
  const firstPart = String(text || "").split("/")[0] ?? "";
  let clean = firstPart.replace(/ـ/g, "").trim();
  if (clean === "ه") clean = "است";
  return clean;
}

function hashText(voice, clean) {
  return crypto.createHash("sha1").update(`edge-v2:${voice}:${clean}`).digest("hex");
}

function collectStrings(curr) {
  const set = new Set();
  const add = (val) => {
    const clean = sanitizeForTts(val);
    if (clean) set.add(clean);
  };

  add("سلام! این کتاب فارسی است.");

  for (const l of curr.letters || []) {
    add(l.char);
    add(l.altChar);
    for (const ex of l.examples || []) add(ex);
  }
  for (const w of curr.words || []) {
    add(w.fa);
    add(w.spokenFa);
  }
  for (const s of curr.sentences || []) {
    add(s.fa);
    add(s.spokenFa);
    for (const t of s.tokens || []) add(typeof t === "string" ? t : t?.fa);
  }
  for (const d of curr.dialogues || []) {
    for (const line of d.lines || []) {
      add(line.fa);
      add(line.spokenFa);
    }
  }
  for (const v of curr.verbs || []) {
    add(v.infinitiveFa);
    for (const tense of Object.values(v.tenses || {})) {
      for (const f of tense?.forms || []) {
        add(f.fa);
        add(f.spokenFa);
        add(f.exampleFa);
      }
    }
  }

  return [...set];
}

async function synthesizeWithEdgeTts(MsEdgeTTS, OUTPUT_FORMAT, text, voice) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  } finally {
    try {
      tts.close();
    } catch {
      // ignore
    }
  }
}

async function main() {
  if (!fs.existsSync(curriculumPath)) {
    console.error("[farsca-audio] curriculum.json not found:", curriculumPath);
    process.exit(1);
  }

  const curr = JSON.parse(fs.readFileSync(curriculumPath, "utf8").replace(/^\uFEFF/, ""));
  const texts = collectStrings(curr);
  fs.mkdirSync(outDir, { recursive: true });

  const { MsEdgeTTS, OUTPUT_FORMAT } = require("msedge-tts");
  const index = {};
  let reused = 0;
  let generated = 0;
  let failed = 0;

  for (const text of texts) {
    const hash = hashText(VOICE, text);
    const fileName = `${hash}.mp3`;
    const dstPath = path.join(outDir, fileName);

    if (fs.existsSync(dstPath) && fs.statSync(dstPath).size > 200) {
      index[text] = fileName;
      reused += 1;
      continue;
    }

    const cachedPath = path.join(localCacheDir, fileName);
    if (fs.existsSync(cachedPath) && fs.statSync(cachedPath).size > 200) {
      fs.copyFileSync(cachedPath, dstPath);
      index[text] = fileName;
      reused += 1;
      continue;
    }

    try {
      const buf = await synthesizeWithEdgeTts(MsEdgeTTS, OUTPUT_FORMAT, text, VOICE);
      if (buf.length > 200) {
        fs.writeFileSync(dstPath, buf);
        index[text] = fileName;
        generated += 1;
      } else {
        failed += 1;
      }
    } catch {
      failed += 1;
    }
  }

  fs.writeFileSync(path.join(outDir, "index.json"), JSON.stringify(index), "utf8");
  console.log(
    `[farsca-audio] Done: ${Object.keys(index).length}/${texts.length} clips (reused=${reused}, generated=${generated}, failed=${failed}).`
  );
}

void main();

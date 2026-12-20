import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ogDir =
  process.argv[2] ||
  path.join(process.env.USERPROFILE || "", "Desktop", "openGym-main");
const exDir = path.join(ogDir, "catalogue", "exercises");
const trPath = path.join(ogDir, "catalogue", "i18n", "tr.json");

if (!fs.existsSync(exDir)) {
  console.error("openGym exercises directory not found:", exDir);
  process.exit(1);
}

const tr = fs.existsSync(trPath) ? JSON.parse(fs.readFileSync(trPath, "utf8")) : {};
const files = fs
  .readdirSync(exDir)
  .filter((f) => f.endsWith(".json"))
  .sort();

const bodyParts = new Set();
const equipments = new Set();
const targets = new Set();
const categories = new Set();
const items = [];

for (const f of files) {
  const raw = JSON.parse(fs.readFileSync(path.join(exDir, f), "utf8"));
  const t = tr[raw.id] || {};
  const nameTr = String(t.name || raw.name || "").trim();
  const nameEn = String(raw.name || "").trim();
  const instructions =
    Array.isArray(t.instructions) && t.instructions.length > 0
      ? t.instructions
      : Array.isArray(raw.instructions)
        ? raw.instructions
        : [];
  if (raw.bodyPart) bodyParts.add(raw.bodyPart);
  if (raw.equipment) equipments.add(raw.equipment);
  if (raw.target) targets.add(raw.target);
  if (raw.category) categories.add(raw.category);

  items.push({
    id: String(raw.id),
    n: nameTr,
    ...(nameEn && nameEn.toLowerCase() !== nameTr.toLowerCase() ? { en: nameEn } : {}),
    bp: raw.bodyPart || "other",
    eq: raw.equipment || "body weight",
    tg: raw.target || "other",
    ...(Array.isArray(raw.secondaryMuscles) && raw.secondaryMuscles.length
      ? { sm: raw.secondaryMuscles }
      : {}),
    cat: raw.category || "strength",
    ...(instructions.length ? { ins: instructions } : {})
  });
}

const outDir = path.resolve("apps/ecosystem/public/offline-hubs/gym");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "catalogue.json");
const jsonStr = JSON.stringify(items);
fs.writeFileSync(outPath, jsonStr, "utf8");
const gzSize = zlib.gzipSync(jsonStr).length;

console.log("Exercises:", items.length);
console.log("Raw JSON MB:", (jsonStr.length / 1048576).toFixed(2));
console.log("Gzip KB:", Math.round(gzSize / 1024));
console.log("BodyParts:", [...bodyParts].sort().join(", "));
console.log("Equipments:", [...equipments].sort().join(", "));
console.log("Targets:", [...targets].sort().join(", "));
console.log("Categories:", [...categories].sort().join(", "));

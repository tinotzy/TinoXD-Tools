#!/usr/bin/env node
// Validasi seluruh data/characters/*.json terhadap schema, lalu generate
// app/lib/characters.index.js berisi import statis (agar ter-bundle ke serverless).
// Dipanggil otomatis oleh `npm run build` lewat prebuild. Gagal = build gagal.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validateCharacter } from "../app/lib/characterSchema.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "data", "characters");

const files = readdirSync(dir).filter((f) => f.endsWith(".json") && !f.startsWith("_"));
let failed = false;
const slugs = [];

for (const file of files) {
  const slug = file.replace(/\.json$/, "");
  let data;
  try {
    data = JSON.parse(readFileSync(join(dir, file), "utf8"));
  } catch (e) {
    console.error(`✗ ${file}: JSON tidak valid — ${e.message}`);
    failed = true;
    continue;
  }
  const errors = validateCharacter(data, slug);
  if (errors.length) {
    failed = true;
    console.error(`✗ ${file}:`);
    errors.forEach((e) => console.error(`   - ${e}`));
  } else {
    slugs.push(slug);
    console.log(`✓ ${file} — ${data.name} (${data.feats.length} feats, ${data.abilities.length} abilities)`);
  }
}

if (failed) {
  console.error("\nValidasi data karakter GAGAL. Build dihentikan.");
  process.exit(1);
}

const indexSource = `// GENERATED oleh scripts/validate-characters.mjs — jangan edit manual.
${slugs.map((s, i) => `import c${i} from "../../data/characters/${s}.json";`).join("\n")}
const characters = [${slugs.map((_, i) => `c${i}`).join(", ")}];
export default characters;
`;
writeFileSync(join(root, "app", "lib", "characters.index.js"), indexSource);
console.log(`\n${slugs.length} karakter valid. Index ditulis ke app/lib/characters.index.js`);

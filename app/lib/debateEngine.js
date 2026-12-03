// Mesin analisis debat berbasis aturan — BUKAN AI.
// Semua deteksi bersifat deterministik dan transparan: pengguna bisa melihat
// persis aturan mana yang memicu setiap temuan.
import { CATEGORY_LABELS, HAX_LABELS } from "./versus-constants.js";

// Aturan deteksi fallacy pada teks klaim lawan.
export const FALLACY_RULES = [
  {
    id: "no-limits",
    name: "No Limits Fallacy",
    pattern: /(tak terbatas|tanpa batas|no limits?|tak terkalahkan|tidak bisa (kalah|dikalahkan|mati)|selalu menang|mutlak|pasti menang|apapun|siapapun)/i,
    explanation: "Klaim kemampuan tanpa batas hanya dari apa yang terlihat. Kemampuan hanya terbukti sejauh yang ditunjukkan sumber — tidak boleh diekstrapolasi ke 'tak terbatas'.",
    counter: "Minta bukti batas atas kemampuan tersebut dari sumber asli. Jika tidak ada, klaim hanya valid sebatas feat yang terdokumentasi.",
  },
  {
    id: "popularity",
    name: "Appeal to Popularity",
    pattern: /(lebih populer|semua orang (tahu|setuju)|fanboy|favorit|lebih terkenal|ikonik|legend)/i,
    explanation: "Popularitas karakter tidak ada hubungannya dengan hasil pertarungan berbasis feats.",
    counter: "Kembalikan debat ke bukti: feats, hax, dan abilities yang terdokumentasi — bukan popularitas.",
  },
  {
    id: "hyperbole",
    name: "Hyperbola / Besaran Tak Terukur",
    pattern: /(tak terhitung|tak terukur|infinite|milyaran kali|triliun kali|jutaan kali lebih)/i,
    explanation: "Angka retoris tanpa perhitungan atau pernyataan eksplisit di sumber tidak bisa dipakai sebagai dasar scaling.",
    counter: "Minta perhitungan atau pernyataan eksplisit di sumber asli untuk besaran tersebut.",
  },
  {
    id: "headcanon",
    name: "Asumsi Tanpa Bukti",
    pattern: /(kemungkinan besar|seharusnya bisa|pasti bisa|mungkin saja|logikanya|tebakan|asumsinya)/i,
    explanation: "Asumsi tentang apa yang 'seharusnya bisa' dilakukan karakter bukanlah bukti.",
    counter: "Minta kejadian eksplisit di sumber asli yang menunjukkan kemampuan itu benar-benar digunakan.",
  },
];

// Pemetaan kata kunci klaim → kategori/hax arsip, untuk menarik bukti relevan.
const CLAIM_HINTS = [
  { pattern: /(pikiran|mind|hipnosis|ilusi|mental)/i, category: "resistance", hax: "mind-manipulation" },
  { pattern: /(waktu|time|henti waktu)/i, category: "resistance", hax: "time-manipulation" },
  { pattern: /(ruang|space|dimensi|portal)/i, category: "resistance", hax: "space-manipulation" },
  { pattern: /(jiwa|soul|roh)/i, category: "resistance", hax: "soul-manipulation" },
  { pattern: /(hapus|lenyap|erasure|eksis)/i, category: "resistance", hax: "existence-erasure" },
  { pattern: /(takdir|fate)/i, category: "resistance", hax: "fate-manipulation" },
  { pattern: /(segel|seal)/i, category: "resistance", hax: "sealing" },
  { pattern: /(cepat|speed|kilat|cahaya|light speed)/i, category: "speed" },
  { pattern: /(hancur|ledak|destroy|planet|bintang|galaksi|universal)/i, category: "destructive-capacity" },
  { pattern: /(pukul|tendang|fisik|angkat|lempar)/i, category: "strength" },
  { pattern: /(tahan|selamat dari|survive)/i, category: "durability" },
  { pattern: /(pintar|strategi|taktik|jenius)/i, category: "intelligence" },
  { pattern: /(regenerasi|sembuh|pulih)/i, category: "regeneration" },
];

// Analisis satu klaim lawan. Mengembalikan daftar temuan + bukti balasan relevan.
export function analyzeClaim(claimText, { myCharacter, opponentCharacter }) {
  const findings = [];

  const text = (claimText || "").trim();
  if (!text) return { findings: [], counterEvidence: [] };

  if (!/(chapter|episode|vol\.|volume|ch\.|ep\.|https?:\/\/)/i.test(text)) {
    findings.push({
      ruleId: "no-evidence",
      name: "Klaim Tanpa Rujukan",
      explanation: "Klaim tidak menyebutkan chapter, episode, atau link sumber sama sekali.",
      counter: "Minta lawan menyebutkan sumber persisnya (judul + chapter/episode). Tanpa itu, klaim berstatus Unverified.",
    });
  }

  for (const rule of FALLACY_RULES) {
    if (rule.pattern.test(text)) {
      findings.push({ ruleId: rule.id, name: rule.name, explanation: rule.explanation, counter: rule.counter });
    }
  }

  // Tarik bukti relevan dari arsip karakter sendiri (untuk bantahan) — hanya yang ada buktinya.
  const counterEvidence = [];
  if (myCharacter) {
    const hints = CLAIM_HINTS.filter((h) => h.pattern.test(text));
    const feats = myCharacter.feats || [];
    for (const hint of hints) {
      const matches = feats.filter(
        (f) => (f.category === hint.category || f.hax === hint.hax) && f.status !== "debunked"
      );
      for (const m of matches) {
        counterEvidence.push({
          character: myCharacter.name,
          featName: m.name,
          status: m.status,
          source: m.evidence?.sourceTitle + (m.evidence?.reference ? ` — ${m.evidence.reference}` : ""),
          url: m.evidence?.url || null,
          context: m.evidence?.context || "",
        });
      }
    }
  }

  return { findings, counterEvidence };
}

// Bandingkan dua karakter per kategori berdasarkan bukti terdokumentasi.
// TIDAK pernah menentukan pemenang dari popularitas — hanya menghitung bukti.
export function compareCharacters(a, b) {
  const cats = Object.keys(CATEGORY_LABELS);
  const rows = cats.map((cat) => {
    const countFor = (c) => (c?.feats || []).filter((f) => f.category === cat && (f.status === "verified-canon" || f.status === "supported")).length;
    const ca = countFor(a);
    const cb = countFor(b);
    return {
      category: cat,
      label: CATEGORY_LABELS[cat],
      a: ca,
      b: cb,
      note: ca === 0 && cb === 0 ? "Belum ada bukti di kedua sisi" : ca > cb ? `${a?.name || "A"} lebih terdokumentasi` : cb > ca ? `${b?.name || "B"} lebih terdokumentasi` : "Seimbang secara dokumentasi",
    };
  });
  const totalA = rows.reduce((n, r) => n + r.a, 0);
  const totalB = rows.reduce((n, r) => n + r.b, 0);
  let verdict;
  if (totalA === 0 && totalB === 0) {
    verdict = "Bukti belum cukup — belum ada feats terverifikasi/supported di kedua sisi. Hasil belum dapat dipastikan.";
  } else if (totalA === totalB) {
    verdict = "Dokumentasi bukti seimbang. Hasil belum dapat dipastikan — lanjutkan ke analisis kualitas bukti per kategori.";
  } else {
    const leader = totalA > totalB ? a : b;
    verdict = `${leader.name} memiliki dokumentasi bukti lebih banyak (${Math.max(totalA, totalB)} vs ${Math.min(totalA, totalB)} entri verified/supported). Ini BUKAN vonis menang — tetap periksa kualitas dan relevansi tiap bukti.`;
  }
  return { rows, verdict, totalA, totalB };
}

// Format debat menjadi teks siap salin.
export function formatDebateExport({ a, b, myArguments, counterResults, verdict }) {
  const line = "─".repeat(40);
  const parts = [
    `DEATH BATTLE — ${a?.name || "?"} (${a?.version || "?"}) vs ${b?.name || "?"} (${b?.version || "?"})`,
    line,
    "ARGUMEN SAYA:",
    ...(myArguments.length
      ? myArguments.map((arg, i) => `${i + 1}. [${arg.categoryLabel}] ${arg.claim}${arg.evidenceText ? `\n   Bukti: ${arg.evidenceText}` : ""}${arg.winCondition ? `\n   Win condition: ${arg.winCondition}` : ""}`)
      : ["(belum ada argumen)"]),
    "",
    "BANTAHAN UNTUK ARGUMEN LAWAN:",
    ...(counterResults.length
      ? counterResults.flatMap((r, i) => [
          `${i + 1}. Klaim lawan: "${r.claim}"`,
          ...r.findings.map((f) => `   ✗ ${f.name}: ${f.counter}`),
          ...(r.findings.length === 0 ? ["   (tidak ditemukan fallacy — klaim mungkin valid, periksa buktinya)"] : []),
          ...r.counterEvidence.map((e) => `   → Bukti balasan: ${e.featName} [${e.status}] — ${e.source}${e.url ? ` (${e.url})` : ""}`),
        ])
      : ["(belum ada klaim lawan yang dianalisis)"]),
    "",
    "EVALUASI:",
    verdict || "(belum dievaluasi)",
    line,
    "Disusun dengan TinoXD Tools — Death Battle Debate (semua bukti merujuk ke sumber asli).",
  ];
  return parts.join("\n");
}

// Konstanta bersama untuk platform Death Battle (/versus).
// Dipakai oleh validator (Node), API route, dan UI — satu sumber kebenaran.

export const MEDIA_TYPES = ["manga", "anime", "manhwa", "novel", "comic", "game", "movie", "other"];

export const FEAT_CATEGORIES = [
  "strength",
  "speed",
  "durability",
  "attack-potency",
  "destructive-capacity",
  "intelligence",
  "stamina",
  "endurance",
  "resistance",
  "regeneration",
  "combat-skill",
  "special",
];

export const HAX_TYPES = [
  "mind-manipulation",
  "reality-warping",
  "time-manipulation",
  "space-manipulation",
  "soul-manipulation",
  "existence-erasure",
  "causality-manipulation",
  "fate-manipulation",
  "conceptual-manipulation",
  "dimensional-manipulation",
  "power-nullification",
  "sealing",
  "immortality-negation",
  "other",
];

export const EVIDENCE_STATUS = ["verified-canon", "supported", "interpretation", "unverified", "debunked"];

export const CANON_TYPES = ["canon", "non-canon", "fan-made", "theory"];

export const STATUS_META = {
  "verified-canon": { label: "Verified Canon", color: "#4ade80", desc: "Bukti ditemukan dalam sumber kanonis." },
  supported: { label: "Supported", color: "#7ab8ff", desc: "Ada bukti pendukung, masih perlu pemeriksaan." },
  interpretation: { label: "Interpretation", color: "#f5c544", desc: "Hasil interpretasi/analisis, bukan fakta eksplisit." },
  unverified: { label: "Unverified", color: "#9692a8", desc: "Belum ditemukan bukti yang cukup." },
  debunked: { label: "Debunked", color: "#ff7a8a", desc: "Klaim terbukti keliru atau tidak sesuai sumber." },
};

export const CATEGORY_LABELS = {
  strength: "Strength",
  speed: "Speed",
  durability: "Durability",
  "attack-potency": "Attack Potency",
  "destructive-capacity": "Destructive Capacity",
  intelligence: "Intelligence",
  stamina: "Stamina",
  endurance: "Endurance",
  resistance: "Resistance",
  regeneration: "Regeneration",
  "combat-skill": "Combat Skill",
  special: "Special Feats",
};

export const HAX_LABELS = {
  "mind-manipulation": "Mind Manipulation",
  "reality-warping": "Reality Warping",
  "time-manipulation": "Time Manipulation",
  "space-manipulation": "Space Manipulation",
  "soul-manipulation": "Soul Manipulation",
  "existence-erasure": "Existence Erasure",
  "causality-manipulation": "Causality Manipulation",
  "fate-manipulation": "Fate Manipulation",
  "conceptual-manipulation": "Conceptual Manipulation",
  "dimensional-manipulation": "Dimensional Manipulation",
  "power-nullification": "Power Nullification",
  sealing: "Sealing",
  "immortality-negation": "Immortality Negation",
  other: "Hax Lainnya",
};

// Validator schema karakter — murni ESM tanpa dependensi Next.js,
// sehingga bisa dipakai di Node (scripts/validate-characters.mjs) dan browser (form kontribusi).
import { MEDIA_TYPES, FEAT_CATEGORIES, HAX_TYPES, EVIDENCE_STATUS, CANON_TYPES } from "./versus-constants.js";

const isNonEmptyString = (v) => typeof v === "string" && v.trim().length > 0;
const isUrl = (v) => /^https?:\/\/.+\..+/.test(v);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function validateEvidence(evidence, status, path, errors) {
  if (!evidence || typeof evidence !== "object") {
    errors.push(`${path}: evidence wajib ada`);
    return;
  }
  if (!isNonEmptyString(evidence.sourceTitle)) errors.push(`${path}: evidence.sourceTitle wajib diisi`);
  if (!CANON_TYPES.includes(evidence.canon)) {
    errors.push(`${path}: evidence.canon harus salah satu dari ${CANON_TYPES.join(", ")}`);
  }
  if (evidence.url !== undefined && evidence.url !== null && evidence.url !== "" && !isUrl(evidence.url)) {
    errors.push(`${path}: evidence.url harus URL http(s) valid`);
  }
  // Aturan kejujuran: klaim "verified-canon" WAJIB punya link sumber asli + referensi episode/chapter.
  if (status === "verified-canon") {
    if (!isUrl(evidence.url || "")) errors.push(`${path}: status verified-canon wajib menyertakan evidence.url sumber asli`);
    if (!isNonEmptyString(evidence.reference)) errors.push(`${path}: status verified-canon wajib menyertakan evidence.reference (episode/chapter/volume)`);
  }
}

// Mengembalikan array string error. Array kosong = valid.
export function validateCharacter(data, expectedSlug) {
  const errors = [];
  if (!data || typeof data !== "object") return ["data harus berupa object JSON"];

  if (!isNonEmptyString(data.name)) errors.push("name wajib diisi");
  if (!isNonEmptyString(data.slug) || !SLUG_RE.test(data.slug)) errors.push("slug wajib format huruf-kecil-dan-strip");
  if (expectedSlug && data.slug !== expectedSlug) errors.push(`slug "${data.slug}" tidak cocok dengan nama file "${expectedSlug}"`);
  if (!isNonEmptyString(data.universe)) errors.push("universe wajib diisi");
  if (!MEDIA_TYPES.includes(data.media)) errors.push(`media harus salah satu dari ${MEDIA_TYPES.join(", ")}`);
  if (!isNonEmptyString(data.version)) errors.push("version wajib diisi (anti campur versi karakter)");
  if (!Array.isArray(data.sources) || !data.sources.every(isNonEmptyString)) errors.push("sources harus array string non-kosong");

  if (!Array.isArray(data.feats)) {
    errors.push("feats harus berupa array (boleh kosong)");
  } else {
    data.feats.forEach((f, i) => {
      const path = `feats[${i}]`;
      if (!FEAT_CATEGORIES.includes(f?.category)) errors.push(`${path}: category tidak valid`);
      if (f?.hax !== null && f?.hax !== undefined && !HAX_TYPES.includes(f.hax)) errors.push(`${path}: hax tidak valid`);
      if (!isNonEmptyString(f?.name)) errors.push(`${path}: name wajib diisi`);
      if (!isNonEmptyString(f?.description)) errors.push(`${path}: description wajib diisi`);
      if (!EVIDENCE_STATUS.includes(f?.status)) errors.push(`${path}: status tidak valid`);
      validateEvidence(f?.evidence, f?.status, path, errors);
    });
  }

  if (!Array.isArray(data.abilities)) {
    errors.push("abilities harus berupa array (boleh kosong)");
  } else {
    data.abilities.forEach((a, i) => {
      const path = `abilities[${i}]`;
      if (!isNonEmptyString(a?.name)) errors.push(`${path}: name wajib diisi`);
      if (!isNonEmptyString(a?.function)) errors.push(`${path}: function (penjelasan fungsi) wajib diisi`);
      if (!EVIDENCE_STATUS.includes(a?.status)) errors.push(`${path}: status tidak valid`);
      validateEvidence(a?.evidence, a?.status, path, errors);
    });
  }

  return errors;
}

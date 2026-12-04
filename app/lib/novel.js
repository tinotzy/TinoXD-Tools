import * as cheerio from "cheerio";

// Parser murni untuk HTML NovelToon (https://noveltoon.mobi) — katalog novel.
// Semua fungsi BEBAS fetch/IO sehingga bisa diuji unit langsung
// (lihat scripts/test-novel.mjs). Lapisan jaringan ada di app/api/novel/route.js.
//
// Pola URL situs:
//   katalog  /<lang>/genre/novel?page=N          (page 0-indexed)
//   genre    /<lang>/genre/2/<tagId>/<status>    (status: 0 populer,1 terbaru,2 tamat,3 baru)
//   detail   /<lang>/<slug>?content_id=<cid>     atau /<lang>/detail/<cid>
//   bab      /<lang>/watch/<cid>/<eid>
//   cari     /<lang>/search?keyword=<q>
// Konten iklan/app-promo (itoon.org, "Download NovelToon") tidak pernah disalin.

export const NOVEL_BASE = "https://noveltoon.mobi";
export const LANGS = ["id", "en"];

export const clean = (v) => String(v || "").replace(/\s+/g, " ").trim();
export const absolute = (v) => {
  try {
    return v ? new URL(v, NOVEL_BASE).toString() : "";
  } catch {
    return "";
  }
};

const ADS_RE = /itoon\.org|Download NovelToon|signed with NovelToon|piracy|novel PDF|app-store|google-play/i;

// ── Identitas URL ──────────────────────────────────────────────────────────
export function parseNovelUrl(url) {
  try {
    const u = new URL(url, NOVEL_BASE);
    if (!/(^|\.)noveltoon\.mobi$/i.test(u.hostname)) return null;
    const seg = u.pathname.replace(/^\/+|\/+$/g, "").split("/");
    const lang = LANGS.includes(seg[0]) ? seg[0] : null;
    if (!lang) return null;
    const cidFromQuery = u.searchParams.get("content_id");
    if (seg[1] === "detail" && /^\d+$/.test(seg[2] || ""))
      return { lang, contentId: seg[2], slug: null, kind: "detail" };
    if (seg[1] === "watch" && /^\d+$/.test(seg[2] || "") && /^\d+$/.test(seg[3] || ""))
      return { lang, contentId: seg[2], episodeId: seg[3], kind: "watch" };
    if (seg[1] && cidFromQuery && /^\d+$/.test(cidFromQuery))
      return { lang, contentId: cidFromQuery, slug: seg[1], kind: "series" };
    return null;
  } catch {
    return null;
  }
}

// ── Kartu novel (dipakai home/katalog/search) ──────────────────────────────
export function parseCards(pageHtml) {
  const $ = cheerio.load(pageHtml);
  const seen = new Set();
  const out = [];
  $("a[href]").each((_, el) => {
    const a = $(el);
    const info = parseNovelUrl(absolute(a.attr("href")));
    if (!info || (info.kind !== "series" && info.kind !== "detail")) return;
    if (seen.has(info.contentId)) return;

    // Cari gambar cover: bisa di img pertama, atau di img dengan src cartoon-posters
    // di dalam anchor yang sama (untuk menangani lazy-load SSR).
    let cover = null;
    a.find("img").each((_, imgEl) => {
      if (cover) return;
      const $img = $(imgEl);
      const src = $img.attr("src") || $img.attr("data-src") || $img.attr("data-original") || "";
      if (!src || src.startsWith("data:")) return;
      if (!/mangatoon\.mobi|noveltoon\.mobi/i.test(src)) return;
      if (/editor-upload|official|icon|content_cover_default/i.test(src)) return;
      // Hanya ambil poster fiksi (cartoon-posters/fictions-posters/pictures_library)
      if (!/cartoon-posters|fictions-posters|pictures_library/i.test(src)) return;
      cover = absolute(src);
    });

    // Judul: alt gambar yang BUKAN placeholder (placeholder = content_cover_default).
    const ownText = clean(a.text());
    let title = null;
    a.find("img").each((_, imgEl) => {
      if (title) return;
      const $img = $(imgEl);
      const alt = clean($img.attr("alt"));
      const src = $img.attr("src") || $img.attr("data-src") || $img.attr("data-original") || "";
      if (alt && !/^noveltoon$/i.test(alt) && !/noveltoon banner/i.test(alt) && !/content_cover_default/i.test(src)) title = alt;
    });
    if (!title && ownText) title = clean(ownText.split(/\||\//)[0]);
    // Buang banner promosi: judul generik, cover default, atau tanpa slug.
    if (!title || /^noveltoon$/i.test(title) || /noveltoon banner/i.test(title)) return;
    if (!cover) return; // kartu tanpa cover asli = banner/placeholder

    // Konteks tambahan (tag & views) dari teks kartu/induk kecil.
    const ctx = clean(ownText || a.parent().text());
    const views = (ctx.match(/([\d.,]+\s?[KMB])\b/) || [])[1]?.replace(/\s/g, "") || null;
    const tagPart = ctx.replace(title, "");
    const tags = tagPart.split(/\||\//).map(clean).filter((t) => t && t !== title && !/^[\d.,]+\s?[KMB]$/.test(t) && t.length < 40 && !/^(novel|ebook|cerita|story|read)$/i.test(t)).slice(0, 8);

    seen.add(info.contentId);
    out.push({
      contentId: info.contentId,
      slug: info.slug,
      lang: info.lang,
      title,
      cover: cover ? "/api/novel?action=image&url=" + encodeURIComponent(cover) : null,
      tags,
      views,
    });
  });
  return out;
}

export function hasNextPage(pageHtml) {
  const $ = cheerio.load(pageHtml);
  let found = false;
  $("a[href]").each((_, el) => {
    if (found) return;
    if (/selanjutnya|next/i.test(clean($(el).text()))) found = true;
  });
  return found;
}

// Daftar genre dari halaman katalog: /<lang>/genre/2/<tagId>/0.
export function parseGenres(pageHtml) {
  const $ = cheerio.load(pageHtml);
  const out = [];
  const seen = new Set();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") || "";
    const m = href.match(/\/genre\/2\/(\d+)\/0/);
    if (!m || seen.has(m[1])) return;
    const name = clean($(el).text());
    if (!name || /^semua$/i.test(name)) return;
    seen.add(m[1]);
    out.push({ id: m[1], name });
  });
  return out;
}

// ── Halaman detail novel ───────────────────────────────────────────────────
export function parseDetail(pageHtml) {
  const $ = cheerio.load(pageHtml);
  const title = clean($("h1").first().text());
  const pageText = $.text();

  const author = (pageText.match(/(?:Author Name|Nama Penulis)\s*:\s*([^\n|]{2,60})/i) || [])[1]?.trim() || null;
  const rating = (pageText.match(/(\d\.\d)\s*\|/) || [])[1] || null;
  const episodeCount = (pageText.match(/(?:Updated|Diperbarui)\s*(\d+)\s*Episode/i) || [])[1] || null;

  // Cover: gambar poster fiksi, bukan banner/editor upload.
  let cover = null;
  $("img").each((_, el) => {
    if (cover) return;
    const src = $(el).attr("src") || $(el).attr("data-src") || $(el).attr("data-original") || "";
    if (!src || src.startsWith("data:")) return;
    if (!/mangatoon\.mobi\/(fictions-posters|cartoon-posters|pictures_library)/i.test(src)) return;
    if (/content_cover_default/i.test(src)) return;
    cover = absolute(src);
  });

  // Sinopsis: paragraf setelah h1 sampai penanda lisensi/label "Description".
  const synParts = [];
  let started = false;
  $("h1, p, h2").each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const t = clean($(el).text());
    if (tag === "h1") { started = true; return; }
    if (!started) return;
    if (/authorization|mendapatkan izin|got authorization|point of view/i.test(t)) return false; // berhenti
    if (/^(description|deskripsi|sinopsis)\b/i.test(t)) return false;
    if (tag === "p" && t && t.length > 30 && !ADS_RE.test(t)) synParts.push(t);
    return undefined;
  });

  const tags = [];
  $('a[href*="/genre/tags/"]').each((_, el) => {
    const g = clean($(el).text());
    if (g && !tags.includes(g)) tags.push(g);
  });

  // Daftar bab: anchor /watch/<cid>/<eid>, teks diawali nomor bab.
  const episodes = [];
  const seen = new Set();
  $("a[href]").each((_, el) => {
    const info = parseNovelUrl(absolute($(el).attr("href")));
    if (!info || info.kind !== "watch") return;
    if (seen.has(info.episodeId)) return;
    const raw = clean($(el).text());
    const nm = raw.match(/^(\d+)/);
    const number = nm ? Number(nm[1]) : episodes.length + 1;
    const epTitle = clean(raw.replace(/^\d+\s*/, "")) || "Bab " + number;
    seen.add(info.episodeId);
    episodes.push({ number, contentId: info.contentId, episodeId: info.episodeId, title: epTitle });
  });
  episodes.sort((a, b) => a.number - b.number);

  const stats = [...pageText.matchAll(/([\d.,]+[KMB])\b/g)].map((m) => m[1]);

  return {
    title: title || null,
    author,
    rating,
    cover: cover ? "/api/novel?action=image&url=" + encodeURIComponent(cover) : null,
    synopsis: synParts.slice(0, 8).join("\n\n") || null,
    tags,
    views: stats[0] || null,
    likes: stats[1] || null,
    episodeCount: episodeCount ? Number(episodeCount) : episodes.length || null,
    episodes,
  };
}

// ── Halaman bab (isi cerita) ───────────────────────────────────────────────
export function parseChapter(pageHtml, contentId, episodeId) {
  const $ = cheerio.load(pageHtml);
  const title = clean($("h1").first().text()) || null;
  const subTitle =
    clean(
      $("h2, h3").filter((_, el) => /^(chapter|bab)\s*\d+/i.test(clean($(el).text()))).first().text()
    ) || null;

  // Isi: paragraf setelah h1, berhenti di penanda lisensi/iklan aplikasi.
  // Komentar pembaca selalu berada SETELAH penanda itu, jadi otomatis terbuang.
  const paragraphs = [];
  let started = false;
  $("h1, p, a").each((_, el) => {
    const tag = el.tagName.toLowerCase();
    if (tag === "h1") { started = true; return; }
    if (!started) return;
    const t = clean($(el).text());
    if (ADS_RE.test(t)) return false; // penanda lisensi/iklan → akhir konten
    if (tag === "p" && t && t.length > 1 && !/^\*+$/.test(t)) paragraphs.push(t);
    return undefined;
  });

  // Navigasi bab: anchor /watch/ dengan teks next/prev.
  let next = null;
  let prev = null;
  $("a[href]").each((_, el) => {
    const info = parseNovelUrl(absolute($(el).attr("href")));
    if (!info || info.kind !== "watch" || info.episodeId === episodeId) return;
    const t = clean($(el).text()).toLowerCase();
    if (/next|berikutnya|selanjutnya/.test(t) && !next)
      next = { contentId: info.contentId, episodeId: info.episodeId };
    if (/prev|sebelumnya/.test(t) && !prev)
      prev = { contentId: info.contentId, episodeId: info.episodeId };
  });

  // Link kembali ke detail seri.
  let series = null;
  $("a[href]").each((_, el) => {
    if (series) return;
    const info = parseNovelUrl(absolute($(el).attr("href")));
    if (info && info.kind === "series" && info.contentId === contentId)
      series = { contentId: info.contentId, slug: info.slug, lang: info.lang };
  });

  return { title, subTitle, paragraphs, next, prev, series, sourceUrl: `${NOVEL_BASE}/watch/${contentId}/${episodeId}` };
}

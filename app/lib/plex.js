// Parser murni untuk halaman SSR watch.plex.tv (Next.js) — dipakai oleh
// app/api/film/route.js. Semua fungsi menerima HTML mentah dan mengembalikan
// objek bersih; tanpa jaringan, tanpa fetch, supaya mudah diuji unit.

export const PLEX_BASE = "https://watch.plex.tv";

// Kategori film & serial yang SSR-nya memuat daftar judul (hasil riset).
export const CATEGORIES = [
  ["action", "Aksi"], ["comedy", "Komedi"], ["drama", "Drama"], ["horror", "Horor"],
  ["thriller", "Thriller"], ["sci-fi", "Sci-Fi"], ["romance", "Romansa"],
  ["documentary", "Dokumenter"], ["crime", "Kriminal"], ["animation", "Animasi"],
  ["western", "Western"], ["musical", "Musikal"],
];

// Kategori Live TV (slug dari /live-tv).
export const LIVE_CATEGORIES = [
  ["featured", "Unggulan"], ["movies", "Film"], ["news", "Berita"], ["sports", "Olahraga"],
  ["comedy", "Komedi"], ["kids-family", "Anak & Keluarga"], ["music", "Musik"],
  ["reality", "Realitas"], ["true-crime", "True Crime"], ["classic-tv", "Klasik"],
  ["adrenaline-sci-fi", "Adrenalin & Sci-Fi"], ["daytime-tv-games", "Siang & Game"],
  ["food-home-culture", "Kuliner & Rumah"], ["explore", "Jelajah"],
  ["en-espanol", "Bahasa Spanyol"], ["global", "Global"], ["bingeworthy", "Maraton"],
];

// Terkadang anchor pembungkus kartu dirender dengan garis miring yang di-escape
// (\\/) oleh Next.js/React setelah hidrasi. Normalisasi dulu agar pola cocok.
const normalize = (html) => String(html || "").replace(/\\\//g, "/");

const clean = (s) =>
  String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/\s+/g, " ").trim();

// Ambil URL gambar dari innerHTML: img src → srcset (kandidat pertama) → source srcset.
const imgSrc = (inner) => {
  const m1 = inner.match(/<img\s[^>]*src=["']([^"']+)["']/i);
  if (m1 && !m1[1].startsWith("data:")) return m1[1];
  const m2 = inner.match(/srcset=["']([^"'\s,]+)/i);
  return m2 ? m2[1] : (m1 ? m1[1] : null);
};

// Ambil URL gambar asli dari pembungkus images.plex.tv/photo?...&url=ENCODED.
export function unwrapImage(src) {
  if (!src) return null;
  const m = String(src).match(/[?&]url=([^&]+)/);
  if (m) {
    try { return decodeURIComponent(m[1]); } catch { /* fallthrough */ }
  }
  return src;
}

// Bungkus URL gambar eksternal lewat proxy gambar internal.
export const proxImg = (url, action = "image") =>
  url ? `/api/film?action=${action}&url=${encodeURIComponent(url)}` : null;

const TYPE_FROM_PATH = { movie: "movie", show: "show", "live-tv/channel": "channel", person: "person" };

function typeFromHref(href) {
  for (const [p, t] of Object.entries(TYPE_FROM_PATH)) if (href.startsWith(`/${p}/`)) return t;
  return null;
}

// ── Parser JSON-payload (RSC/Next.js) ─────────────────────────────────────
// HTML kategori/search dari proxy render sering TIDAK memuat anchor <a>; judul
// hanya ada di payload data JSON dengan garis miring yang di-escape, mis:
//   {\"id\":\"tv.plex.provider.vod-<hex>\",\"link\":{\"url\":\"\/movie\/the-babadook-2014\"},
//    \"title\":\"The Babadook\",\"image\":{\"url\":\"...\"},\"metrics\":{\"impression\":{\"itemType\":\"movie\"}}}
// Struktur data ini ada di SEMUA jalur (scrape.do maupun render), jadi jauh
// lebih andal daripada parsing anchor. Unescape dulu lalu ambil tiap objek item.
export function parseHubJson(html) {
  const out = [];
  const unescaped = String(html || "")
    .replace(/\\u002F/g, "/")
    .replace(/\\\//g, "/")
    .replace(/\\"/g, '"');
  const re = /"id"\s*:\s*"(tv\.plex\.provider\.vod-[a-z0-9]+)"[\s\S]{0,3000}?"link"\s*:\s*\{[^}]*?"url"\s*:\s*"(\/(?:movie|show)\/[a-z0-9-]+)"/gi;
  let m;
  while ((m = re.exec(unescaped)) !== null) {
    // Judul/poster ada SEBELUM id (di payload metrics/tracking item yang sama),
    // bukan setelah link — setelah link hanya ada data metrics tanpa title.
    const prev = unescaped.slice(Math.max(0, m.index - 1200), m.index);
    const titles = [...prev.matchAll(/"title"\s*:\s*"((?:[^"\\]|\\.){1,150})"/g)];
    const title = clean(titles.length ? titles[titles.length - 1][1] : "");
    const imgs = [...prev.matchAll(/"image"\s*:\s*\{[^}]*?"url"\s*:\s*"([^"]+)"/g)];
    const img = (imgs.length ? imgs[imgs.length - 1][1] : null)
      || (prev.match(/"(?:poster|thumb|art|src)"\s*:\s*"(https?:[^"]+)"/) || [])[1] || null;
    const link = m[2];
    const year = (prev.match(/"year"\s*:\s*(\d{4})/) || [])[1]
      || (link.match(/-((?:19|20)\d{2})(?:-\d+)?$/) || [])[1] || null;
    const type = link.startsWith("/show/") ? "show" : "movie";
    const slug = link.split("/").pop();
    if (!title) continue;
    out.push({ id: `${type}/${slug}`, type, slug, title, poster: unwrapImage(img), year });
  }
  const byId = new Map();
  for (const it of out) if (!byId.has(it.id)) byId.set(it.id, it);
  return [...byId.values()];
}

// Kartu judul dari anchor /movie/{slug} atau /show/{slug} yang diikuti gambar.
// Pola SSR (hasil render markdown maupun HTML mentah) konsisten:
//   <a href="/movie/xxx"><h? >Judul</h?> ... <img src="images.plex.tv/photo?...">
// Anchor bisa memakai path relatif (/movie/x) atau URL absolut
// (https://watch.plex.tv/movie/x) — terima keduanya lewat pola ini.
// Kartu judul dari anchor /movie/{slug} atau /show/{slug}.
// Struktur kartu Plex punya dua bentuk anchor (keduanya harus dikenali):
//   a) anchor teks polos:  <a href="/movie/x">Judul (2012)</a>
//   b) anchor kartu gambar: <a href="/movie/x"><img …><span>Judul</span><span>Free</span></a>
export function parseTitleCards(html) {
  html = normalize(html);
  const out = [];
  const re = /<a\s[^>]*href=["'](?:https?:[\/\\]+watch\.plex\.tv)?[\/\\]+(movie|show)[\/\\]+([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, type, slug, inner] = m;
    const imgMatch = imgSrc(inner);
    // Judul: alt img → teks dalam tag → teks polos inner.
    let title = clean((inner.match(/<img[^>]*alt=["']([^"']+)["']/i) || [])[1] || "");
    if (!title) {
      const tagText = inner.match(/<(?:h\d|strong|p|div|span)[^>]*>([^<]{2,120})<\/(?:h\d|strong|p|div|span)>/i);
      title = clean(tagText?.[1] || "");
    }
    if (!title) title = clean(inner.replace(/<[^>]+>/g, " "));
    // Buang badge "Free" & label lain yang menempel di teks.
    title = title.replace(/\s*\bFree\b\s*$/i, "").trim();
    // Tahun dari teks (BUKAN dari URL gambar — hindari size=large-1920).
    const noImg = inner.replace(/<img[^>]*>/gi, "");
    let year = (noImg.match(/\((\d{4})\)/) || noImg.match(/\b(19|20)\d{2}\b/) || [])[0]?.replace(/[()]/g, "") || null;
    // "Judul (2012)" → pisahkan tahun dari judul.
    const ym = title.match(/\s*\(((?:19|20)\d{2})\)\s*$/);
    if (ym) { year = year || ym[1]; title = title.slice(0, title.length - ym[0].length).trim(); }
    if (title.length > 120 || /^free$/i.test(title)) title = "";
    if (!title && !imgMatch) continue;
    out.push({
      id: `${type}/${slug}`,
      type, slug, title,
      poster: unwrapImage(imgMatch || null),
      year,
    });
  }
  // Gabungkan anchor-anchor untuk judul yang sama: anchor teks polos membawa
  // judul/tahun, anchor kartu gambar membawa poster — keduanya satu entri.
  const byId = new Map();
  for (const it of out) {
    const prev = byId.get(it.id);
    if (!prev) { byId.set(it.id, it); continue; }
    byId.set(it.id, {
      ...prev,
      title: prev.title || it.title,
      poster: prev.poster || it.poster,
      year: prev.year || it.year,
    });
  }
  return [...byId.values()].filter((it) => it.title);
}

// Daftar kategori VOD di halaman indeks /on-demand/category/all.
export function parseCategories(html) {
  html = normalize(html);
  const out = [];
  const re = /<a\s[^>]*href=["'](?:https?:[\/\\]+watch\.plex\.tv)?[\/\\]+on-demand[\/\\]+category[\/\\]+([a-z-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const name = clean(m[2]);
    if (name) out.push({ id: m[1], name });
  }
  const seen = new Set();
  return out.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

// Detail film / serial / season / episode dari halaman SSR.
// Semua halaman ini punya tombol "Watch Free" berisi uri=provider://tv.plex.provider.vod/library/metadata/<ratingKey>.
export function parseDetail(html, pageUrl = "") {
  const uriMatch = html.match(/uri=provider(?::|%3A)(?:\/|%2F)(?:\/|%2F)tv\.plex\.provider\.vod(?:\/|%2F)library(?:\/|%2F)metadata(?:\/|%2F)([a-z0-9]+)/i);
  const trailerMatch = html.match(/uri=provider(?::|%3A)(?:\/|%2F)(?:\/|%2F)tv\.plex\.provider\.discover(?:\/|%2F)library(?:\/|%2F)metadata(?:\/|%2F)([a-z0-9]+)(?:\/|%2F)extras(?:\/|%2F)([a-z0-9]+)/i);

  const h1 = clean((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "");
  const title = h1.replace(/^Watch\s+/i, "").replace(/\s*\(\d{4}\)\s*$/, "").trim();

  // Batasi ekstraksi tahun/durasi/rating/genre ke blok header sekitar </h1>
  // (elemen meta judul berada di sana); hindari false-positive seperti
  // size=large-1920 pada URL gambar di seluruh dokumen.
  const h1Idx = html.search(/<\/h1>/i);
  // Header meta = dari sedikit sebelum </h1> sampai sebelum synopsis/tombol
  // "Share This"/"Watch Free" — di situlah tahun, durasi, rating & genre judul
  // berada; footer/nav kategori sengaja dipotong.
  let header = h1Idx >= 0 ? html.slice(Math.max(0, h1Idx - 800), h1Idx + 3000) : html.slice(0, 4000);
  const cutIdx = header.search(/Share This (Movie|Show|Season|Episode)/i);
  if (cutIdx >= 0) header = header.slice(0, cutIdx);

  // Tahun paling andal dari slug URL (mis. /movie/seven-samurai-1954 -> 1954).
  const year = (pageUrl.match(/-((?:19|20)\d{2})(?:-\d+)?\/?$/) || [])[1]
    || (header.match(/\b((?:19|20)\d{2})\b/) || [])[1] || null;

  const duration = (header.match(/\b(\d{1,2}h(?:\s?\d{1,2}m)?|\d{1,3}m)\b/) || [])[1] || null;
  const contentRating = clean((html.match(/\b(TV-(?:Y7?|14|PG|MA)|G|PG-?13?|R|NC-17|Not Rated)\b/) || [])[1] || "") || null;

  const rating = (html.match(/<span[^>]*>(\d(?:\.\d)?)<\/span>\s*<span[^>]*>[\d\s%]*<\/span>/i) || [])[1]
    || (html.match(/>(\d\.\d)</) || [])[1] || null;

  // Sinopsis: paragraf setelah blok "Share This {Movie|Show|Season|Episode}".
  let synopsis = null;
  const shareIdx = html.search(/Share This (Movie|Show|Season|Episode)/i);
  if (shareIdx >= 0) {
    const after = html.slice(shareIdx);
    const p = after.match(/<p[^>]*>([\s\S]{40,2000}?)<\/p>/i);
    if (p) synopsis = clean(p[1]);
  }
  if (!synopsis) {
    const og = html.match(/<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["'](?:og:)?description["']/i);
    if (og) synopsis = clean(og[1]);
  }

  const genres = [];
  const gre = /<a\s[^>]*href=["'](?:https?:[\/\\]+watch\.plex\.tv)?[\/\\]+on-demand[\/\\]+category[\/\\]+([a-z-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let gm;
  // Genre judul ada di blok header (dekat judul); nav kategori di footer diabaikan.
  while ((gm = gre.exec(header)) !== null) {
    const name = clean(gm[2]);
    if (name && !genres.includes(name)) genres.push(name);
  }

  // Sutradara.
  const directors = [];
  const dblock = html.match(/Directed by([\s\S]*?)(?:Cast of|<h2|$)/i);
  if (dblock) {
    const dre = /<a\s[^>]*href=["'](?:https?:[\/\\]+watch\.plex\.tv)?[\/\\]+person[\/\\]+([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let dm;
    while ((dm = dre.exec(dblock[1])) !== null) {
      const name = clean(dm[2]);
      if (name) directors.push({ slug: dm[1], name });
    }
  }

  // Pemeran: blok "Cast of ..." berisi daftar anchor /person/ + peran.
  const cast = [];
  const castIdx = html.search(/Cast of/i);
  if (castIdx >= 0) {
    const block = html.slice(castIdx, castIdx + 60000);
    const cre = /<a\s[^>]*href=["'](?:https?:[\/\\]+watch\.plex\.tv)?[\/\\]+person[\/\\]+([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let cm;
    while ((cm = cre.exec(block)) !== null && cast.length < 20) {
      const inner = cm[2];
      const img = inner.match(/<img\s[^>]*src=["']([^"']+)["']/i);
      const texts = [...inner.matchAll(/>([^<>{}]{2,60})</g)].map((t) => clean(t[1])).filter(Boolean);
      const name = texts[0] || null;
      const role = texts[1] || null;
      if (!name) continue;
      cast.push({ slug: cm[1], name, role, photo: unwrapImage(img?.[1] || null) });
    }
  }

  const backdrop = unwrapImage(
    (html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || [])[1] ||
    (html.match(/<img[^>]+src=["']([^"']*images\.plex\.tv[^"']*)["']/i) || [])[1] || null
  );

  const free = /Watch Free/i.test(html);

  // Daftar season (halaman show).
  const seasons = [];
  const sre = /<a\s[^>]*href=["'](?:https?:\/\/watch\.plex\.tv)?(\/show\/[a-z0-9-]+\/season\/\d+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let sm;
  while ((sm = sre.exec(html)) !== null) {
    const num = Number(sm[1].match(/season\/(\d+)/)[1]);
    const inner = sm[2];
    const img = inner.match(/<img\s[^>]*src=["']([^"']+)["']/i);
    const name = clean((inner.match(/Season\s+\d+|[A-Z][^<>{}]{2,60}/i) || [])[0] || `Season ${num}`);
    const epCount = (inner.match(/(\d+)\s*Episodes?/i) || [])[1] || null;
    if (!seasons.some((s) => s.number === num))
      seasons.push({ number: num, title: name, episodeCount: epCount ? +epCount : null, poster: unwrapImage(img?.[1] || null), path: sm[1] });
  }

  return {
    title, year, duration, contentRating, rating, synopsis, genres, directors, cast,
    backdrop, free,
    ratingKey: uriMatch?.[1] || null,
    trailer: trailerMatch ? { ratingKey: trailerMatch[1], extraKey: trailerMatch[2] } : null,
    seasons: seasons.sort((a, b) => a.number - b.number),
    sourceUrl: pageUrl.startsWith("http") ? pageUrl : PLEX_BASE + pageUrl,
  };
}

// Daftar episode dari halaman season SSR.
export function parseEpisodes(html) {
  html = normalize(html);
  const out = [];
  const re = /<a\s[^>]*href=["'](?:https?:\/\/watch\.plex\.tv)?(\/show\/([a-z0-9-]+)\/season\/(\d+)\/episode\/(\d+))["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, path, slug, season, number, inner] = m;
    const img = imgSrc(inner);
    // Judul episode: teks pendek pertama setelah thumbnail; fallback pola E<num>.
    let title = null;
    const t = inner.match(/(?:E\d+[\s\S]{0,80}?)?(?:^|>)([A-Z][^<>{}]{2,80})(?:<|$)/);
    if (t) title = clean(t[1]);
    // Sinopsis singkat ada di akhir blok.
    const syn = inner.match(/>([A-Z][^<>{}]{60,600})</);
    out.push({
      id: `episode/${slug}/${season}/${number}`,
      showSlug: slug, season: +season, number: +number,
      title: title || `Episode ${number}`,
      synopsis: syn ? clean(syn[1]) : null,
      thumb: unwrapImage(img || null),
      path,
    });
  }
  const seen = new Set();
  return out.filter((e) => {
    const k = `${e.season}x${e.number}`;
    return seen.has(k) ? false : (seen.add(k), true);
  }).sort((a, b) => a.number - b.number);
}

// Hasil pencarian SSR: anchor /movie|/show|/live-tv/channel|/person + caption "Judul{Tahun} • Movie/Show{Free On Demand}".
export function parseSearch(html) {
  html = normalize(html);
  const out = [];
  const re = /<a\s[^>]*href=["'](?:https?:[\/\\]+watch\.plex\.tv)?[\/\\]+(movie|show|person|live-tv\/channel)[\/\\]+([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, p, slug, inner] = m;
    const type = typeFromHref(`/${p}/x`);
    const img = imgSrc(inner);
    const caption = clean(inner).replace(/\s+/g, " ");
    const year = caption.match(/\b((?:19|20)\d{2})\b/)?.[1] || null;
    // Kind: kata "Movie"/"Show" bisa menempel dengan ketersediaan ("MovieFree On Demand").
    const kind = caption.match(/\b(Movie|Show|Short|Mini-Series|Live|Channel)/)?.[1] || null;
    // Judul: teks sebelum tahun/kind; bila tak ada keduanya (mis. person), pakai seluruh caption.
    let title = caption;
    let cutPos = -1;
    for (const marker of [year, kind]) {
      if (!marker) continue;
      let i = caption.indexOf(marker);
      // Untuk kind yang menempel setelah tahun ("2003 • MovieAvailable"), geser ke pemisah " • ".
      if (marker === kind) {
        const sep = caption.lastIndexOf(" • ", i);
        if (sep >= 0) i = sep;
      }
      if (i >= 0 && (cutPos < 0 || i < cutPos)) cutPos = i;
    }
    if (cutPos >= 0) title = caption.slice(0, cutPos);
    title = clean(title.replace(/•\s*$/, ""));
    if (!title) continue;
    out.push({
      id: `${type === "channel" ? "channel" : p}/${slug}`,
      type, slug, title,
      year, kind,
      free: /Free On Demand/i.test(caption),
      poster: unwrapImage(img || null),
    });
  }
  // Gabungkan anchor teks & anchor gambar untuk hasil yang sama.
  const byId = new Map();
  for (const it of out) {
    const prev = byId.get(it.id);
    if (!prev) { byId.set(it.id, it); continue; }
    byId.set(it.id, {
      ...prev,
      title: prev.title || it.title,
      year: prev.year || it.year,
      kind: prev.kind || it.kind,
      free: prev.free || it.free,
      poster: prev.poster || it.poster,
    });
  }
  return [...byId.values()];
}
export function parseLiveChannels(html) {
  const out = [];
  const re = /<a\s[^>]*href=["'](?:https?:[\/\\]+watch\.plex\.tv)?[\/\\]+live-tv[\/\\]+channel[\/\\]+([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, slug, inner] = m;
    const alt = (inner.match(/alt=["']([^"']+)["']/i) || [])[1];
    const name = clean(alt || "").trim() || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    let text = clean(inner);
    // Buang nama channel di awal teks supaya sisa teks = program + waktu.
    if (alt && text.startsWith(clean(alt))) text = text.slice(clean(alt).length).trim();
    // Program yang sedang tayang: teks sebelum penanda waktu, mis. "NFL GameCenter Live84m left".
    const prog = text.match(/^(.{2,90}?)\s*(\d+\s*[hm]\s*(?:\d+\s*m)?\s*left|New\b|\d{1,2}:\d{2}\s*(?:AM|PM))/i);
    out.push({
      id: `channel/${slug}`,
      slug,
      name,
      logo: unwrapImage(imgSrc(inner)),
      nowPlaying: prog ? clean(prog[1]) || null : null,
    });
  }
  // Dedup per slug — utamakan kemunculan yang lebih kaya (punya logo/nowPlaying).
  const bySlug = new Map();
  for (const c of out) {
    const prev = bySlug.get(c.slug);
    const score = (c.logo ? 2 : 0) + (c.nowPlaying ? 1 : 0);
    const prevScore = prev ? (prev.logo ? 2 : 0) + (prev.nowPlaying ? 1 : 0) : -1;
    if (!prev || score > prevScore) bySlug.set(c.slug, c);
  }
  return [...bySlug.values()];
}

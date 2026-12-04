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

const clean = (s) =>
  String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/\s+/g, " ").trim();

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

// Kartu judul dari anchor /movie/{slug} atau /show/{slug} yang diikuti gambar.
// Pola SSR (hasil render markdown maupun HTML mentah) konsisten:
//   <a href="/movie/xxx"><h? >Judul</h?> ... <img src="images.plex.tv/photo?...">
export function parseTitleCards(html) {
  const out = [];
  const re = /<a\s[^>]*href=["']\/(movie|show)\/([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, type, slug, inner] = m;
    const imgMatch = inner.match(/<img\s[^>]*src=["']([^"']+)["']/i);
    const textMatch = inner.match(/alt=["']([^"']+)["']/i) || inner.match(/<(?:h\d|strong|p|div|span)[^>]*>([^<]{2,120})<\/(?:h\d|strong|p|div|span)>/i);
    const title = clean(textMatch?.[1] || "");
    if (!title) continue;
    // Tahun dari teks judul/inner, BUKAN dari URL (hindari size=large-1920).
    const year = (inner.replace(/<img[^>]*>/gi, "").match(/\b(19|20)\d{2}\b/) || [])[0] || null;
    out.push({
      id: `${type}/${slug}`,
      type, slug, title,
      poster: unwrapImage(imgMatch?.[1] || null),
      year,
    });
  }
  const seen = new Set();
  return out.filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)));
}

// Daftar kategori VOD di halaman indeks /on-demand/category/all.
export function parseCategories(html) {
  const out = [];
  const re = /<a\s[^>]*href=["']\/on-demand\/category\/([a-z-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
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

  const year = (html.match(/<a[^>]*href="\/(?:movie|show)\/[^"]*"[^>]*>[\s\S]*?<\/a>[\s\S]*?\b((?:19|20)\d{2})\b/) || [])[1]
    || (pageUrl.match(/-((?:19|20)\d{2})(?:-\d+)?\/?$/) || [])[1] || null;

  const duration = (html.match(/\b(\d{1,2}h(?:\s?\d{1,2}m)?|\d{1,3}m)\b/) || [])[1] || null;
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
  const gre = /<a\s[^>]*href=["']\/on-demand\/category\/([a-z-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let gm;
  while ((gm = gre.exec(html)) !== null) {
    const name = clean(gm[2]);
    if (name && !genres.includes(name)) genres.push(name);
  }

  // Sutradara.
  const directors = [];
  const dblock = html.match(/Directed by([\s\S]*?)(?:Cast of|<h2|$)/i);
  if (dblock) {
    const dre = /<a\s[^>]*href=["']\/person\/([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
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
    const cre = /<a\s[^>]*href=["']\/person\/([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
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
  const sre = /<a\s[^>]*href=["'](\/show\/[a-z0-9-]+\/season\/\d+)["'][^>]*>([\s\S]*?)<\/a>/gi;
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
  const out = [];
  const re = /<a\s[^>]*href=["'](\/show\/([a-z0-9-]+)\/season\/(\d+)\/episode\/(\d+))["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, path, slug, season, number, inner] = m;
    const img = inner.match(/<img\s[^>]*src=["']([^"']+)["']/i);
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
      thumb: unwrapImage(img?.[1] || null),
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
  const out = [];
  const re = /<a\s[^>]*href=["']\/(movie|show|person|live-tv\/channel)\/([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, p, slug, inner] = m;
    const type = typeFromHref(`/${p}/x`);
    const img = inner.match(/<img\s[^>]*src=["']([^"']+)["']/i);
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
      poster: unwrapImage(img?.[1] || null),
    });
  }
  const seen = new Set();
  return out.filter((it) => (seen.has(it.id) ? false : (seen.add(it.id), true)));
}

// Channel live TV dari halaman /live-tv/category/{slug} SSR.
export function parseLiveChannels(html) {
  const out = [];
  const re = /<a\s[^>]*href=["']\/live-tv\/channel\/([a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const [, slug, inner] = m;
    const img = inner.match(/<img\s[^>]*src=["']([^"']+)["']/i);
    const alt = (inner.match(/alt=["']([^"']+)["']/i) || [])[1];
    const text = clean(inner);
    // Program yang sedang tayang: teks setelah nama channel, mis. "NFL GameCenter Live84m left".
    const prog = text.match(/([A-Z][^•]{2,80}?)\s*(\d+[hm]\s*(?:\d+m)?\s*left|New\b)/i);
    out.push({
      id: `channel/${slug}`,
      slug,
      name: clean(alt || "").trim() || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      logo: unwrapImage(img?.[1] || null),
      nowPlaying: prog ? clean(prog[1]) : null,
    });
  }
  const seen = new Set();
  return out.filter((c) => (seen.has(c.slug) ? false : (seen.add(c.slug), true)));
}

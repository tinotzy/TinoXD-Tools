import { NOVEL_BASE as BASE, LANGS, clean, parseCards, parseGenres, hasNextPage, parseDetail, parseChapter } from "../../lib/novel";
import { MAX_IMAGE_BYTES, imageContentType, imageProxyHeaders, limitStream, rejectOversized } from "../../lib/imageProxy";

export const maxDuration = 60; // rantai fallback (proxy) butuh waktu lebih dari default

// NovelToon (https://noveltoon.mobi) scraper — katalog + reader novel.
// Parser murni ada di app/lib/novel.js (teruji unit); file ini hanya lapisan
// jaringan + validasi input + cache. Jalur fetch berjenjang: direct →
// scraping API ber-key (env) → proxy publik gratis. Hop yang berhasil dicatat
// di lastVia dan disertakan sebagai field "via" di respons untuk diagnosis.

const CACHE = "public, s-maxage=300, stale-while-revalidate=600";
const CACHE_LONG = "public, s-maxage=600, stale-while-revalidate=1800";

let lastVia = "direct";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  Referer: BASE + "/",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "same-origin",
};

// Proxy GET publik (tanpa key) — hanya dipanggil dengan URL noveltoon/mangatoon.
const FREE_PROXIES = [
  { name: "allorigins", wrap: (u) => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u) },
  { name: "codetabs", wrap: (u) => "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u) },
];

// Scraping API ber-key (env server-side, TIDAK pernah ke frontend). Dukung:
//   SCRAPE_DO_KEY          → https://api.scrape.do/?token=...&url=
//   SCRAPERAPI_KEY         → https://api.scraperapi.com/?api_key=...&url=
//   NOVEL_PROXY_TEMPLATE   → template kustom berisi "{url}"
function keyProxies() {
  const out = [];
  if (process.env.SCRAPE_DO_KEY)
    out.push({ name: "scrape.do", wrap: (u) => `https://api.scrape.do/?token=${process.env.SCRAPE_DO_KEY}&url=` + encodeURIComponent(u) });
  if (process.env.SCRAPERAPI_KEY)
    out.push({ name: "scraperapi", wrap: (u) => `https://api.scraperapi.com/?api_key=${process.env.SCRAPERAPI_KEY}&url=` + encodeURIComponent(u) });
  if (process.env.NOVEL_PROXY_TEMPLATE?.includes("{url}"))
    out.push({ name: "custom", wrap: (u) => process.env.NOVEL_PROXY_TEMPLATE.replace("{url}", encodeURIComponent(u)) });
  return out;
}

const json = (data, status = 200, cache = CACHE) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": status >= 200 && status < 300 ? cache : "no-store" },
  });

// Situs NovelToon bukan WordPress — sanity check-nya: HTML panjang dan memuat
// aset mangatoon/noveltoon, bukan halaman tantangan.
const looksReal = (t) => !!t && t.length > 1000 && /mangatoon|noveltoon/i.test(t) && !/Just a moment|cf-browser-verification|Attention Required/i.test(t);

async function html(path) {
  const url = path.startsWith("http") ? path : BASE + path;
  const errors = [];

  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (response.ok) {
      const text = await response.text();
      if (looksReal(text)) {
        lastVia = "direct";
        return text;
      }
      errors.push("direct: konten tidak valid");
    } else {
      errors.push("direct: HTTP " + response.status);
      if (response.status === 404) throw new Error("Halaman tidak ditemukan di NovelToon (404).");
    }
  } catch (e) {
    if (e.message.includes("404")) throw e;
    errors.push("direct: " + (e.name === "TimeoutError" ? "timeout" : e.message));
  }

  const keyed = keyProxies();
  const chain = keyed.length ? [...keyed, ...FREE_PROXIES] : FREE_PROXIES;
  for (const proxy of chain) {
    try {
      const response = await fetch(proxy.wrap(url), {
        headers: { "User-Agent": headers["User-Agent"], Accept: headers.Accept },
        signal: AbortSignal.timeout(25000),
        cache: "no-store",
      });
      if (!response.ok) {
        errors.push(proxy.name + ": HTTP " + response.status);
        continue;
      }
      const text = await response.text();
      if (!looksReal(text)) {
        errors.push(proxy.name + ": konten tidak valid");
        continue;
      }
      lastVia = "proxy:" + proxy.name;
      return text;
    } catch (e) {
      errors.push(proxy.name + ": " + (e.name === "TimeoutError" ? "timeout" : e.message));
    }
  }

  throw new Error("NovelToon tidak dapat dijangkau (" + errors.join("; ") + ")." + (keyed.length ? "" : " [key proxy belum terpasang]"));
}

// Rantai fetch gambar: langsung → proxy gratis → proxy ber-key.
async function fetchImage(target) {
  const imgHeaders = { ...headers, Accept: "image/avif,image/webp,image/*,*/*" };
  try {
    const r = await fetch(target.toString(), { headers: imgHeaders, signal: AbortSignal.timeout(10000), cache: "force-cache" });
    if (r.ok) return r;
  } catch { /* lanjut ke proxy */ }
  for (const proxy of [...FREE_PROXIES, ...keyProxies()]) {
    try {
      const r = await fetch(proxy.wrap(target.toString()), { headers: imgHeaders, signal: AbortSignal.timeout(25000), cache: "force-cache" });
      if (r.ok) return r;
    } catch { /* lanjut */ }
  }
  return null;
}

const LANG_RE = /^(id|en)$/;
const ID_RE = /^\d{1,10}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-\u200b\u200c%]{0,120}$/i;

// ── Handler ────────────────────────────────────────────────────────────────
export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const action = params.get("action") || "home";
  const lang = LANG_RE.test(params.get("lang") || "") ? params.get("lang") : "id";

  try {
    if (action === "image") {
      let target;
      try {
        target = new URL(params.get("url") || "");
      } catch {
        return json({ error: "URL gambar tidak valid." }, 400);
      }
      if (target.protocol !== "https:" || !/(^|\.)(mangatoon\.mobi|noveltoon\.mobi)$/i.test(target.hostname))
        return json({ error: "Domain gambar tidak diizinkan." }, 400);
      const response = await fetchImage(target);
      if (!response) return json({ error: "Gambar tidak dapat dimuat." }, 502);
      const tooLarge = rejectOversized(response);
      if (tooLarge) return tooLarge;
      const type = imageContentType(response.headers.get("content-type"));
      if (!type) return json({ error: "Sumber tidak mengembalikan gambar." }, 415);
      return new Response(limitStream(response.body, MAX_IMAGE_BYTES), {
        headers: imageProxyHeaders(type, "public, s-maxage=3600, stale-while-revalidate=86400"),
      });
    }

    if (action === "home") {
      // Home NovelToon SSR tidak render kartu — pakai katalog sebagai gantinya.
      const pageHtml = await html(`/${lang}/genre/novel`);
      const cards = parseCards(pageHtml).filter((c) => c.cover);
      return json({ ok: true, hot: cards.slice(0, 18), via: lastVia, keyProxy: keyProxies().length > 0 });
    }

    if (action === "catalog") {
      const page = Math.max(1, Math.min(200, Math.floor(Number(params.get("page")) || 1)));
      const genre = (params.get("genre") || "").trim();
      const status = (params.get("status") || "0").trim();
      if (genre && !ID_RE.test(genre)) return json({ error: "Genre tidak valid." }, 400);
      if (!/^[0-3]$/.test(status)) return json({ error: "Status tidak valid." }, 400);
      const path = genre
        ? `/${lang}/genre/2/${genre}/${status}${page > 1 ? "?page=" + (page - 1) : ""}`
        : `/${lang}/genre/novel${page > 1 ? "?page=" + (page - 1) : ""}`;
      const pageHtml = await html(path);
      return json({
        ok: true,
        data: parseCards(pageHtml),
        genres: parseGenres(pageHtml),
        page,
        hasMore: hasNextPage(pageHtml),
        via: lastVia, keyProxy: keyProxies().length > 0,
      });
    }

    if (action === "search") {
      const q = clean(params.get("q")).slice(0, 80);
      if (!q) return json({ error: "Masukkan judul novel yang ingin dicari." }, 400);
      const pageHtml = await html(`/${lang}/search?keyword=` + encodeURIComponent(q));
      // Diagnosis sementara: &debug=1 mengembalikan excerpt HTML mentah.
      if (params.get("debug") === "1") {
        const idx = pageHtml.indexOf("content_id=");
        return json({
          ok: true, via: lastVia, length: pageHtml.length, idx,
          excerpt: idx >= 0 ? pageHtml.slice(Math.max(0, idx - 400), idx + 1000) : pageHtml.slice(0, 1000),
          probe: (pageHtml.match(/<a[^>]{0,300}content_id=\d+[^>]{0,100}>/i) || [null])[0],
        }, 200, "no-store");
      }
      // Search page punya struktur berbeda — parse dengan regex karena SSR.
      // Kelompok bahasa harus menangkap /id/ dan /en/ dengan leading slash bersama.
      const matches = [...pageHtml.matchAll(/<a[^>]+href=["'](\/(?:id|en)\/[^"']+\?content_id=\d+)["'][^>]*>[\s\S]*?<img[^>]+src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*>[\s\S]*?<\/a>/gi)];
      const seen = new Set();
      const data = [];
      for (const m of matches) {
        const info = parseNovelUrl("https://noveltoon.mobi" + m[1]);
        if (!info || seen.has(info.contentId)) continue;
        const cover = m[2] && !m[2].startsWith("data:") && /mangatoon\.mobi/i.test(m[2]) && !/editor-upload|official|icon|content_cover_default/i.test(m[2])
          ? "/api/novel?action=image&url=" + encodeURIComponent(m[2])
          : null;
        if (!cover) continue;
        seen.add(info.contentId);
        data.push({
          contentId: info.contentId,
          slug: info.slug,
          lang: info.lang,
          title: clean(m[3]),
          cover,
          tags: [],
          views: null,
        });
      }
      return json({ ok: true, data: data.slice(0, 24), via: lastVia, keyProxy: keyProxies().length > 0 });
    }

    if (action === "detail") {
      const cid = (params.get("cid") || "").trim();
      const slug = (params.get("slug") || "").trim();
      let path;
      if (slug && SLUG_RE.test(slug) && ID_RE.test(cid)) path = `/${lang}/${slug}?content_id=${cid}`;
      else if (ID_RE.test(cid)) path = `/${lang}/detail/${cid}`;
      else return json({ error: "Identitas novel tidak valid." }, 400);
      const data = parseDetail(await html(path));
      if (!data.title) return json({ error: "Detail novel tidak ditemukan." }, 404);
      return json({ ok: true, data: { ...data, contentId: cid, slug: slug || null, lang }, via: lastVia, keyProxy: keyProxies().length > 0 }, 200, CACHE_LONG);
    }

    if (action === "chapter") {
      const cid = (params.get("cid") || "").trim();
      const eid = (params.get("eid") || "").trim();
      if (!ID_RE.test(cid) || !ID_RE.test(eid)) return json({ error: "Identitas bab tidak valid." }, 400);
      const data = parseChapter(await html(`/${lang}/watch/${cid}/${eid}`), cid, eid);
      if (!data.paragraphs.length) return json({ error: "Isi bab tidak ditemukan." }, 404);
      return json({ ok: true, data: { ...data, contentId: cid, episodeId: eid }, via: lastVia, keyProxy: keyProxies().length > 0 }, 200, CACHE_LONG);
    }

    return json({ error: "Aksi tidak dikenal." }, 400);
  } catch (e) {
    return json({ error: e.message || "Layanan novel bermasalah. Coba lagi sebentar." }, 502);
  }
}

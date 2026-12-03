import {
  ANICHIN_BASE as BASE,
  SLUG_RE,
  clean,
  extractMeta,
  hasNextPage,
  metaText,
  parseCards,
  parseEpisodeHtml,
  parseSchedule,
  parseSeriesHtml,
} from "../../lib/donghua";
import { MAX_IMAGE_BYTES, imageContentType, imageProxyHeaders, limitStream, rejectOversized } from "../../lib/imageProxy";

export const maxDuration = 60; // rantai fallback (mirror + proxy) butuh waktu lebih dari default

// Anichin (https://anichin.moe) scraper — katalog khusus animasi Tiongkok.
// Parser murni ada di app/lib/donghua.js (teruji unit); file ini hanya lapisan
// jaringan + validasi input + cache.
//
// Anichin memblokir IP datacenter Vercel (HTTP 403) dan Cloudflare-nya
// menantang proxy gratis, jadi html() mencoba berjenjang: domain utama →
// scraping API ber-key (env, jika diset) → proxy publik gratis.
// (anichin.care bukan mirror — hanya landing page redirect, terbukti dari
// verifikasi produksi.) Hop yang berhasil dicatat di lastVia dan disertakan
// sebagai field "via" di respons JSON untuk diagnosis.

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
  "sec-ch-ua": '"Chromium";v="125", "Not.A/Brand";v="24"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
};

// Proxy GET publik (tanpa key) — hanya pernah dipanggil dengan URL anichin.*.
const FREE_PROXIES = [
  { name: "allorigins", wrap: (u) => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u) },
  { name: "codetabs", wrap: (u) => "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u) },
];

// Scraping API ber-key (env server-side, TIDAK pernah ke frontend) — jalur
// andal melawan proteksi Cloudflare Anichin. Dukung salah satu:
//   SCRAPE_DO_KEY           → https://api.scrape.do/?token=...&url=
//   SCRAPERAPI_KEY          → https://api.scraperapi.com/?api_key=...&url=
//   DONGHUA_PROXY_TEMPLATE  → template kustom berisi "{url}"
function keyProxies() {
  const out = [];
  if (process.env.SCRAPE_DO_KEY)
    out.push({ name: "scrape.do", wrap: (u) => `https://api.scrape.do/?token=${process.env.SCRAPE_DO_KEY}&url=` + encodeURIComponent(u) });
  if (process.env.SCRAPERAPI_KEY)
    out.push({ name: "scraperapi", wrap: (u) => `https://api.scraperapi.com/?api_key=${process.env.SCRAPERAPI_KEY}&url=` + encodeURIComponent(u) });
  if (process.env.DONGHUA_PROXY_TEMPLATE?.includes("{url}"))
    out.push({ name: "custom", wrap: (u) => process.env.DONGHUA_PROXY_TEMPLATE.replace("{url}", encodeURIComponent(u)) });
  return out;
}
const PROXIES = [...keyProxies(), ...FREE_PROXIES];

const json = (data, status = 200, cache = CACHE) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": status >= 200 && status < 300 ? cache : "no-store" },
  });

async function html(path) {
  const url = path.startsWith("http") ? path : BASE + path;
  const errors = [];

  // Hop 1: domain utama dengan header browser lengkap (403 merespons instan).
  // (anichin.care sengaja TIDAK dipakai — itu landing page redirect, bukan mirror.)
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(6000), cache: "no-store" });
    if (response.ok) {
      const text = await response.text();
      if (/Just a moment|Attention Required|cf-browser-verification|enable javascript/i.test(text)) {
        errors.push("direct: tantangan Cloudflare");
      } else if (!text.includes("wp-content")) {
        errors.push("direct: konten bukan situs utama");
      } else {
        lastVia = "direct";
        return text;
      }
    } else {
      errors.push("direct: HTTP " + response.status);
      if (response.status === 404) throw new Error("Halaman tidak ditemukan di Anichin (404).");
    }
  } catch (e) {
    if (e.message.includes("404")) throw e;
    errors.push("direct: " + (e.name === "TimeoutError" ? "timeout" : e.message));
  }

  // Hop 2+: scraping API ber-key (jika diset) → proxy gratis.
  // Scrape.do butuh waktu 10–35 dtk untuk melewati Cloudflare — beri napas 40 dtk.
  // Jika key terpasang, proxy gratis dilewati: terbukti tidak andal untuk Anichin
  // (diredirect ke beranda / ditantang), hanya membuang waktu sampai maxDuration.
  const keyed = keyProxies();
  const chain = keyed.length ? keyed : FREE_PROXIES;
  for (const proxy of chain) {
    try {
      const response = await fetch(proxy.wrap(url), {
        headers: { "User-Agent": headers["User-Agent"], Accept: headers.Accept },
        signal: AbortSignal.timeout(keyed.length ? 40000 : 20000),
        cache: "no-store",
      });
      if (!response.ok) {
        errors.push(proxy.name + ": HTTP " + response.status);
        continue;
      }
      const text = await response.text();
      // Situs asli adalah WordPress — selalu memuat aset wp-content. Landing
      // page/interstitial tidak. Tolak konten yang gagal pemeriksaan ini.
      if (!text || text.length < 500 || !text.includes("wp-content") || /Just a moment|cf-browser-verification/i.test(text)) {
        errors.push(proxy.name + ": konten tidak valid");
        continue;
      }
      lastVia = "proxy:" + proxy.name;
      return text;
    } catch (e) {
      errors.push(proxy.name + ": " + (e.name === "TimeoutError" ? "timeout" : e.message));
    }
  }

  throw new Error("Anichin tidak dapat dijangkau (" + errors.join("; ") + ")." + (keyed.length ? "" : " [key proxy belum terpasang]"));
}

// Rantai fetch gambar: langsung → proxy (anichin.care tidak dipakai — landing page).
async function fetchImage(target) {
  const imgHeaders = { ...headers, Accept: "image/avif,image/webp,image/*,*/*" };
  try {
    const r = await fetch(target.toString(), { headers: imgHeaders, signal: AbortSignal.timeout(10000), cache: "force-cache" });
    if (r.ok) return r;
  } catch { /* lanjut ke proxy */ }
  for (const proxy of [...FREE_PROXIES, ...keyProxies()]) { // gambar: gratis dulu, hemat kredit
    try {
      const r = await fetch(proxy.wrap(target.toString()), { headers: imgHeaders, signal: AbortSignal.timeout(25000), cache: "force-cache" });
      if (r.ok) return r;
    } catch { /* lanjut */ }
  }
  return null;
}

// ── Verifikasi negara untuk hasil filter/search ────────────────────────────
// Setiap judul diverifikasi lewat field "Negara" di halaman serinya. Ini mahal
// (1 fetch per judul), jadi hasilnya di-cache per instance serverless 24 jam
// dan dibatasi maks 10 judul per permintaan — akurasi tetap di atas jumlah.
const verifyCache = new Map(); // slug → { ok, ts }
const VERIFY_TTL = 24 * 60 * 60 * 1000;

async function verifyChina(items) {
  const kept = [];
  let skipped = 0;
  const pending = [];
  const now = Date.now();
  for (const item of items.slice(0, 10)) {
    const cached = verifyCache.get(item.slug);
    if (cached && now - cached.ts < VERIFY_TTL) {
      if (cached.ok) kept.push(item);
      else skipped++;
    } else {
      pending.push(item);
    }
  }
  const results = await Promise.allSettled(
    pending.map(async (item) => {
      const pageHtml = await html("/" + item.slug + "/");
      const country = metaText(extractMeta(pageHtml), "negara", "country");
      return { item, ok: !!country && /china|tiongkok/i.test(country) };
    })
  );
  for (const r of results) {
    if (r.status === "fulfilled" && r.value.ok) {
      verifyCache.set(r.value.item.slug, { ok: true, ts: now });
      kept.push(r.value.item);
    } else {
      if (r.status === "fulfilled") verifyCache.set(r.value.item.slug, { ok: false, ts: now });
      skipped++;
    }
  }
  return { kept, skipped };
}

// ── Handler ────────────────────────────────────────────────────────────────
export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const action = params.get("action") || "home";
  try {
    if (action === "image") {
      let target;
      try {
        target = new URL(params.get("url") || "");
      } catch {
        return json({ error: "URL gambar tidak valid." }, 400);
      }
      if (target.protocol !== "https:" || !/(^|\.)anichin\.(moe|care)$/i.test(target.hostname))
        return json({ error: "Domain gambar tidak diizinkan." }, 400);
      if (!target.pathname.startsWith("/wp-content/uploads/")) return json({ error: "Path gambar tidak diizinkan." }, 400);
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
      const pageHtml = await html("/");
      return json({ ok: true, schedule: parseSchedule(pageHtml), latest: parseCards(pageHtml).filter((c) => c.poster).slice(0, 18), source: BASE, via: lastVia, keyProxy: keyProxies().length > 0 });
    }

    if (action === "list") {
      const page = Math.max(1, Math.min(60, Math.floor(Number(params.get("page")) || 1)));
      const genre = (params.get("genre") || "").toLowerCase();
      const season = (params.get("season") || "").toLowerCase();
      const format = (params.get("format") || "").toLowerCase();
      const status = (params.get("status") || "").toLowerCase();
      const slugOk = (s) => /^[a-z0-9-]{0,40}$/.test(s);
      if (![genre, season, format, status].every(slugOk)) return json({ error: "Filter tidak valid." }, 400);

      // Format 2D/3D adalah term taksonomi season di arsip Anichin.
      const seasonTerm = format === "2d" ? "2d-animation" : format === "3d" ? "3d-animation" : season;

      let basePath;
      let needsVerify = false;
      if (genre && slugOk(genre)) {
        basePath = "/genres/" + genre + "/";
        needsVerify = true; // genre lintas negara — wajib verifikasi per seri
      } else if (seasonTerm) {
        basePath = "/season/" + seasonTerm + "/";
        needsVerify = true;
      } else if (status) {
        basePath = "/status/" + status + "/";
        needsVerify = true;
      } else {
        basePath = "/country/china/"; // katalog utama: dijamin Tiongkok
      }
      const pageHtml = await html(page > 1 ? `${basePath}page/${page}/` : basePath);
      let items = parseCards(pageHtml);
      let skipped = 0;
      if (needsVerify && items.length) {
        const verified = await verifyChina(items);
        items = verified.kept;
        skipped = verified.skipped;
      }
      return json({
        ok: true,
        data: items,
        page,
        hasMore: hasNextPage(pageHtml),
        via: lastVia, keyProxy: keyProxies().length > 0,
        ...(skipped ? { skippedNote: `${skipped} judul dilewati karena negara produksinya tidak terverifikasi sebagai Tiongkok.` } : {}),
      });
    }

    if (action === "search") {
      const q = clean(params.get("q")).slice(0, 80);
      if (!q) return json({ error: "Masukkan judul donghua yang ingin dicari." }, 400);
      const pageHtml = await html("/?s=" + encodeURIComponent(q));
      let items = parseCards(pageHtml).slice(0, 20);
      const verified = await verifyChina(items);
      return json({
        ok: true,
        data: verified.kept,
        via: lastVia, keyProxy: keyProxies().length > 0,
        ...(verified.skipped ? { skippedNote: `${verified.skipped} hasil disembunyikan karena bukan animasi Tiongkok terverifikasi.` } : {}),
      });
    }

    if (action === "detail") {
      const slug = (params.get("slug") || "").replace(/^\/+|\/+$/g, "");
      if (!SLUG_RE.test(slug)) return json({ error: "Slug donghua tidak valid." }, 400);
      const result = parseSeriesHtml(await html("/" + slug + "/"), slug);
      if (result.notDonghua)
        return json({
          ok: false,
          notDonghua: true,
          error: result.country
            ? `Judul ini tercatat sebagai produksi ${result.country}, bukan Tiongkok — tidak ditampilkan di katalog donghua.`
            : "Negara produksi judul ini tidak terverifikasi, jadi tidak ditampilkan di katalog donghua.",
        });
      return json({ ok: true, data: result.data, via: lastVia, keyProxy: keyProxies().length > 0 }, 200, CACHE_LONG);
    }

    if (action === "episode") {
      const slug = (params.get("slug") || "").replace(/^\/+|\/+$/g, "");
      if (!SLUG_RE.test(slug) || !/-episode-/i.test(slug)) return json({ error: "Slug episode tidak valid." }, 400);
      return json({ ok: true, data: parseEpisodeHtml(await html("/" + slug + "/"), slug), via: lastVia, keyProxy: keyProxies().length > 0 });
    }

    return json({ error: "Aksi tidak dikenal." }, 400);
  } catch (e) {
    return json({ error: e.message || "Katalog donghua bermasalah. Coba lagi sebentar." }, 502);
  }
}

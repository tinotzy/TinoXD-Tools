import { PLEX_BASE, CATEGORIES, LIVE_CATEGORIES, proxImg, parseDetail, parseEpisodes, parseLiveChannels } from "../../lib/plex";
import { MAX_IMAGE_BYTES, imageContentType, imageProxyHeaders, limitStream, rejectOversized } from "../../lib/imageProxy";

export const maxDuration = 60; // jalur proxy berjenjang butuh waktu lebih dari default

// Layanan Nonton Film — metadata & katalog dari halaman SSR watch.plex.tv,
// streaming HLS dari provider resmi Plex (vod/epg) dengan token anonim.
// Parser murni ada di app/lib/plex.js (teruji unit); file ini lapisan
// jaringan + token + cache. Fetch HTML berjenjang: direct → scraping API
// ber-key (env) → proxy publik gratis (sama seperti /api/novel).

const CACHE = "public, s-maxage=300, stale-while-revalidate=600";
const CACHE_LONG = "public, s-maxage=600, stale-while-revalidate=1800";
const CACHE_STREAM = "private, max-age=60"; // token & URL stream cepat kedaluwarsa

let lastVia = "direct";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9,id-ID;q=0.8,id;q=0.7",
  Referer: PLEX_BASE + "/",
  "Upgrade-Insecure-Requests": "1",
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "same-origin",
};

// Identitas client Plex — meniru Plex Web agar endpoint provider merespons
// (pola ini dipakai proyek OSS playlist Plex Live TV).
const PLEX_PRODUCT = {
  "X-Plex-Product": "Plex Web",
  "X-Plex-Version": "4.145.1",
  "X-Plex-Platform": "Chrome",
  "X-Plex-Platform-Version": "132.0",
  "X-Plex-Features": "external-media,indirect-media,hub-style-list",
  "X-Plex-Model": "standalone",
  "X-Plex-Device": "Windows",
  "X-Plex-Device-Screen-Resolution": "1920x1080",
  "X-Plex-Provider-Version": "7.2",
  "X-Plex-Text-Format": "plain",
  "X-Plex-Language": "en",
};

// ── Token anonim Plex (cache module-scope; umur token ~6 jam) ────────────
let anonToken = { token: null, clientId: null, at: 0 };
const TOKEN_TTL = 5 * 60 * 60 * 1000;

async function getPlexToken(force = false) {
  if (!force && anonToken.token && Date.now() - anonToken.at < TOKEN_TTL) return anonToken;
  const clientId = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
  const params = new URLSearchParams({ ...PLEX_PRODUCT, "X-Plex-Client-Identifier": clientId });
  const res = await fetch(`https://clients.plex.tv/api/v2/users/anonymous?${params}`, {
    method: "POST",
    headers: { "User-Agent": headers["User-Agent"], Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Plex token HTTP ${res.status}`);
  const text = await res.text();
  let token = null;
  try { token = JSON.parse(text).authToken; } catch {
    // Plex kadang menjawab XML walau diminta JSON (dilaporkan 2026).
    token = text.match(/authToken="([^"]+)"/)?.[1] || null;
  }
  if (!token) throw new Error("Plex tidak mengembalikan authToken.");
  anonToken = { token, clientId, at: Date.now() };
  return anonToken;
}

const plexHeaders = (token, clientId) => ({
  "User-Agent": headers["User-Agent"],
  Accept: "application/json",
  "X-Plex-Token": token,
  "X-Plex-Client-Identifier": clientId,
});

// Proxy GET publik (tanpa key) — hanya dipanggil dengan URL watch.plex.tv.
const FREE_PROXIES = [
  { name: "allorigins", wrap: (u) => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u) },
  { name: "codetabs", wrap: (u) => "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(u) },
];

// Scraping API ber-key (env server-side, TIDAK pernah ke frontend).
function keyProxies() {
  const out = [];
  if (process.env.SCRAPE_DO_KEY)
    out.push({
      name: "scrape.do",
      // TANPA render=true: SSR statis Plex sudah memuat katalog dengan URL
      // relatif (/movie/slug) yang cocok dengan parser; render JS malah
      // mengubah struktur & membuat URL absolut yang tidak ter-parse.
      wrap: (u) =>
        `https://api.scrape.do/?token=${process.env.SCRAPE_DO_KEY}&url=` + encodeURIComponent(u) +
        `&geoCode=us`,
    });
  if (process.env.SCRAPERAPI_KEY)
    out.push({ name: "scraperapi", wrap: (u) => `https://api.scraperapi.com/?api_key=${process.env.SCRAPERAPI_KEY}&url=` + encodeURIComponent(u) });
  return out;
}

const json = (data, status = 200, cache = CACHE) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": status >= 200 && status < 300 ? cache : "no-store" },
  });

const ok = (data, extra = {}, cache = CACHE) => json({ ok: true, via: lastVia, data, ...extra }, 200, cache);
const fail = (error, status = 502) => json({ ok: false, error }, status);

// Fetch HTML watch.plex.tv dengan jalur berjenjang.
// PENTING: coba scraping API ber-key (geo luas + render) SEBELUM direct,
// karena Plex menyaring katalog VOD berdasarkan geo — IP datacenter Vercel
// (AS) hanya disajikan live TV; halaman VOD tampil kosong. Langsung via
// direct membuat parser menemukan 0 kartu. scrape.do diutamakan agar
// katalog penuh terlihat.
function hopList(target) {
  const hops = [];
  for (const p of keyProxies()) hops.push({ name: p.name, url: p.wrap(target), h: headers });
  for (const p of FREE_PROXIES) hops.push({ name: p.name, url: p.wrap(target), h: headers });
  hops.push({ name: "direct", url: target, h: headers }); // cadangan terakhir
  return hops;
}

async function fetchHtml(target) {
  let lastErr = "Semua jalur gagal.";
  for (const hop of hopList(target)) {
    try {
      const res = await fetch(hop.url, { headers: hop.h, signal: AbortSignal.timeout(25000) });
      if (!res.ok) { lastErr = `${hop.name} HTTP ${res.status}`; continue; }
      const text = await res.text();
      if (text.length < 3000) { lastErr = `${hop.name} respons terlalu pendek`; continue; }
      lastVia = hop.name;
      return text;
    } catch (e) {
      lastErr = `${hop.name}: ${e.message}`;
    }
  }
  throw new Error(lastErr);
}

// Seperti fetchHtml, tetapi TIDAK berhenti di jalur pertama yang sukses:
// jalur divalidasi dengan `count(html)`; jalur pertama dengan hasil > 0 yang
// dipakai. Ini penting untuk halaman katalog — struktur HTML tiap proxy bisa
// berbeda (render JS mengubah anchor), dan jalur yang "sukses" bisa saja
// mengembalikan HTML yang tidak menghasilkan kartu. Bila semua jalur 0,
// HTML sukses pertama dikembalikan sebagai cadangan.
async function fetchHtmlBest(target, count) {
  let lastErr = "Semua jalur gagal.";
  let fallback = null, fallbackVia = "direct";
  for (const hop of hopList(target)) {
    try {
      const res = await fetch(hop.url, { headers: hop.h, signal: AbortSignal.timeout(25000) });
      if (!res.ok) { lastErr = `${hop.name} HTTP ${res.status}`; continue; }
      const text = await res.text();
      if (text.length < 3000) { lastErr = `${hop.name} respons terlalu pendek`; continue; }
      const n = count(text);
      if (n > 0) { lastVia = hop.name; return text; }
      if (!fallback) { fallback = text; fallbackVia = hop.name; }
    } catch (e) {
      lastErr = `${hop.name}: ${e.message}`;
    }
  }
  if (fallback) { lastVia = fallbackVia; return fallback; }
  throw new Error(lastErr);
}

// Ambil satu episode dari halaman season (fallback saat item tak punya ratingKey).
async function resolveEpisodeKey(showSlug) {
  try {
    const html = await fetchHtml(`${PLEX_BASE}/show/${showSlug}/season/1`);
    const eps = parseEpisodes(html);
    if (!eps.length) return null;
    const ehtml = await fetchHtml(PLEX_BASE + eps[0].path);
    return parseDetail(ehtml, PLEX_BASE + eps[0].path).ratingKey;
  } catch { return null; }
}

// Susun URL stream HLS untuk ratingKey film/episode dari metadata VOD.
// Dua host dicoba berurutan: vod.provider (utama) lalu metadata.provider (cadangan).
async function vodStream(ratingKey, token, clientId) {
  const h = plexHeaders(token, clientId);
  let data = null, lastStatus = 0;
  for (const host of ["https://vod.provider.plex.tv", "https://metadata.provider.plex.tv"]) {
    const res = await fetch(`${host}/library/metadata/${ratingKey}?includeAllStreams=1`, {
      headers: h, signal: AbortSignal.timeout(15000),
    });
    lastStatus = res.status;
    if (res.ok) {
      try { data = await res.json(); } catch { data = null; }
      if (data?.MediaContainer) break;
      data = null;
    } else if (res.status === 401 || res.status === 403) {
      throw new Error(`VOD metadata HTTP ${res.status}`); // token bermasalah — coba ulang dengan token baru
    }
    // 404/error lain → coba host berikutnya.
  }
  if (!data) {
    if (lastStatus === 404) return { drm: false, error: "Judul ini tidak tersedia untuk streaming gratis di wilayah server." };
    throw new Error(`VOD metadata HTTP ${lastStatus || "gagal"}`);
  }
  const md = data?.MediaContainer?.Metadata?.[0];
  const media = md?.Media || [];
  const isDrm = media.some((m) => m?.drm || m?.Part?.some((p) => p?.drm));
  // Utamakan varian HLS (-hls.m3u8); varian DASH (-dash.mpd) umumnya punya
  // padanan HLS dengan id part yang sama (terverifikasi di produksi).
  let hlsKey = null, dashKey = null, anyKey = null;
  for (const m of media) {
    for (const p of m?.Part || []) {
      const k = p?.key;
      if (!k) continue;
      anyKey = anyKey || k;
      if (k.includes("-hls.m3u8")) hlsKey = hlsKey || k;
      else if (k.includes("-dash.mpd")) dashKey = dashKey || k;
    }
  }
  let key = hlsKey || (dashKey ? dashKey.replace("-dash.mpd", "-hls.m3u8") : anyKey);
  let url = null;
  if (key) {
    url = key.startsWith("http") ? key : `https://vod.provider.plex.tv${key}`;
    if (!url.includes("X-Plex-Token=")) url += (url.includes("?") ? "&" : "?") + "X-Plex-Token=" + token;
  }
  return { drm: isDrm, url: isDrm ? null : url, title: md?.title || null };
}

// Katalog menggunakan JSON Discover, bukan judul yang ditebak dari HTML.
const DISCOVER_BASE = "https://discover.provider.plex.tv";

async function discoverFetch(path) {
  let { token, clientId } = await getPlexToken();
  let res = await fetch(`${DISCOVER_BASE}${path}`, {
    headers: plexHeaders(token, clientId), signal: AbortSignal.timeout(15000),
  });
  if (res.status === 401 || res.status === 403) {
    ({ token, clientId } = await getPlexToken(true));
    res = await fetch(`${DISCOVER_BASE}${path}`, {
      headers: plexHeaders(token, clientId), signal: AbortSignal.timeout(15000),
    });
  }
  if (!res.ok) throw new Error(`Discover HTTP ${res.status}`);
  return res.json();
}

function mapDiscoverItem(md) {
  if (!md || !["movie", "show"].includes(md.type) || !md.title ||
      !/^[a-z0-9-]{2,80}$/.test(md.slug || "")) return null;
  const poster = md.thumb || md.Image?.find((image) => image.type === "coverPoster")?.url || null;
  return {
    id: `${md.type}/${md.slug}`, type: md.type, slug: md.slug, title: md.title,
    poster: proxImg(poster), year: md.year || null, ratingKey: md.ratingKey || null,
  };
}

function discoverItems(list) {
  const byId = new Map();
  for (const md of list || []) {
    const item = mapDiscoverItem(md);
    if (item && !byId.has(item.id)) byId.set(item.id, item);
  }
  return [...byId.values()];
}

async function freeItems(path) {
  const data = await discoverFetch(path);
  if (!Array.isArray(data?.MediaContainer?.Metadata)) {
    if (data?.MediaContainer?.size === 0) return [];
    throw new Error("Respons kategori Discover tidak valid.");
  }
  return discoverItems(data.MediaContainer.Metadata).map((item) => ({ ...item, free: true }));
}

const categoryItems = (id) => freeItems(`/library/categories/${encodeURIComponent(id)}/on-plex`);

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");
  try {
    // ── Proxy gambar (poster/backdrop/logo) ──────────────────────────────
    if (action === "image") {
      const raw = searchParams.get("url");
      if (!raw) return new Response("Missing image URL", { status: 400 });
      let target;
      try { target = new URL(raw); } catch { return new Response("Invalid URL", { status: 400 }); }
      const allowed = (h) =>
        h === "images.plex.tv" || h === "metadata-static.plex.tv" || h === "provider-static.plex.tv" ||
        h === "luma.plex.tv" || h === "image.tmdb.org" || h === "api.plex.tv" || h.endsWith(".gracenote.com");
      if (target.protocol !== "https:" || !allowed(target.hostname)) return new Response("Image host not allowed", { status: 403 });
      const response = await fetch(target, {
        headers: { "User-Agent": headers["User-Agent"], Accept: "image/avif,image/webp,image/*,*/*", Referer: PLEX_BASE + "/" },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) return new Response("Upstream image error", { status: response.status === 404 ? 404 : 502 });
      const type = imageContentType(response.headers.get("content-type"));
      if (!type) return new Response("Not an image", { status: 415 });
      const tooBig = rejectOversized(response);
      if (tooBig) return tooBig;
      return new Response(limitStream(response.body, MAX_IMAGE_BYTES), {
        headers: imageProxyHeaders(type, "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400"),
      });
    }

    // ── Kategori film/serial (VOD) ───────────────────────────────────────
    if (action === "categories") {
      return ok(CATEGORIES.map(([id, name]) => ({ id, name })), {}, CACHE_LONG);
    }

    // Beranda menampilkan beberapa kategori gratis dari Discover.
    if (action === "home") {
      const picks = ["action", "comedy", "drama", "horror", "thriller", "sci-fi", "romance", "animation"];
      const shelvesToLoad = [
        { id: "trending-plex", name: "Populer di Plex", load: () => freeItems("/hubs/sections/home/trending-plex?limit=100") },
        ...picks.map((id) => ({ id, name: CATEGORIES.find(([c]) => c === id)?.[1] || id, load: () => categoryItems(id) })),
      ];
      const results = await Promise.allSettled(shelvesToLoad.map((shelf) => shelf.load()));
      if (results.every((r) => r.status === "rejected")) throw new Error("Katalog Discover tidak tersedia.");
      const shelves = results.flatMap((result, i) => {
        if (result.status !== "fulfilled" || !result.value.length) return [];
        const { id, name } = shelvesToLoad[i];
        return [{ id, name, items: result.value }];
      });
      return ok({ shelves, categories: CATEGORIES.map(([id, name]) => ({ id, name })) }, { via: "discover" }, CACHE_LONG);
    }

    if (action === "category") {
      const id = (searchParams.get("id") || "action").toLowerCase();
      if (!/^[a-z-]{2,24}$/.test(id)) return fail("Kategori tidak valid.", 400);
      const items = await categoryItems(id);
      const categories = CATEGORIES.map(([cid, name]) => ({ id: cid, name }));
      return ok({ id, name: CATEGORIES.find(([c]) => c === id)?.[1] || id, items, categories }, { via: "discover" }, CACHE_LONG);
    }

    if (action === "search") {
      const q = (searchParams.get("q") || "").trim().slice(0, 80);
      if (!q) return fail("Kata kunci kosong.", 400);
      const params = new URLSearchParams({ query: q, searchProviders: "discover", searchTypes: "movies,tv", limit: "40" });
      const data = await discoverFetch(`/library/search?${params}`);
      const groups = data?.MediaContainer?.SearchResults;
      if (!Array.isArray(groups)) {
        if (data?.MediaContainer?.size === 0) return ok({ query: q, items: [] }, { via: "discover" });
        throw new Error("Respons pencarian Discover tidak valid.");
      }
      const metadata = groups.flatMap((group) => (group.SearchResult || []).map((result) => result.Metadata));
      return ok({ query: q, items: discoverItems(metadata).slice(0, 40) }, { via: "discover" });
    }

    // ── Detail film / serial / season / episode ─────────────────────────
    if (action === "detail") {
      const id = (searchParams.get("id") || "").toLowerCase();
      if (!/^(movie|show)\/[a-z0-9-]{2,80}$/.test(id)) return fail("ID tidak valid.", 400);
      const html = await fetchHtml(`${PLEX_BASE}/${id}`);
      const detail = parseDetail(html, `${PLEX_BASE}/${id}`);
      detail.backdrop = proxImg(detail.backdrop);
      detail.cast = detail.cast.map((c) => ({ ...c, photo: proxImg(c.photo) }));
      detail.seasons = detail.seasons.map((s) => ({ ...s, poster: proxImg(s.poster) }));
      detail.trailer = null; // trailer via discover provider tidak kita stream
      return ok(detail);
    }

    // ── Daftar episode satu season ───────────────────────────────────────
    if (action === "season") {
      const slug = (searchParams.get("slug") || "").toLowerCase();
      const num = searchParams.get("n") || "1";
      if (!/^[a-z0-9-]{2,80}$/.test(slug) || !/^\d{1,2}$/.test(num)) return fail("Parameter tidak valid.", 400);
      const html = await fetchHtml(`${PLEX_BASE}/show/${slug}/season/${num}`);
      const detail = parseDetail(html, `${PLEX_BASE}/show/${slug}/season/${num}`);
      const episodes = parseEpisodes(html).map((e) => ({ ...e, thumb: proxImg(e.thumb) }));
      return ok({ showSlug: slug, season: +num, showTitle: detail.title, episodes });
    }

    // ── Daftar channel live TV ───────────────────────────────────────────
    if (action === "live") {
      const cat = (searchParams.get("cat") || "featured").toLowerCase();
      if (!/^[a-z-]{2,24}$/.test(cat)) return fail("Kategori tidak valid.", 400);
      const html = await fetchHtmlBest(`${PLEX_BASE}/live-tv/category/${encodeURIComponent(cat)}`, (h) => parseLiveChannels(h).length);
      const channels = parseLiveChannels(html).map((c) => ({ ...c, logo: proxImg(c.logo) }));
      return ok({ cat, categories: LIVE_CATEGORIES.map(([id, name]) => ({ id, name })), channels }, {}, CACHE);
    }

    // ── URL stream HLS (film, episode, live) ─────────────────────────────
    if (action === "stream") {
      const type = searchParams.get("type");
      const { token, clientId } = await getPlexToken();

      if (type === "live") {
        const slug = (searchParams.get("slug") || "").toLowerCase();
        if (!/^[a-z0-9-]{2,80}$/.test(slug)) return fail("Slug channel tidak valid.", 400);
        const h = plexHeaders(token, clientId);
        // Cari channel di lineup featured + global (slug unik per lineup).
        let found = null;
        for (const genre of ["featured", "global", "all"]) {
          const res = await fetch(`https://epg.provider.plex.tv/lineups/plex/channels?genre=${encodeURIComponent(genre)}`, {
            headers: h, signal: AbortSignal.timeout(15000),
          });
          if (!res.ok) continue;
          const list = (await res.json())?.MediaContainer?.Channel || [];
          found = list.find((c) => c?.slug === slug);
          if (found) break;
        }
        if (!found) return fail("Channel tidak ditemukan di lineup Plex.", 404);
        if ((found.Media || []).some((m) => m?.drm)) return fail("Channel ini dilindungi DRM.", 451);
        const key = (found.Media || []).flatMap((m) => m?.Part || []).find((p) => p?.key)?.key;
        if (!key) return fail("Stream channel tidak tersedia.", 404);
        return ok({
          title: found.title || slug,
          url: `https://epg.provider.plex.tv${key}${key.includes("?") ? "&" : "?"}X-Plex-Token=${token}`,
          drm: false, live: true,
        }, {}, CACHE_STREAM);
      }

      // VOD: film atau episode.
      let ratingKey = searchParams.get("key");
      if (ratingKey && !/^[a-z0-9]{8,40}$/.test(ratingKey)) return fail("Rating key tidak valid.", 400);
      let title = null;
      if (!ratingKey) {
        const id = (searchParams.get("id") || "").toLowerCase();
        if (!/^(movie|show|episode)\/[a-z0-9-]{2,80}(\/\d+\/\d+)?$/.test(id)) return fail("ID tidak valid.", 400);
        const pageUrl = id.startsWith("episode/")
          ? `${PLEX_BASE}/show/${id.slice(8).replace(/\/(\d+)\/(\d+)$/, "/season/$1/episode/$2")}`
          : `${PLEX_BASE}/${id}`;
        const html = await fetchHtml(pageUrl);
        const detail = parseDetail(html, pageUrl);
        ratingKey = detail.ratingKey;
        title = detail.title;
        // Serial tanpa tombol langsung → pakai episode 1 season 1.
        if (!ratingKey && id.startsWith("show/")) ratingKey = await resolveEpisodeKey(id.slice(5));
        if (!ratingKey) return fail("Judul ini tidak punya konten gratis (mungkin hanya sewa) di Plex.", 404);
      }
      try {
        const s = await vodStream(ratingKey, token, clientId);
        if (!s.url) {
          if (s.drm) return fail("Judul ini dilindungi DRM (Widevine) — tidak bisa diputar di player kami. Tonton di Plex langsung.", 451);
          return fail(s.error || "Stream tidak tersedia.", 404);
        }
        return ok({ title: s.title || title, url: s.url, drm: false, live: false }, {}, CACHE_STREAM);
      } catch (e) {
        // Token basi → segarkan sekali lalu coba ulang.
        if (/HTTP 40[13]/.test(e.message)) {
          const fresh = await getPlexToken(true);
          const s = await vodStream(ratingKey, fresh.token, fresh.clientId);
          if (s.url) return ok({ title: s.title || title, url: s.url, drm: false, live: false }, {}, CACHE_STREAM);
        }
        throw e;
      }
    }

    // ── Proxy playlist HLS (mode kompatibilitas bila direct CORS gagal) ──
    if (action === "hls") {
      const raw = searchParams.get("url");
      if (!raw) return new Response("Missing URL", { status: 400 });
      let target;
      try { target = new URL(raw); } catch { return new Response("Invalid URL", { status: 400 }); }
      const allowed = (h) =>
        h.endsWith(".plex.tv") || h.endsWith(".plex.direct") || h.endsWith(".plexvideos.com");
      if (target.protocol !== "https:" || !allowed(target.hostname)) return new Response("Host not allowed", { status: 403 });
      const res = await fetch(target, {
        headers: { "User-Agent": headers["User-Agent"], Origin: "https://watch.plex.tv" },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) return new Response("Upstream stream error", { status: 502 });
      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (ct.includes("mpegurl") || target.pathname.endsWith(".m3u8")) {
        // Tulis ulang URL relatif & atribut URI="..." agar tetap lewat proxy.
        const text = await res.text();
        const base = target.toString().slice(0, target.toString().lastIndexOf("/") + 1);
        const proxify = (u) => {
          const abs = /^https?:\/\//.test(u) ? u : new URL(u.trim(), base).toString();
          return `/api/film?action=hls&url=${encodeURIComponent(abs)}`;
        };
        const rewritten = text
          .replace(/URI="([^"]+)"/g, (_m, u) => `URI="${proxify(u)}"`)
          .replace(/^(?!#)(.+)$/gm, (line) => proxify(line));
        return new Response(rewritten, {
          headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" },
        });
      }
      // Segmen media: teruskan apa adanya.
      return new Response(res.body, {
        headers: {
          "Content-Type": ct || "video/mp2t",
          "Cache-Control": "private, max-age=30",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    return fail("Aksi tidak dikenal.", 400);
  } catch (e) {
    return fail(e.message || "Gagal memuat data.");
  }
}

import * as cheerio from "cheerio";
import { MAX_IMAGE_BYTES, imageContentType, imageProxyHeaders, limitStream, rejectOversized } from "../../lib/imageProxy";

// anoBoy (https://anoboy.at) scraper.
// The site is a Blogger theme; the video iframe is injected by client-side
// JavaScript from a Blogger JSON feed, so the server HTML does not contain a
// playable <iframe>. We therefore parse the catalog (title, poster, schedule,
// synopsis, episode list) from the server HTML and treat the video as
// "watch on source" — the only reliable stream anoboy exposes.

const BASE = "https://anoboy.at";
const CACHE = "public, s-maxage=120, stale-while-revalidate=300";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
};

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": status >= 200 && status < 300 ? CACHE : "no-store" },
  });

const clean = (v) => String(v || "").replace(/\s+/g, " ").trim();
const absolute = (v) => {
  try {
    return v ? new URL(v, BASE).toString() : "";
  } catch {
    return "";
  }
};

async function html(path) {
  const url = path.startsWith("http") ? path : BASE + path;
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("anoBoy merespons HTTP " + response.status);
  const text = await response.text();
  if (/Just a moment|Attention Required|cf-browser-verification|enable javascript/i.test(text))
    throw new Error("anoBoy sedang menampilkan perlindungan Cloudflare.");
  return text;
}

function firstImgSrc($, scope) {
  const el = $(scope).find("img").first();
  const raw = el.attr("src") || el.attr("data-src") || el.attr("data-original") || "";
  if (!raw || raw.startsWith("data:")) return "";
  return absolute(raw);
}

// Detect the ad domains anoboy injects so we never surface them as content.
const AD_HOST = /(injd\.site|terbangrusia|jpx500|mbob\.uk|gacor|klik\.|voicexml\.org|cek\.to|qq|slot|judi|dewa|banteng|bandar|zeus|ibov|koko88)/i;

function isEpisodeLink(href) {
  return /anoboy\.(at|app|to|me|id)\/\d{4}\/\d{2}\//.test(href);
}
function episodeTitle(text) {
  return /episode\s*\d/i.test(text);
}

// Parse a Blogger info table into a key->value map.
function infoTable($, table) {
  const map = {};
  $(table)
    .find("tr")
    .each((_, tr) => {
      const cells = $(tr).find("td");
      if (cells.length >= 2) {
        const key = clean($(cells[0]).text()).toLowerCase();
        const value = clean($(cells[1]).text());
        if (key) map[key] = value;
      }
    });
  return map;
}

export async function home(page = 1) {
  const markup = await html(page > 1 ? "/page/" + page : "/");
  const $ = cheerio.load(markup);
  const results = [];
  const seen = new Set();

  $(".container .home_index a, .home_index a").each((_, el) => {
    const $a = $(el);
    const url = absolute($a.attr("href"));
    if (!url || url.includes("/page/") || url.includes("jadwal") || url.endsWith("#")) return;
    const title = clean($a.attr("title")) || clean($a.text());
    if (!title || seen.has(url)) return;
    if (AD_HOST.test(url)) return;
    const jam = clean($a.find(".jamup").text());
    results.push({
      title,
      url,
      image: firstImgSrc($, $a),
      uploadedAt: jam.replace(/^UP\s*/i, ""),
      date: url.replace(BASE + "/", "").split("/").slice(0, 2).join("/"),
    });
    seen.add(url);
  });

  if (!results.length) {
    // Fallback: any dated episode link in the main content.
    $("a[href]").each((_, el) => {
      const url = absolute($(el).attr("href"));
      const title = clean($(el).attr("title")) || clean($(el).text());
      if (!url || !title || seen.has(url) || !isEpisodeLink(url) || AD_HOST.test(url)) return;
      results.push({ title, url, image: firstImgSrc($, el), uploadedAt: "", date: "" });
      seen.add(url);
    });
  }

  return { page, results };
}

export async function search(query, page = 1) {
  const q = clean(query);
  if (!q) throw new Error("Masukkan judul anime yang ingin dicari.");
  const url = `${BASE}/?s=${encodeURIComponent(q)}${page > 1 ? "&paged=" + page : ""}`;
  const markup = await html(url);
  const $ = cheerio.load(markup);
  const results = [];
  const seen = new Set();

  $(".container .column-content a, .column-content a, .home_index a").each((_, el) => {
    const $a = $(el);
    const link = absolute($a.attr("href"));
    if (!link || link.includes("/page/") || link.endsWith("#") || AD_HOST.test(link)) return;
    const title = clean($a.attr("title")) || clean($a.text());
    if (!title || seen.has(link)) return;
    if (!/anoboy\.(at|app|to|me|id)\//.test(link)) return;
    results.push({
      title,
      url: link,
      image: firstImgSrc($, $a),
      uploadedAt: clean($a.find(".jamup").text()).replace(/^UP\s*/i, ""),
    });
    seen.add(link);
  });

  return { query: q, page, total: results.length, results };
}

export async function detail(path) {
  // path is the anime slug URL, e.g. /2024/01/solo-leveling-season-1-2/
  const url = absolute(path);
  if (!isEpisodeLink(url) && !/anoboy\.(at|app|to|me|id)\//.test(url))
    throw new Error("URL anime tidak valid.");
  const markup = await html(url);
  const $ = cheerio.load(markup);

  const title =
    clean($(".pagetitle h1").first().text()) || clean($("h1").first().text()) || clean($("title").text());
  const image =
    firstImgSrc($, $(".column-three-fourth")) ||
    firstImgSrc($, $("article")) ||
    absolute($("meta[property='og:image']").attr("content")) ||
    firstImgSrc($, $("body"));

  const table = $("table").first();
  const info = infoTable($, table);

  // Synopsis: first substantial paragraph in the content column.
  let synopsis = "";
  $(".column-three-fourth p, article p, .post-body p, .entry-content p").each((_, p) => {
    const t = clean($(p).text());
    if (t.length > synopsis.length && !AD_HOST.test(t)) synopsis = t;
  });

  const genres = [];
  $("a[href*='/category/'], a[href^='/genre/'], .genres a, .genre a").each((_, el) => {
    const g = clean($(el).text());
    if (g && !genres.includes(g) && g.length < 30) genres.push(g);
  });

  // Episode list: links inside the content that point to dated episode posts.
  const episodes = [];
  const seenEp = new Set();
  $(".column-three-fourth a[href], article a[href], .post-body a[href], .entry-content a[href]").each((_, el) => {
    const href = absolute($(el).attr("href"));
    const text = clean($(el).text()) || clean($(el).attr("title"));
    if (!href || !text || seenEp.has(href)) return;
    if (!isEpisodeLink(href) || !episodeTitle(text)) return;
    episodes.push({ title: text, url: href });
    seenEp.add(href);
  });

  return {
    title: title.replace(/\s*Subtitle Indonesia\s*$/i, "").trim(),
    image,
    synopsis: synopsis || "Sinopsis belum tersedia.",
    genres,
    info: {
      episodes: info["episodes"] || info["episode"] || "",
      studio: info["studio"] || "",
      source: info["source"] || "",
      duration: info["durasi"] || info["duration"] || "",
      score: info["score"] || info["skor"] || "",
      genreText: info["genre"] || "",
    },
    episodes,
    url,
  };
}

export async function episode(path) {
  const url = absolute(path);
  if (!isEpisodeLink(url)) throw new Error("URL episode tidak valid.");
  const markup = await html(url);
  const $ = cheerio.load(markup);

  const title =
    clean($(".pagetitle h1").first().text()) || clean($("h1").first().text()) || clean($("title").text());
  const image =
    firstImgSrc($, $(".column-three-fourth")) ||
    firstImgSrc($, $("article")) ||
    absolute($("meta[property='og:image']").attr("content"));

  // "Semua Episode" back-link to the parent anime detail page.
  let animeUrl = "";
  $("a[href]").each((_, el) => {
    const href = absolute($(el).attr("href"));
    const text = clean($(el).text());
    if (isEpisodeLink(href) && /semua episode|season|all episode/i.test(text)) {
      animeUrl = href;
      return false;
    }
  });
  if (!animeUrl) {
    // Fallback: table row labelled "Semua Episode".
    $("table tr").each((_, tr) => {
      const cells = $(tr).find("td");
      if (cells.length >= 2 && /semua episode/i.test(clean($(cells[0]).text()))) {
        animeUrl = absolute($(cells[1]).find("a").attr("href"));
        return false;
      }
    });
  }

  // The real stream is injected by JS from a Blogger feed; the server HTML has
  // no <iframe>. We collect any direct embed the theme left behind, plus the
  // download mirror links as a fallback, but the playable source is the page.
  const embeds = [];
  $("iframe[src], video source[src], video[src]").each((_, el) => {
    const src = absolute($(el).attr("src"));
    if (src && /^https:/.test(src) && !AD_HOST.test(src)) embeds.push(src);
  });

  const downloads = [];
  $("a[href]").each((_, el) => {
    const href = absolute($(el).attr("href"));
    const text = clean($(el).text());
    if (!href || AD_HOST.test(href)) return;
    if (/\.(mp4|mkv|webm|m3u8)(\?|$)/i.test(href) || /(mp4upload|gofile|mirrored\.to|streamtape|dood|filemoon)/i.test(href)) {
      downloads.push({ label: text || "Download", url: href });
    }
  });

  return {
    title: title.replace(/\s*Subtitle Indonesia\s*$/i, "").trim(),
    image,
    animeUrl,
    embeds,
    downloads,
    // Canonical page where the (JS-rendered) player lives.
    watchUrl: url,
    note:
      "Video diputar lewat pemutar JavaScript di situs sumber. Gunakan tombol 'Tonton di anoBoy' untuk streaming, atau pilih mirror download di bawah.",
  };
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const action = params.get("action") || "home";
  try {
    if (action === "image") {
      // Proxy posters (anoboy CDN + Blogger image hosts) so the UI does not
      // hotlink and so non-image content can never be served from our origin.
      let target;
      try { target = new URL(params.get("url") || ""); } catch { return json({ error: "URL gambar tidak valid." }, 400); }
      const host = target.hostname.toLowerCase();
      const allowed =
        /(^|\.)anoboy\.(at|app|to|me|id)$/i.test(host) ||
        /(^|\.)bp\.blogspot\.com$/i.test(host) ||
        /(^|\.)googleusercontent\.com$/i.test(host);
      if (target.protocol !== "https:" || !allowed) return json({ error: "Domain gambar tidak diizinkan." }, 400);
      const response = await fetch(target, {
        headers: { ...headers, Accept: "image/avif,image/webp,image/*,*/*" },
        signal: AbortSignal.timeout(15000),
        cache: "force-cache",
      });
      if (!response.ok) return json({ error: "Gambar tidak dapat dimuat." }, 502);
      const tooLarge = rejectOversized(response);
      if (tooLarge) return tooLarge;
      const type = imageContentType(response.headers.get("content-type"));
      if (!type) return json({ error: "Sumber tidak mengembalikan gambar." }, 415);
      return new Response(limitStream(response.body, MAX_IMAGE_BYTES), {
        headers: imageProxyHeaders(type, "public, s-maxage=3600, stale-while-revalidate=86400"),
      });
    }
    if (action === "home") {
      const rawPage = Number(params.get("page") || 1);
      const page = Number.isFinite(rawPage) ? Math.max(1, Math.min(50, Math.floor(rawPage))) : 1;
      return json(await home(page));
    }
    if (action === "search") {
      const q = clean(params.get("q"));
      if (!q) return json({ error: "Masukkan judul anime yang ingin dicari." }, 400);
      const rawPage = Number(params.get("page") || 1);
      const page = Number.isFinite(rawPage) ? Math.max(1, Math.min(50, Math.floor(rawPage))) : 1;
      return json(await search(q, page));
    }
    if (action === "detail") {
      const path = params.get("url") || "";
      if (!path) return json({ error: "URL anime diperlukan." }, 400);
      return json(await detail(path));
    }
    if (action === "episode") {
      const path = params.get("url") || "";
      if (!path) return json({ error: "URL episode diperlukan." }, 400);
      return json(await episode(path));
    }
    return json({ error: "Aksi tidak dikenal." }, 400);
  } catch (error) {
    return json({ error: error.message || "Gagal mengambil data dari anoBoy." }, 502);
  }
}

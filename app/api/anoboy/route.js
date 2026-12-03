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
      const cells = $(tr).find("td, th");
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

  const pushCard = (el) => {
    const $a = $(el);
    const url = absolute($a.attr("href"));
    if (!url || url.includes("/page/") || url.includes("jadwal") || url.endsWith("#")) return;
    if (!isEpisodeLink(url) || AD_HOST.test(url)) return;
    const title = clean($a.attr("title")) || clean($a.text());
    if (!title || seen.has(url)) return;
    const jam = clean($a.find(".jamup").text());
    results.push({
      title,
      url,
      image: firstImgSrc($, $a),
      uploadedAt: jam.replace(/^UP\s*/i, ""),
      date: url.replace(BASE + "/", "").split("/").slice(0, 2).join("/"),
    });
    seen.add(url);
  };

  // 1) Card containers (search pages proved .column-content/.home_index work).
  $(".container .home_index a, .home_index a, .container .column-content a, .column-content a").each((_, el) => pushCard(el));
  // 2) Class-agnostic: cards are anchors with a title attribute wrapping an
  //    <img> and a dated post URL. Schedule-table links have no image; ad
  //    banners have no title and non-anoboy URLs, so both drop out naturally.
  if (!results.length) $("a[href][title]:has(img)").each((_, el) => pushCard(el));
  // 3) Last resort: any dated post link (e.g. the ONGOING schedule table), so
  //    the UI still shows titles even when the card markup changes.
  if (!results.length) $("a[href]").each((_, el) => pushCard(el));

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

  // The page has several tables (schedule, nav); the info table is the one
  // whose rows carry Judul/Episodes/Studio labels.
  let info = {};
  $("table").each((_, table) => {
    const parsed = infoTable($, table);
    if (parsed["judul"] || parsed["studio"] || parsed["episodes"]) {
      info = { ...parsed, ...info };
    }
  });

  // Synopsis: first substantial paragraph that is not the upload notice or
  // the boilerplate genre-explainer block at the bottom of the page.
  let synopsis = "";
  $(".column-three-fourth p, article p, .post-body p, .entry-content p").each((_, p) => {
    if (synopsis) return;
    const t = clean($(p).text());
    if (t.length < 120) return;
    if (/di unggah oleh|terbit\s*:|selamat menyaksikan|anime bergenre|nonton anime|jadwal anime|subtitle indonesia/i.test(t)) return;
    synopsis = t;
  });

  // Genres come from the info table; the nav menu genre links are unreliable.
  const genres = (info["genre"] || "")
    .split(",")
    .map((g) => clean(g))
    .filter(Boolean);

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
  // Real posters live under /img/upload/ or on Blogger image hosts; the theme's
  // /img/*.jpg banners are ads, so never pick those.
  const adImage = /\/img\/(?!upload\/)/i;
  let image = "";
  $("img").each((_, el) => {
    if (image) return;
    const src = absolute($(el).attr("src") || $(el).attr("data-src"));
    if (src && !src.startsWith("data:") && !adImage.test(src) && !AD_HOST.test(src) && !/logo|favicon|icon/i.test(src)) image = src;
  });
  if (!image) {
    const og = absolute($("meta[property='og:image']").attr("content"));
    if (og && !adImage.test(og)) image = og;
  }

  // Parent series page: the info table row labelled "Semua Episode"
  // (label cells may be <th> or <td> depending on the theme).
  let animeUrl = "";
  $("table tr").each((_, tr) => {
    if (animeUrl) return;
    const cells = $(tr).find("td, th");
    if (cells.length >= 2 && /semua episode/i.test(clean($(cells[0]).text()))) {
      const href = absolute($(cells[1]).find("a").first().attr("href"));
      if (href && /anoboy\.(at|app|to|me|id)\//.test(href)) animeUrl = href;
    }
  });

  // The real stream is injected by JS from a Blogger feed; the server HTML has
  // no playable <iframe> (only ad iframes like /uploads/adsbatch*.php). Keep
  // any non-ad embed if one ever appears, otherwise the UI falls back to the
  // "Tonton di anoBoy" button.
  const embeds = [];
  $("iframe[src], video source[src], video[src]").each((_, el) => {
    const src = absolute($(el).attr("src"));
    if (!src || !/^https:/.test(src)) return;
    if (AD_HOST.test(src) || /ads|adsbatch|banner|popup|\/img\//i.test(src)) return;
    embeds.push(src);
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
    if (action === "debug") {
      // TEMPORARY diagnostic: reveal which containers hold episode links and
      // probe the upstream page structure step by step.
      const raw = await html("/");
      const len = raw.length;
      const probes = {
        home_index: raw.indexOf("home_index"),
        "jamup\":": raw.indexOf('jamup"'),
        "class=\"jamup": raw.indexOf('class="jamup'),
        "jamup '": raw.indexOf("jamup '"),
        "episode-1\":": raw.indexOf("-episode-1/"),
        "upload/": raw.indexOf("img/upload"),
        "blogger poster": raw.indexOf("blogger.googleusercontent.com"),
        "wp-content/uploads": raw.indexOf("wp-content/uploads"),
      };
      const snippetAt = raw.indexOf("home_index");
      const snippet = snippetAt >= 0 ? raw.slice(snippetAt - 100, snippetAt + 400).replace(/\s+/g, " ").replace(/[<>"'&]/g, "·") : "";
      const jamupAt = raw.indexOf('class="jamup');
      const snippet2 = jamupAt >= 0 ? raw.slice(jamupAt - 200, jamupAt + 500).replace(/\s+/g, " ").replace(/[<>"'&]/g, "·") : "";
      const $ = cheerio.load(raw);
      const containers = {};
      $("a[href]").each((_, el) => {
        const href = absolute($(el).attr("href"));
        if (!isEpisodeLink(href)) return;
          const hasImg = $(el).find("img").length > 0;
          const pc = $(el).parent().attr("class") || "";
          const key = (hasImg ? "IMG " : "txt ") + "parent=" + pc;
        containers[key] = (containers[key] || 0) + 1;
      });
      return json({
        len,
        probes,
        snippet,
        snippet2,
        sampleTitles: (() => {
          const out = [];
          $(".home_index a[href]").each((i, el) => {
            const href = absolute($(el).attr("href"));
            if (!isEpisodeLink(href)) return;
            if (out.length >= 3) return false;
            out.push({
              href,
              titleAttr: $(el).attr("title") || null,
              text: clean($(el).text()) || null,
              img: $(el).find("img").first().attr("src") || null,
            });
          });
          return out;
        })(),
        imgAnchorSample: (() => {
          let found = null;
          $(".home_index a[href]").each((_, el) => {
            if (found) return false;
            const href = absolute($(el).attr("href"));
            if (!href.includes("/2026/12/")) return;
            found = {
              href,
              titleAttr: $(el).attr("title") || null,
              text: clean($(el).text()) || null,
              img: $(el).find("img").first().attr("src") || null,
              imgCount: $(el).find("img").length,
              parent: $(el).parent().attr("class") || "",
            };
          });
          return found;
        })(),
        containers,
        counts: {
          home_index: $(".home_index").length,
          column_content: $(".column-content").length,
          article: $("article").length,
          imgs: $("img").length,
          aTitleImg: $("a[href][title]:has(img)").length,
        },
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

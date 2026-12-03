import * as cheerio from "cheerio";
import { MAX_IMAGE_BYTES, imageContentType, imageProxyHeaders, limitStream, rejectOversized } from "../../lib/imageProxy";

// Anichin (https://anichin.moe) scraper — katalog khusus animasi Tiongkok.
//
// Identifikasi negara: situs ini punya field "Negara" eksplisit per seri dan
// taksonomi /country/china/. Katalog utama HANYA diambil dari /country/china/
// (dijamin Tiongkok by construction). Hasil pencarian dan filter genre/season
// diverifikasi per-seri lewat halaman detailnya — yang bukan China atau tidak
// terverifikasi tidak masuk daftar utama.
//
// Iklan judi (zipzapslot dsb.) tidak pernah disalin: konten hanya diparse dari
// selector whitelist (kartu seri, tabel meta, daftar episode, blok download).

const BASE = "https://anichin.moe";
const CACHE = "public, s-maxage=300, stale-while-revalidate=600";
const CACHE_LONG = "public, s-maxage=600, stale-while-revalidate=1800";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
};

const json = (data, status = 200, cache = CACHE) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": status >= 200 && status < 300 ? cache : "no-store" },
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
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!response.ok) throw new Error("Anichin merespons HTTP " + response.status);
  const text = await response.text();
  if (/Just a moment|Attention Required|cf-browser-verification|enable javascript/i.test(text))
    throw new Error("Anichin sedang menampilkan perlindungan Cloudflare.");
  return text;
}

// ── URL helpers ────────────────────────────────────────────────────────────
const SLUG_RE = /^[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)?$/i;

function slugFromUrl(url) {
  try {
    const u = new URL(url);
    if (!/(^|\.)anichin\.(moe|care|my\.id|vip|top|site|dev|xyz|club)$/i.test(u.hostname)) return "";
    const path = u.pathname.replace(/^\/+|\/+$/g, "");
    return SLUG_RE.test(path) ? path : "";
  } catch {
    return "";
  }
}

// URL halaman seri: bukan episode, bukan taksonomi, bukan share/iklan.
function isSeriesUrl(url) {
  const slug = slugFromUrl(url);
  if (!slug) return false;
  if (/-episode-|subtitle-indonesia/i.test(slug)) return false;
  if (/^(anime|country|genres?|season|studio|network|author|tag|page|wp-|kategori|category)(\/|$)/i.test(slug)) return false;
  if (/^(contact|dmca|disclaimer|privacy|about|faq|jadwal|schedule|bookmark)$/i.test(slug)) return false;
  return true;
}

// ── Parser kartu seri (dipakai list/search/home/filter) ────────────────────
function parseCards(pageHtml) {
  const $ = cheerio.load(pageHtml);
  const seen = new Set();
  const out = [];
  $("a[href]").each((_, el) => {
    const a = $(el);
    const href = absolute(a.attr("href"));
    if (!isSeriesUrl(href)) return;
    const slug = slugFromUrl(href);
    if (seen.has(slug)) return;
    seen.add(slug);
    const img = a.find("img").first();
    const rawImg = img.attr("src") || img.attr("data-src") || img.attr("data-lazy-src") || "";
    const poster = rawImg && !rawImg.startsWith("data:") && /anichin\.(moe|care)/i.test(rawImg) ? absolute(rawImg) : null;
    const text = clean(a.text());
    const status = (text.match(/\b(Ongoing|Completed|Upcoming|Hiatus)\b/i) || [])[1] || null;
    const type = (text.match(/\b(Donghua|Movie|ONA|Special)\b/i) || [])[1] || null;
    const title = clean(a.attr("title") || a.find("b,strong").first().text() || text.replace(/\b(Ongoing|Completed|Upcoming|Sub|Donghua|Movie)\b/gi, "").trim());
    if (!title) return;
    out.push({ slug, title, poster: poster ? "/api/donghua?action=image&url=" + encodeURIComponent(poster) : null, status, type });
  });
  return out;
}

function hasNextPage(pageHtml) {
  const $ = cheerio.load(pageHtml);
  return $('a[rel="next"], a:contains("Next"), a:contains("»")').length > 0;
}

// ── Parser halaman seri ────────────────────────────────────────────────────
// Meta tema WP anime ini dirender sebagai <b>Label:</b> nilai — ekstrak semua.
function extractMeta(pageHtml) {
  const meta = {};
  const re = /<(?:b|strong)>\s*([A-Za-zÀ-ÿ ]{2,30})\s*:\s*<\/(?:b|strong)>([\s\S]*?)(?=<(?:b|strong)>|$)/gi;
  let m;
  while ((m = re.exec(pageHtml))) {
    const label = clean(m[1]).toLowerCase();
    const valueHtml = m[2];
    const text = clean(cheerio.load("<div>" + valueHtml + "</div>")("div").text());
    const linkMatch = valueHtml.match(/href="([^"]+)"/);
    if (text) meta[label] = { text, url: linkMatch ? absolute(linkMatch[1]) : null };
  }
  return meta;
}
const metaText = (meta, ...labels) => {
  for (const l of labels) if (meta[l]?.text) return meta[l].text;
  return null;
};

async function parseSeries(slug) {
  const pageHtml = await html("/" + slug + "/");
  const $ = cheerio.load(pageHtml);
  const meta = extractMeta(pageHtml);

  // Verifikasi negara produksi — inti dari seluruh fitur ini.
  const country = metaText(meta, "negara", "country");
  if (!country || !/china|tiongkok/i.test(country)) {
    return { notDonghua: true, country: country || null };
  }

  const title = clean($("h1").first().text()) || clean($("title").text().split("|")[0]);
  // Judul alternatif / Mandarin: paragraf yang mengandung karakter CJK.
  let altTitles = [];
  $("p, div").each((_, el) => {
    const t = clean($(el).clone().children().remove().end().text());
    if (t && t.length < 120 && /[一-鿿]/.test(t) && altTitles.length === 0) {
      altTitles = t.split(/[,,、]/).map(clean).filter(Boolean);
    }
  });
  const mandarin = altTitles.find((t) => /[一-鿿]/.test(t)) || null;

  const pageText = $.text();
  const rating = (pageText.match(/Rating[:\s]*([\d.]+)/i) || [])[1] || null;
  const followers = (pageText.match(/Diikuti\s*([\d.,]+)\s*orang/i) || [])[1] || null;

  // Poster: img webp/jpg pertama di konten yang bukan iklan.
  let poster = null;
  $("img").each((_, el) => {
    if (poster) return;
    const src = $(el).attr("src") || $(el).attr("data-src") || "";
    if (!src || src.startsWith("data:")) return;
    if (!/anichin\.(moe|care)\/wp-content\/uploads/i.test(src)) return; // iklan di-host luar
    if (/logo|banner|icon/i.test(src)) return;
    poster = absolute(src);
  });

  const genres = [];
  $('a[href*="/genres/"]').each((_, el) => {
    const g = clean($(el).text());
    if (g && !genres.includes(g)) genres.push(g);
  });

  // Sinopsis: paragraf setelah heading "Sinopsis".
  let synopsis = "";
  $("h2, h3").each((_, el) => {
    if (synopsis) return;
    if (/sinopsis/i.test($(el).text())) {
      const parts = [];
      let next = $(el).next();
      let hops = 0;
      while (next.length && hops < 4 && !/^h[12]$/i.test(next[0].tagName)) {
        const t = clean(next.text());
        if (t && t.length > 40) parts.push(t);
        next = next.next();
        hops++;
      }
      synopsis = parts.join("\n\n");
    }
  });

  // Daftar episode: anchor dengan pola -episode-NN-.
  const episodes = [];
  const epSeen = new Set();
  $("a[href]").each((_, el) => {
    const href = absolute($(el).attr("href"));
    const em = href.match(/-episode-(\d+)(?:-[a-z-]*)?\/$/i);
    if (!em) return;
    const epSlug = slugFromUrl(href);
    if (!epSlug || epSeen.has(epSlug)) return;
    epSeen.add(epSlug);
    const row = $(el).closest("tr, li, div").first().text();
    const date = (row.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}/) || [])[0] || null;
    episodes.push({ number: Number(em[1]), slug: epSlug, title: clean($(el).text()) || "Episode " + em[1], date });
  });
  episodes.sort((a, b) => a.number - b.number);

  return {
    notDonghua: false,
    data: {
      slug,
      title,
      altTitles,
      mandarin,
      poster: poster ? "/api/donghua?action=image&url=" + encodeURIComponent(poster) : null,
      synopsis: synopsis || null,
      country,
      studio: metaText(meta, "studio", "studios"),
      network: metaText(meta, "network"),
      releaseDate: metaText(meta, "tanggal rilis", "released", "aired"),
      duration: metaText(meta, "durasi", "duration"),
      season: metaText(meta, "season", "musim"),
      status: metaText(meta, "status"),
      type: metaText(meta, "tipe", "type"),
      episodeTotal: Number(metaText(meta, "episode", "episodes")) || null,
      rating,
      followers,
      genres,
      // Format 2D/3D/CGI hanya diisi jika sumber menyatakannya eksplisit.
      format: metaText(meta, "format", "animasi") || null,
      sourceUrl: BASE + "/" + slug + "/",
      episodes,
    },
  };
}

// ── Parser halaman episode ─────────────────────────────────────────────────
const STREAM_HOST = /(ok\.ru|dailymotion\.com|odysee\.com|rumble\.com|dood|doodstream|streamruby|vidhide|rpmshare|dtube|mp4upload|mixdrop|streamtape|filemoon|voe\.)/i;
const ADS_HOST = /(dood|doodstream|streamruby|vidhide|rpmshare)/i; // ditandai [ADS] oleh Anichin sendiri

function normalizeEmbed(url) {
  try {
    const u = new URL(url);
    const h = u.hostname.replace(/^www\./, "");
    let m;
    if (h === "ok.ru" || h.endsWith(".ok.ru")) {
      m = u.pathname.match(/\/video(?:embed)?\/(\d+)/);
      if (m) return { server: "Ok.ru", url: "https://ok.ru/videoembed/" + m[1], ads: false };
    }
    if (h === "dailymotion.com" || h.endsWith(".dailymotion.com")) {
      m = u.pathname.match(/\/(?:embed\/)?video\/([a-z0-9]+)/i);
      if (m) return { server: "Dailymotion", url: "https://www.dailymotion.com/embed/video/" + m[1], ads: false };
    }
    if (h === "odysee.com") {
      m = u.pathname.match(/\/(?:\$\/embed\/)?([^/]+:[a-z0-9]+)/i);
      if (m) return { server: "Odysee", url: "https://odysee.com/$/embed/" + m[1], ads: false };
    }
    if (h === "rumble.com") {
      m = u.pathname.match(/\/(v[0-9a-z]+)/i);
      if (m) return { server: "Rumble", url: "https://rumble.com/embed/" + m[1] + "/", ads: false };
    }
    const name = h.split(".")[0];
    return { server: name.charAt(0).toUpperCase() + name.slice(1), url, ads: ADS_HOST.test(h) };
  } catch {
    return null;
  }
}

async function parseEpisode(slug) {
  const url = BASE + "/" + slug + "/";
  const pageHtml = await html(url);
  const $ = cheerio.load(pageHtml);
  const title = clean($("h1").first().text()).replace(/\s*Subtitle Indonesia\s*$/i, "").trim();

  // Link kembali ke seri: breadcrumb atau tombol "Semua Episode".
  let seriesSlug = "";
  $("a[href]").each((_, el) => {
    if (seriesSlug) return;
    const href = absolute($(el).attr("href"));
    const t = clean($(el).text());
    if (/semua episode|series/i.test(t) && isSeriesUrl(href)) seriesSlug = slugFromUrl(href);
  });

  // Stream: kumpulkan semua iframe + anchor ke host video yang dikenal.
  const found = new Map();
  const addStream = (raw) => {
    const full = absolute(raw);
    if (!full || !STREAM_HOST.test(full)) return;
    const norm = normalizeEmbed(full);
    if (norm && !found.has(norm.url)) found.set(norm.url, norm);
  };
  $("iframe").each((_, el) => {
    addStream($(el).attr("src") || $(el).attr("data-src") || $(el).attr("data-lazy-src") || $(el).attr("data-lazyload-src") || "");
  });
  $("a[href], [data-src], [data-embed], [data-video]").each((_, el) => {
    addStream($(el).attr("data-src") || $(el).attr("data-embed") || $(el).attr("data-video") || $(el).attr("href") || "");
  });
  const streams = [...found.values()].sort((a, b) => Number(a.ads) - Number(b.ads));

  // Download: label kualitas <b>360p</b> diikuti anchor; berhenti di label berikutnya.
  const downloads = [];
  $("b, strong").each((_, el) => {
    const q = clean($(el).text());
    if (!/^(360p|480p|720p|1080p|4k)$/i.test(q)) return;
    let sib = el.nextSibling;
    let hops = 0;
    while (sib && hops < 8) {
      if (sib.tagName === "b" || sib.tagName === "strong") break; // label kualitas berikutnya
      if (sib.tagName === "a") {
        const href = absolute($(sib).attr("href"));
        if (href && !/anichin\.(moe|care)/i.test(href) && !downloads.some((d) => d.url === href && d.quality === q))
          downloads.push({ quality: q, label: clean($(sib).text()) || "Link", url: href });
      }
      sib = sib.nextSibling;
      hops++;
    }
  });

  let prev = null;
  let next = null;
  $("a[href]").each((_, el) => {
    const t = clean($(el).text()).toLowerCase();
    const href = absolute($(el).attr("href"));
    const s = slugFromUrl(href);
    if (!s || !/-episode-/i.test(s)) return;
    if (/^prev/.test(t)) prev = { slug: s, title: clean($(el).text()) };
    if (/^next/.test(t)) next = { slug: s, title: clean($(el).text()) };
  });

  return {
    title,
    seriesSlug: seriesSlug || null,
    streams,
    downloads,
    prev,
    next,
    watchUrl: url,
    note: "Pilih server di bawah player. Server tanpa tanda (iklan) paling nyaman; jika satu gagal, coba server lain atau buka 'Tonton di Anichin'.",
  };
}

// ── Verifikasi negara untuk hasil filter/search ────────────────────────────
async function verifyChina(items) {
  const results = await Promise.allSettled(
    items.slice(0, 15).map(async (item) => {
      const pageHtml = await html("/" + item.slug + "/");
      const country = metaText(extractMeta(pageHtml), "negara", "country");
      return { item, ok: !!country && /china|tiongkok/i.test(country) };
    })
  );
  const kept = [];
  let skipped = 0;
  for (const r of results) {
    if (r.status === "fulfilled" && r.value.ok) kept.push(r.value.item);
    else skipped++;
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
      const pageHtml = await html("/");
      const $ = cheerio.load(pageHtml);
      // Jadwal tayang: heading hari → link seri di bawahnya.
      const days = ["Senin", "Selasa", "Rabu", "Kamis", "Jum'at", "Jumat", "Sabtu", "Minggu"];
      const schedule = [];
      $("h2, h3").each((_, el) => {
        const day = clean($(el).text());
        if (!days.some((d) => d.toLowerCase() === day.toLowerCase())) return;
        const items = [];
        let next = $(el).next();
        let hops = 0;
        while (next.length && hops < 3 && !/^h[23]$/i.test(next[0].tagName)) {
          next.find("a[href]").each((_, a) => {
            const href = absolute($(a).attr("href"));
            if (!isSeriesUrl(href)) return;
            const raw = clean($(a).text());
            const svip = /\[SVIP\]/i.test(raw);
            const title = raw.replace(/\[SVIP\]\s*/i, "");
            if (title) items.push({ title, slug: slugFromUrl(href), svip });
          });
          next = next.next();
          hops++;
        }
        if (items.length) schedule.push({ day, items });
      });
      const latest = parseCards(pageHtml).slice(0, 18);
      return json({ ok: true, schedule, latest, source: BASE });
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
        ...(verified.skipped ? { skippedNote: `${verified.skipped} hasil disembunyikan karena bukan animasi Tiongkok terverifikasi.` } : {}),
      });
    }

    if (action === "detail") {
      const slug = (params.get("slug") || "").replace(/^\/+|\/+$/g, "");
      if (!SLUG_RE.test(slug)) return json({ error: "Slug donghua tidak valid." }, 400);
      const result = await parseSeries(slug);
      if (result.notDonghua)
        return json({
          ok: false,
          notDonghua: true,
          error: result.country
            ? `Judul ini tercatat sebagai produksi ${result.country}, bukan Tiongkok — tidak ditampilkan di katalog donghua.`
            : "Negara produksi judul ini tidak terverifikasi, jadi tidak ditampilkan di katalog donghua.",
        });
      return json({ ok: true, data: result.data }, 200, CACHE_LONG);
    }

    if (action === "episode") {
      const slug = (params.get("slug") || "").replace(/^\/+|\/+$/g, "");
      if (!SLUG_RE.test(slug) || !/-episode-/i.test(slug)) return json({ error: "Slug episode tidak valid." }, 400);
      return json({ ok: true, data: await parseEpisode(slug) });
    }

    return json({ error: "Aksi tidak dikenal." }, 400);
  } catch (e) {
    return json({ error: e.message || "Katalog donghua bermasalah. Coba lagi sebentar." }, 502);
  }
}

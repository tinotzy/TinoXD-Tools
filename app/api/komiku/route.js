import * as cheerio from "cheerio";
import { MAX_IMAGE_BYTES, imageContentType, imageProxyHeaders, limitStream, rejectOversized } from "../../lib/imageProxy";

const BASE = "https://komiku.org";
const CACHE = "public, s-maxage=120, stale-while-revalidate=300";
const headers = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Referer": BASE + "/"
};
// Only cache successful responses; a transient upstream failure must not be
// served from the CDN cache to every visitor.
const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": status >= 200 && status < 300 ? CACHE : "no-store" }
  });
const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
const absolute = (value) => { try { return value ? new URL(value, BASE).toString() : ""; } catch { return ""; } };
const slugFrom = (url) => { try { return new URL(url, BASE).pathname.match(/\/manga\/([^/]+)/i)?.[1] || ""; } catch { return ""; } };
const chapterFrom = (url) => { try { return new URL(url, BASE).pathname.match(/-chapter-([\d]+(?:[.-][\d]+)*)\/?$/i)?.[1] || ""; } catch { return ""; } };
const imageFrom = ($, img) => {
  const el = $(img);
  let src = el.attr("data-src") || el.attr("data-lazy-src") || el.attr("data-original") || el.attr("src");
  if (!src || src.startsWith("data:")) return "";
  return absolute(src).replace(/thumbnail\.komiku\.to/gi, "thumbnail.komiku.org");
};
async function html(path, referer = BASE + "/") {
  const response = await fetch(absolute(path), { headers: { ...headers, Referer: referer }, signal: AbortSignal.timeout(18000), cache: "no-store" });
  if (!response.ok) throw new Error("Komiku merespons HTTP " + response.status);
  const text = await response.text();
  if (/Just a moment|Attention Required|cf-browser-verification/i.test(text)) throw new Error("Komiku sedang menampilkan perlindungan Cloudflare.");
  return text;
}
function cardList($, mode = "latest", typeFilter = "") {
  const selectors = mode === "latest"
    ? 'article:has(a[href*="/manga/"]), .bge:has(a[href*="/manga/"]), li:has(a[href*="/manga/"])'
    : 'article:has(a[href*="/manga/"]), .bge:has(a[href*="/manga/"]), li:has(a[href*="/manga/"]), div:has(> a[href*="/manga/"])';
  const seen = new Set();
  return $(selectors).toArray().map((node) => {
    const card = $(node);
    const link = card.find('a[href*="/manga/"]').first();
    const url = absolute(link.attr("href"));
    const slug = slugFrom(url);
    const img = card.find("img").first();
    const title = clean(card.find("h1,h2,h3,h4").first().text()) || clean(link.attr("title")) || clean(img.attr("alt")) || clean(link.text());
    const type = clean(card.attr("data-tipe") || card.find(".tpe1_inf b,.tpe1_inf strong").first().text() || card.text().match(/\b(Manga|Manhwa|Manhua)\b/i)?.[0]);
    const chapterLink = card.find('a[href*="chapter"]').last();
    const latestChapterTitle = clean(chapterLink.text() || chapterLink.attr("title"));
    const chapterUrl = absolute(chapterLink.attr("href"));
    const thumbnail = imageFrom($, img);
    return { title, originalLink: url, thumbnail, type, genre: clean(card.find(".tpe1_inf").text()).replace(type, "").trim(), latestChapterTitle, latestChapterLink: chapterUrl, mangaSlug: slug, apiDetailLink: slug ? "/detail-komik/" + slug : null, apiChapterLink: slug && chapterFrom(chapterUrl) ? "/baca-chapter/" + slug + "/" + chapterFrom(chapterUrl) : null };
  }).filter((item) => {
    if (!item.title || !item.mangaSlug || !item.thumbnail || seen.has(item.mangaSlug)) return false;
    if (typeFilter && !item.type.toLowerCase().includes(typeFilter)) return false;
    seen.add(item.mangaSlug); return true;
  });
}
async function latest() {
  const markup = await html("/");
  const $root = cheerio.load(markup);
  const section = $root("#Terbaru").length ? cheerio.load($root("#Terbaru").html() || markup) : $root;
  const parsed = cardList(section, "latest");
  if (!parsed.length) throw new Error("Tidak menemukan daftar terbaru. Struktur situs Komiku mungkin berubah.");
  return parsed;
}
async function popular(type = "") {
  // Parse the homepage once; the previous version cheerio.load()ed the full
  // document three times (once per comic kind) on every request.
  const $ = cheerio.load(await html("/"));
  const result = {};
  for (const kind of ["manga", "manhwa", "manhua"]) {
    const items = cardList($, "popular", kind);
    result[kind] = { title: kind[0].toUpperCase() + kind.slice(1) + " Populer", items };
  }
  return type ? result[type] : result;
}
async function search(q) {
  const url = BASE + "/?s=" + encodeURIComponent(q) + "&post_type=manga";
  const markup = await html(url);
  const $ = cheerio.load(markup);
  const seen = new Set();
  const data = $('a[href*="/manga/"]').toArray().map((a) => {
    const link = $(a), card = link.closest("article,.bge,li,div");
    const img = card.find("img").first();
    const href = absolute(link.attr("href")), slug = slugFrom(href);
    const title = clean(card.find("h2,h3,h4").first().text()) || clean(link.attr("title")) || clean(img.attr("alt")) || clean(link.text());
    const type = clean(card.find(".tpe1_inf b,.tpe1_inf strong,b,strong").first().text());
    return { title, slug, href: "/detail-komik/" + slug, thumbnail: imageFrom($, img), type, genre: clean(card.find(".tpe1_inf").text()).replace(type, "").trim(), description: clean(card.find("p").first().text()) };
  }).filter((item) => item.slug && item.title && !seen.has(item.slug) && seen.add(item.slug));
  return { status: true, message: data.length ? "Berhasil mendapatkan hasil pencarian" : "Tidak ada hasil pencarian ditemukan", keyword: q, total: data.length, data };
}
async function detail(slug) {
  const url = BASE + "/manga/" + slug + "/";
  const markup = await html(url);
  const $ = cheerio.load(markup);
  const title = clean($("h1 [itemprop='name']").first().text() || $("h1").first().text());
  const thumbnail = imageFrom($, $("section#Informasi img").first()) || absolute($("meta[itemprop='image']").attr("content")) || imageFrom($, $("article img").first());
  const chapters = [];
  const rows = $("section#Chapter table tr, table#Daftar_Chapter tr").toArray();
  for (const row of rows) {
    const link = $(row).find('a[href*="chapter"]').first();
    if (!link.length) continue;
    const originalLink = absolute(link.attr("href"));
    chapters.push({ title: clean(link.text() || link.attr("title")), originalLink, apiLink: "/baca-chapter/" + slug + "/" + chapterFrom(originalLink), chapterNumber: chapterFrom(originalLink), date: clean($(row).find(".tanggalseries").text() || $(row).find("td").last().text()) });
  }
  if (!chapters.length) $('a[href*="chapter"]').each((_, el) => { const link = $(el), originalLink = absolute(link.attr("href")), num = chapterFrom(originalLink); if (num) chapters.push({ title: clean(link.text() || link.attr("title")), originalLink, apiLink: "/baca-chapter/" + slug + "/" + num, chapterNumber: num, date: "" }); });
  if (!title) throw new Error("Detail komik tidak ditemukan atau struktur situs berubah.");
  const genres = $("section#Informasi a[href*='/genre/'],meta[itemprop='genre']").toArray().map((el) => clean($(el).attr("content") || $(el).text())).filter(Boolean);
  return { title, alternativeTitle: clean($("p.j2").first().text()), description: clean($("p.desc").first().text()), sinopsis: clean($("section#Sinopsis p").first().text()), thumbnail, genres, slug, chapters };
}
async function chapter(slug, number) {
  const variants = [String(number), String(number).replace(/\./g, "-"), String(number).padStart(2, "0")];
  let markup = "", source = "";
  for (const n of [...new Set(variants)]) {
    const url = BASE + "/" + slug + "-chapter-" + n + "/";
    try { markup = await html(url); source = url; break; } catch (e) { if (!/HTTP 404/.test(e.message)) throw e; }
  }
  if (!markup) throw new Error("Chapter tidak ditemukan.");
  const $ = cheerio.load(markup);
  const title = clean($("#Judul h1").first().text() || $("h1").first().text());
  const images = $("#Baca_Komik img,img.ww,img[id]").toArray().map((el) => ({ src: imageFrom($, el), alt: clean($(el).attr("alt")), id: clean($(el).attr("id")) })).filter((item) => item.src && /komiku\.(org|to)\//i.test(item.src));
  const unique = images.filter((item, i) => images.findIndex((x) => x.src === item.src) === i);
  if (!unique.length) throw new Error("Gambar chapter tidak ditemukan. Situs mungkin membatasi akses.");
  return { title, mangaInfo: { title: clean($('#Judul a[href*="/manga/"]').first().text()), slug }, images: unique, meta: { chapterNumber: chapterFrom(source), totalImages: unique.length } };
}
export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const action = params.get("action") || "latest";
  try {
    if (action === "image") {
      let target;
      try { target = new URL(params.get("url") || ""); } catch { return json({ error: "URL gambar tidak valid." }, 400); }
      const host = target.hostname.toLowerCase();
      if (target.protocol !== "https:" || !/(^|\.)komiku\.(org|to|id|me|co|co\.id)$/i.test(host)) return json({ error: "Domain gambar tidak diizinkan." }, 400);
      target.hostname = target.hostname.replace("thumbnail.komiku.to", "thumbnail.komiku.org");
      const response = await fetch(target, { headers: { ...headers, Accept: "image/avif,image/webp,image/*,*/*" }, signal: AbortSignal.timeout(15000), cache: "force-cache" });
      if (!response.ok) return json({ error: "Gambar tidak dapat dimuat." }, 502);
      const tooLarge = rejectOversized(response);
      if (tooLarge) return tooLarge;
      const type = imageContentType(response.headers.get("content-type"));
      if (!type) return json({ error: "Sumber tidak mengembalikan gambar." }, 415);
      return new Response(limitStream(response.body, MAX_IMAGE_BYTES), {
        headers: imageProxyHeaders(type, "public, s-maxage=3600, stale-while-revalidate=86400")
      });
    }
    let data;
    if (action === "latest") data = await latest();
    else if (action === "popular") data = await popular();
    else if (["manga", "manhwa", "manhua"].includes(action)) data = await popular(action);
    else if (action === "library") {
      const markup = await html("/pustaka/page/1/");
      data = { page: 1, results: cardList(cheerio.load(markup), "popular") };
    } else if (action === "search") {
      const q = clean(params.get("q")).slice(0, 100);
      if (!q) return json({ status: true, data: [] });
      data = await search(q);
    } else if (action === "detail") {
      const slug = params.get("slug") || "";
      if (!/^[a-z0-9-]+$/i.test(slug)) return json({ error: "Slug komik tidak valid." }, 400);
      data = await detail(slug);
    } else if (action === "chapter") {
      const slug = params.get("slug") || "", number = params.get("chapter") || "";
      if (!/^[a-z0-9-]+$/i.test(slug) || !/^[0-9.-]+$/.test(number)) return json({ error: "Chapter tidak valid." }, 400);
      data = await chapter(slug, number);
    } else return json({ error: "Aksi tidak dikenal." }, 400);
    return json(data);
  } catch (error) {
    return json({ error: error.message || "Gagal mengambil data langsung dari Komiku." }, 502);
  }
}

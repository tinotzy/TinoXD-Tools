const LEGACY = "https://samehadaku-rest-api.herokuapp.com";
const SANKA = "https://www.sankavollerei.web.id";
const CACHE = "public, s-maxage=90, stale-while-revalidate=180";

function reply(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": CACHE } });
}
function cleanPath(value) {
  const text = String(value || "").trim().replace(/^\/+|\/+$/g, "");
  if (!text || text.length > 500 || /[\r\n]/.test(text)) throw new Error("Parameter tidak valid.");
  return text;
}
async function getJson(url) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "TinoXD-Tools/1.0" },
    signal: AbortSignal.timeout(12000),
    cache: "no-store"
  });
  if (!response.ok) throw new Error("Sumber merespons HTTP " + response.status);
  const type = response.headers.get("content-type") || "";
  if (!type.includes("json")) throw new Error("Sumber tidak mengembalikan JSON.");
  const text = await response.text();
  if (text.length > 1_500_000) throw new Error("Respons sumber terlalu besar.");
  return JSON.parse(text);
}
async function firstWorking(urls) {
  const errors = [];
  for (const url of urls) {
    try {
      const data = await getJson(url);
      return { data, source: url.startsWith(SANKA) ? "Sankavollerei" : "Samehadaku API lama" };
    } catch (error) { errors.push(error.message); }
  }
  throw new Error(errors.at(-1) || "Semua sumber API tidak dapat dihubungi.");
}
async function firstNonEmptyList(urls, selectors = []) {
  const errors = [];
  for (const entry of urls) {
    try {
      const data = await getJson(entry.url);
      const list = entry.pick ? entry.pick(data) : listFrom(data);
      if (Array.isArray(list) && list.length) {
        return { data, list, source: entry.url.startsWith(SANKA) ? "Sankavollerei" : "Samehadaku API lama" };
      }
      errors.push("Endpoint aktif tetapi tidak mengirim daftar anime: " + new URL(entry.url).pathname);
    } catch (error) { errors.push(error.message); }
  }
  throw new Error(errors.at(-1) || "Sumber API belum mengirim daftar anime.");
}
function unwrap(data) {
  return data?.data ?? data?.result ?? data?.results ?? data;
}
function listFrom(data) {
  const value = unwrap(data);
  if (Array.isArray(value)) return value;
  for (const key of ["anime", "items", "list", "results", "data", "ongoing", "latest", "season"]) {
    if (Array.isArray(value?.[key])) return value[key];
  }
  if (Array.isArray(data?.data?.anime)) return data.data.anime;
  return [];
}
function normalizeItem(item) {
  const title = item?.title || item?.name || item?.judul || item?.anime_title || "Anime tanpa judul";
  const rawSlug = item?.slug || item?.id || item?.linkId || item?.url || item?.link || item?.href || item?.detailUrl || "";
  let slug = String(rawSlug);
  try { if (/^https?:\/\//i.test(slug)) slug = new URL(slug).pathname.split("/").filter(Boolean).at(-1) || ""; } catch { slug = ""; }
  const image = item?.image || item?.cover || item?.thumbnail || item?.poster || item?.img || item?.gambar || "";
  return { title, slug, image, type: item?.type || item?.status || item?.episode || item?.latestEpisode || "", rating: item?.rating || "", synopsis: item?.synopsis || item?.description || "" };
}
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action") || "season";
  try {
    if (action === "season") {
      const result = await firstNonEmptyList([
        { url: LEGACY + "/season" },
        { url: LEGACY + "/", pick: (data) => data?.season || data?.results || data?.data?.season || data?.latest || [] },
        { url: LEGACY + "/page/1", pick: (data) => data?.season || data?.results || data?.data?.season || data?.latest || [] },
        { url: SANKA + "/anime/samehadaku/search/" + encodeURIComponent("anime") }
      ]);
      const items = result.list.map(normalizeItem).filter(item => item.title !== "Anime tanpa judul");
      return reply({ data: items, source: result.source, rawCount: result.list.length });
    }
    if (action === "search") {
      const q = (searchParams.get("q") || "").trim();
      const page = Math.max(1, Math.min(100, Number(searchParams.get("page") || 1)));
      if (!q || q.length > 100) return reply({ error: "Masukkan judul anime yang ingin dicari." }, 400);
      const term = encodeURIComponent(q);
      const result = await firstNonEmptyList([
        { url: LEGACY + "/search/" + term + "/" + page },
        { url: SANKA + "/anime/samehadaku/search/" + term }
      ]);
      const list = result.list;
      return reply({ data: list.map(normalizeItem), source: result.source, rawCount: list.length });
    }
    if (action === "detail") {
      const slug = cleanPath(searchParams.get("slug"));
      const encoded = encodeURIComponent(slug);
      const result = await firstWorking([
        LEGACY + "/anime/" + encoded,
        SANKA + "/anime/samehadaku/detail/" + encoded
      ]);
      const value = unwrap(result.data);
      const item = value && typeof value === "object" ? value : {};
      const episodes = item?.episodes || item?.episodeList || item?.list_episode || item?.episode_list || item?.data?.episodes || [];
      return reply({ data: item, episodes: Array.isArray(episodes) ? episodes : [], source: result.source });
    }
    return reply({ error: "Aksi tidak dikenal." }, 400);
  } catch (error) {
    return reply({ error: error.message || "Layanan Samehadaku gagal dimuat." }, 502);
  }
}
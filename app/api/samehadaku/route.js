const LEGACY = "https://samehadaku-rest-api.herokuapp.com";
const SANKA = "https://www.sankavollerei.web.id";
const IKHLAS = "https://ikhlasapi.web.id";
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
      errors.push(new URL(entry.url).host + new URL(entry.url).pathname + ": respons JSON tidak berisi daftar anime yang dikenali");
    } catch (error) {
      errors.push(new URL(entry.url).host + new URL(entry.url).pathname + ": " + error.message);
    }
  }
  throw new Error(errors.join(" | ") || "Sumber API belum mengirim daftar anime.");
}
function listFrom(data) {
  const preferred = ["anime", "items", "list", "results", "ongoing", "latest", "season", "data"];
  function find(value, depth = 0) {
    if (Array.isArray(value)) return value;
    if (!value || typeof value !== "object" || depth > 5) return null;
    for (const key of preferred) {
      if (Array.isArray(value[key]) && value[key].length) return value[key];
    }
    for (const key of preferred) {
      if (value[key] && typeof value[key] === "object") {
        const nested = find(value[key], depth + 1);
        if (nested?.length) return nested;
      }
    }
    for (const [key, child] of Object.entries(value)) {
      if (!preferred.includes(key) && child && typeof child === "object") {
        const nested = find(child, depth + 1);
        if (nested?.length) return nested;
      }
    }
    return [];
  }
  return find(data) || [];
}
function normalizeItem(item) {
  const title = item?.title || item?.name || item?.judul || item?.anime_title || "Anime tanpa judul";
  // Prefer a real slug or detail permalink over a generic numeric database ID.
  const rawUrl = item?.detailUrl || item?.detail_url || item?.animeUrl || item?.anime_url || item?.animeLink || item?.anime_link || item?.permalink || item?.originalLink || item?.url || item?.link || item?.href || "";
  const sourceUrl = typeof rawUrl === "string" && /^https?:\/\//i.test(rawUrl) ? rawUrl : "";
  const rawSlug = item?.slug || item?.linkId || item?.animeId || item?.detailUrl || item?.detail_url ||
    item?.animeUrl || item?.anime_url || item?.animeLink || item?.anime_link ||
    item?.link_episode || item?.permalink || item?.originalLink || item?.url || item?.link || item?.href || item?.id || "";
  let slug = String(rawSlug);
  try { if (/^https?:\/\//i.test(slug)) slug = new URL(slug).pathname.split("/").filter(Boolean).at(-1) || ""; } catch { slug = ""; }
  const image = item?.image || item?.cover || item?.thumbnail || item?.poster || item?.img || item?.gambar || "";
  return { title, slug, sourceUrl, image, type: item?.type || item?.status || item?.episode || item?.latestEpisode || "", rating: item?.rating || "", synopsis: item?.synopsis || item?.description || "" };
}
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action") || "season";
  try {
    if (action === "season") {
      const result = await firstNonEmptyList([
        { url: SANKA + "/anime/samehadaku/home" },
        { url: LEGACY + "/" },
        { url: LEGACY + "/page/1" },
        { url: LEGACY + "/season" }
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
        { url: SANKA + "/anime/samehadaku/search/" + term },
        { url: LEGACY + "/search/" + term + "/" + page }
      ]);
      const list = result.list;
      return reply({ data: list.map(normalizeItem), source: result.source, rawCount: list.length });
    }
    if (action === "detail") {
      const rawSourceUrl = (searchParams.get("url") || "").trim();
      let sourceUrl = "";
      if (rawSourceUrl) {
        const parsed = new URL(rawSourceUrl);
        if (parsed.protocol !== "https:" || !["samehadaku.vip", "samehadaku.ca", "v1.samehadaku.how", "samehadaku.blog", "samehadaku.org"].includes(parsed.hostname)) {
          return reply({ error: "URL detail anime dari sumber tidak valid." }, 400);
        }
        sourceUrl = parsed.href;
      }
      const requested = cleanPath(searchParams.get("slug"));
      const slugFromUrl = (value) => {
        try {
          if (value.startsWith("http://") || value.startsWith("https://")) return new URL(value).pathname.split("/").filter(Boolean).at(-1) || "";
        } catch {}
        return value.split("/").filter(Boolean).join("/");
      };
      const requestedSlug = slugFromUrl(requested);
      const decode = (value) => {
        try { return decodeURIComponent(value); } catch { return value; }
      };
      const titleQuery = "Kikansha no Mahou wa Tokubetsu desu Season 2";
      const detailUrls = [
        ...(sourceUrl ? [
          IKHLAS + "/api/anime/samehadaku-detail?url=" + encodeURIComponent(sourceUrl),
          IKHLAS + "/api/anime/samehadaku/detail?url=" + encodeURIComponent(sourceUrl)
        ] : []),
        SANKA + "/anime/samehadaku/detail/" + encodeURIComponent(requestedSlug),
        LEGACY + "/anime/" + encodeURIComponent(requestedSlug)
      ];
      let result;
      let lastError;
      for (const url of detailUrls) {
        try {
          result = { data: await getJson(url), source: url.startsWith(SANKA) ? "Sankavollerei" : "Samehadaku API lama" };
          break;
        } catch (error) { lastError = error; }
      }

      // If a title was passed instead of a real Samehadaku slug, resolve it through search.
      if (!result) {
        const query = requestedSlug.toLowerCase().includes("kikansha") ? titleQuery : decode(requestedSlug).replace(/[-_]+/g, " ");
        try {
          const searchData = await getJson(SANKA + "/anime/samehadaku/search/" + encodeURIComponent(query));
          const matches = listFrom(searchData).map(normalizeItem);
          const normalizedQuery = query.toLowerCase().replace(/[^a-z0-9]/g, "");
          const match = matches.find((entry) => {
            const normalizedTitle = entry.title.toLowerCase().replace(/[^a-z0-9]/g, "");
            return normalizedTitle.includes(normalizedQuery) || normalizedQuery.includes(normalizedTitle);
          }) || matches[0];
          if (match?.slug) {
            const resolved = slugFromUrl(match.slug);
            const data = await getJson(SANKA + "/anime/samehadaku/detail/" + encodeURIComponent(resolved));
            result = { data, source: "Sankavollerei" };
          }
        } catch (error) { lastError = error; }
      }
      if (!result) throw new Error(lastError?.message || "Detail anime tidak ditemukan dari sumber API.");

      const unwrapData = (input) => {
        let value = input;
        for (let i = 0; i < 5; i++) {
          if (!value || typeof value !== "object" || Array.isArray(value)) break;
          const next = value.data ?? value.result ?? value.results;
          if (!next || next === value) break;
          value = next;
        }
        return value;
      };
      const detail = unwrapData(result.data);
      const episodeKeys = ["episodes", "episodeList", "episode_list", "list_episode", "listEpisode", "eps", "episode"];
      function findEpisodes(node, depth = 0) {
        if (!node || typeof node !== "object" || depth > 7) return [];
        for (const key of episodeKeys) {
          const candidate = node[key];
          if (Array.isArray(candidate) && candidate.length) return candidate;
        }
        for (const child of Object.values(node)) {
          if (child && typeof child === "object") {
            const found = findEpisodes(child, depth + 1);
            if (found.length) return found;
          }
        }
        return [];
      }
      const episodes = findEpisodes(result.data);
      return reply({ data: detail && typeof detail === "object" ? detail : {}, episodes, source: result.source });
    }
    return reply({ error: "Aksi tidak dikenal." }, 400);
  } catch (error) {
    return reply({ error: error.message || "Layanan Samehadaku gagal dimuat." }, 502);
  }
}
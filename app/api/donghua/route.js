const API = "https://kitsu.io/api/edge";
const headers = { Accept: "application/vnd.api+json", "Content-Type": "application/vnd.api+json", "User-Agent": "TinoTools/1.0 (https://tino-xd-tools.vercel.app)" };
// Only cache successful responses; a transient upstream failure must not be
// served from the CDN cache to every visitor.
const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": status >= 200 && status < 300 ? "public, s-maxage=120, stale-while-revalidate=300" : "no-store"
    }
  });
const fetchKitsu = (url) =>
  fetch(url, { headers, signal: AbortSignal.timeout(10000), next: { revalidate: 180 } });
// Math.max/min do not guard against NaN: Number("abc") is NaN and would be
// forwarded to Kitsu as page[offset]=NaN, breaking client pagination math.
const pageOffset = (raw) => {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.min(200, Math.floor(n))) : 0;
};

function mapAnime(item) {
  const a = item.attributes || {};
  const poster = a.posterImage?.large || a.posterImage?.medium || a.posterImage?.small || a.coverImage?.large || null;
  return {
    id: item.id,
    title: a.canonicalTitle || a.titles?.en || a.titles?.en_jp || "Untitled",
    altTitle: a.titles?.zh_cn || a.titles?.zh_tw || a.titles?.en_jp || "",
    synopsis: a.synopsis || "",
    poster,
    status: a.status || "unknown",
    subtype: a.subtype || "ONA",
    episodes: a.episodeCount || null,
    rating: a.averageRating || null,
    startDate: a.startDate || null,
    ageRating: a.ageRating || "Unknown",
    url: a.slug ? "https://kitsu.io/anime/" + a.slug : "https://kitsu.io/anime/" + item.id,
    trailer: a.youtubeVideoId ? "https://www.youtube.com/watch?v=" + a.youtubeVideoId : null
  };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action") || "search";
  try {
    if (action === "episodes") {
      const id = searchParams.get("id");
      if (!id || !/^\d+$/.test(id)) return json({ error: "ID donghua tidak valid." }, 400);
      const params = new URLSearchParams({ "page[limit]": "20", sort: "number" });
      const response = await fetchKitsu(API + "/anime/" + id + "/episodes?" + params.toString());
      if (!response.ok) return json({ error: "Daftar episode donghua tidak tersedia." }, 502);
      const payload = await response.json();
      const episodes = (payload.data || []).map((item) => {
        const a = item.attributes || {};
        return { id: item.id, number: a.number ?? null, title: a.canonicalTitle || a.titles?.en || "", synopsis: a.synopsis || "", airdate: a.airdate || null, thumbnail: a.thumbnail?.original || a.thumbnail?.large || null };
      });
      return json({ data: episodes, total: payload.meta?.count || episodes.length });
    }
    if (action === "detail") {
      const id = searchParams.get("id");
      if (!id || !/^\d+$/.test(id)) return json({ error: "ID donghua tidak valid." }, 400);
      const response = await fetchKitsu(API + "/anime/" + id);
      if (!response.ok) return json({ error: "Detail donghua tidak tersedia." }, 502);
      const payload = await response.json();
      return json({ data: mapAnime(payload.data) });
    }
    const term = (searchParams.get("q") || "").trim();
    const offset = pageOffset(searchParams.get("offset"));
    const params = new URLSearchParams({ "page[limit]": "20", "page[offset]": String(offset), "filter[categories]": "chinese-animation" });
    if (term) params.set("filter[text]", term);
    const response = await fetchKitsu(API + "/anime?" + params.toString());
    if (!response.ok) return json({ error: "Katalog donghua sedang tidak bisa dihubungi." }, 502);
    const payload = await response.json();
    const data = (payload.data || []).filter((item) => item.attributes?.ageRating !== "R18" && !item.attributes?.nsfw).map(mapAnime);
    return json({ data, total: payload.meta?.count || data.length, offset, nextOffset: payload.links?.next ? offset + 20 : null });
  } catch {
    return json({ error: "Koneksi katalog donghua bermasalah. Coba lagi sebentar." }, 502);
  }
}

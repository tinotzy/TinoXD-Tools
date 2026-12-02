const API = "https://kitsu.io/api/edge";
const headers = { Accept: "application/vnd.api+json", "User-Agent": "TinoTools/1.0 (https://tino-xd-tools.vercel.app)" };
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "public, s-maxage=180, stale-while-revalidate=300" } });

function mapAnime(item) {
  const a = item.attributes || {};
  return {
    id: item.id,
    title: a.canonicalTitle || a.titles?.en || a.titles?.en_jp || "Untitled",
    altTitle: a.titles?.ja_jp || a.titles?.en_jp || "",
    synopsis: a.synopsis || "",
    poster: a.posterImage?.large || a.posterImage?.medium || a.coverImage?.large || null,
    status: a.status || "unknown",
    subtype: a.subtype || "TV",
    episodes: a.episodeCount || null,
    rating: a.averageRating || null,
    year: a.startDate?.slice(0, 4) || "",
    ageRating: a.ageRating || "Unknown",
    url: a.slug ? "https://kitsu.io/anime/" + a.slug : "https://kitsu.io/anime/" + item.id,
    trailerId: a.youtubeVideoId || null
  };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action") || "search";
  try {
    if (action === "detail") {
      const id = searchParams.get("id");
      if (!id || !/^\\d+$/.test(id)) return json({ error: "ID anime tidak valid." }, 400);
      const response = await fetch(API + "/anime/" + id, { headers, next: { revalidate: 180 } });
      if (!response.ok) return json({ error: "Detail anime tidak tersedia." }, response.status);
      const payload = await response.json();
      return json({ data: mapAnime(payload.data) });
    }
    const term = (searchParams.get("q") || "").trim();
    const offset = Math.max(0, Math.min(200, Number(searchParams.get("offset") || 0)));
    const params = new URLSearchParams({ "page[limit]": "20", "page[offset]": String(offset), "sort": "-userCount" });
    if (term) params.set("filter[text]", term);
    const response = await fetch(API + "/anime?" + params.toString(), { headers, next: { revalidate: 180 } });
    if (!response.ok) return json({ error: "Katalog anime sedang tidak bisa dihubungi." }, response.status);
    const payload = await response.json();
    const data = (payload.data || []).filter((item) => item.attributes?.ageRating !== "R18" && !item.attributes?.nsfw).map(mapAnime);
    return json({ data, total: payload.meta?.count || data.length, offset });
  } catch {
    return json({ error: "Koneksi katalog anime bermasalah. Coba lagi sebentar." }, 502);
  }
}

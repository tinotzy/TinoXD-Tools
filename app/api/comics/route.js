const API = "https://api.mangadex.org";
const headers = { "User-Agent": "TinoTools/1.0 (https://tino-xd-tools.vercel.app)" };
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
const allowedImageHost = (host) => host === "uploads.mangadex.org" || host.endsWith(".mangadex.network") || host === "mangadex.network";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");
  try {
    if (action === "image") {
      const raw = searchParams.get("url");
      if (!raw) return new Response("Missing image URL", { status: 400 });
      const target = new URL(raw);
      if (target.protocol !== "https:" || !allowedImageHost(target.hostname)) return new Response("Image host not allowed", { status: 403 });
      const upstream = await fetch(target, { headers, next: { revalidate: 3600 } });
      if (!upstream.ok) return new Response("Image unavailable", { status: upstream.status });
      return new Response(upstream.body, { headers: {
        "Content-Type": upstream.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff"
      }});
    }

    if (action === "search") {
      const title = (searchParams.get("title") || "").trim();
      const params = new URLSearchParams({ limit: "24" });
      if (title) { params.set("title", title); params.set("order[relevance]", "desc"); }
      else params.set("order[followedCount]", "desc");
      params.append("includes[]", "cover_art");
      params.append("contentRating[]", "safe");
      const response = await fetch(`${API}/manga?${params}`, { headers, next: { revalidate: 120 } });
      if (!response.ok) return json({ error: "MangaDex sedang tidak bisa dihubungi." }, response.status);
      const payload = await response.json();
      const data = (payload.data || []).map((manga) => {
        const cover = manga.relationships?.find((r) => r.type === "cover_art")?.attributes?.fileName;
        return { id: manga.id, title: manga.attributes?.title?.en || Object.values(manga.attributes?.title || {})[0] || "Untitled", description: manga.attributes?.description?.en || Object.values(manga.attributes?.description || {})[0] || "", status: manga.attributes?.status || "", year: manga.attributes?.year || "", cover: cover ? `https://uploads.mangadex.org/covers/${manga.id}/${cover}.256.jpg` : null };
      });
      return json({ data });
    }

    if (action === "chapters") {
      const id = searchParams.get("id");
      const language = searchParams.get("lang") || "id";
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "ID manga tidak valid." }, 400);
      const params = new URLSearchParams({ limit: "100", "order[chapter]": "asc" });
      params.append("translatedLanguage[]", language);
      params.append("includes[]", "scanlation_group");
      const response = await fetch(`${API}/manga/${id}/feed?${params}`, { headers, next: { revalidate: 120 } });
      if (!response.ok) return json({ error: "Daftar chapter gagal dimuat." }, response.status);
      const payload = await response.json();
      return json({ data: (payload.data || []).map((chapter) => ({
        id: chapter.id,
        chapter: chapter.attributes?.chapter || "?",
        title: chapter.attributes?.title || "",
        volume: chapter.attributes?.volume || "",
        pages: chapter.attributes?.pages || 0,
        language: chapter.attributes?.translatedLanguage || language,
        group: chapter.relationships?.find((r) => r.type === "scanlation_group")?.attributes?.name || "Unknown group",
        published: chapter.attributes?.publishAt || null
      })) });
    }

    if (action === "pages") {
      const id = searchParams.get("id");
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "ID chapter tidak valid." }, 400);
      const response = await fetch(`${API}/at-home/server/${id}`, { headers, next: { revalidate: 60 } });
      if (!response.ok) return json({ error: "Halaman chapter tidak tersedia dari MangaDex." }, response.status);
      const payload = await response.json();
      const base = payload.baseUrl;
      const hash = payload.chapter?.hash;
      const files = payload.chapter?.data || [];
      if (!base || !hash || !files.length) return json({ error: "Chapter ini belum memiliki halaman." }, 404);
      const pages = files.map((file) => `/api/comics?action=image&url=${encodeURIComponent(`${base}/data/${hash}/${file}`)}`);
      return json({ pages, chapter: payload.chapter?.chapter || null });
    }

    return json({ error: "Aksi tidak dikenal." }, 400);
  } catch (error) {
    return json({ error: "Terjadi gangguan koneksi. Coba lagi sebentar." }, 502);
  }
}

import { MAX_IMAGE_BYTES, imageContentType, imageProxyHeaders, limitStream, rejectOversized } from "../../lib/imageProxy";

const API = "https://api.mangadex.org";
const headers = { "User-Agent": "TinoTools/1.0 (https://tino-xd-tools.vercel.app)" };
// Only cache successful responses; a transient upstream failure must not be
// served from the CDN cache to every visitor.
const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": status >= 200 && status < 300 ? "public, s-maxage=60, stale-while-revalidate=300" : "no-store"
    }
  });
const fetchDex = (url, revalidate = 120) =>
  fetch(url, { headers, signal: AbortSignal.timeout(10000), next: { revalidate } });
const allowedImageHost = (host) => host === "uploads.mangadex.org" || host.endsWith(".mangadex.network") || host === "mangadex.network";
// MangaDex accepts any string as translatedLanguage; whitelist the ones the
// UI offers so junk values cannot be forwarded upstream.
const ALLOWED_LANGUAGES = new Set(["id", "en"]);

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");
  try {
    if (action === "image") {
      const raw = searchParams.get("url");
      if (!raw) return new Response("Missing image URL", { status: 400 });
      const target = new URL(raw);
      if (target.protocol !== "https:" || !allowedImageHost(target.hostname)) return new Response("Image host not allowed", { status: 403 });
      const upstream = await fetch(target, { headers, signal: AbortSignal.timeout(15000), next: { revalidate: 3600 } });
      if (!upstream.ok) return new Response("Image unavailable", { status: 502 });
      const tooLarge = rejectOversized(upstream);
      if (tooLarge) return tooLarge;
      const type = imageContentType(upstream.headers.get("content-type"));
      if (!type) return new Response("Upstream did not return an image", { status: 415 });
      return new Response(limitStream(upstream.body, MAX_IMAGE_BYTES), {
        headers: imageProxyHeaders(type, "public, max-age=86400, stale-while-revalidate=604800")
      });
    }

    if (action === "search") {
      const title = (searchParams.get("title") || "").trim();
      const params = new URLSearchParams({ limit: "24" });
      if (title) { params.set("title", title); params.set("order[relevance]", "desc"); }
      else params.set("order[followedCount]", "desc");
      params.append("includes[]", "cover_art");
      params.append("contentRating[]", "safe");
      const response = await fetchDex(`${API}/manga?${params}`);
      if (!response.ok) return json({ error: "MangaDex sedang tidak bisa dihubungi." }, 502);
      const payload = await response.json();
      const data = (payload.data || []).map((manga) => {
        const cover = manga.relationships?.find((r) => r.type === "cover_art")?.attributes?.fileName;
        return { id: manga.id, title: manga.attributes?.title?.en || Object.values(manga.attributes?.title || {})[0] || "Untitled", description: manga.attributes?.description?.en || Object.values(manga.attributes?.description || {})[0] || "", status: manga.attributes?.status || "", year: manga.attributes?.year || "", cover: cover ? `https://uploads.mangadex.org/covers/${manga.id}/${cover}.256.jpg` : null };
      });
      return json({ data });
    }

    if (action === "chapters") {
      const id = searchParams.get("id");
      const rawLanguage = searchParams.get("lang") || "id";
      const language = ALLOWED_LANGUAGES.has(rawLanguage) ? rawLanguage : "id";
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "ID manga tidak valid." }, 400);
      const params = new URLSearchParams({ limit: "100", "order[chapter]": "asc" });
      params.append("translatedLanguage[]", language);
      params.append("includes[]", "scanlation_group");
      const response = await fetchDex(`${API}/manga/${id}/feed?${params}`);
      if (!response.ok) return json({ error: "Daftar chapter gagal dimuat." }, 502);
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
      const response = await fetchDex(`${API}/at-home/server/${id}`, 60);
      if (!response.ok) return json({ error: "Halaman chapter tidak tersedia dari MangaDex." }, 502);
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

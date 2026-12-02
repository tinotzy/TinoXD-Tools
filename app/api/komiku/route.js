const API = "https://komiku-rest-api.vercel.app";
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=180" }
});

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action") || "latest";
  try {
    if (action === "image") {
      const raw = searchParams.get("url") || "";
      let imageUrl;
      try { imageUrl = new URL(raw); } catch { return json({ error: "URL gambar tidak valid." }, 400); }
      const host = imageUrl.hostname.toLowerCase();
      if (imageUrl.protocol !== "https:" || !(host === "komiku.org" || host.endsWith(".komiku.org") || host === "komiku.to" || host.endsWith(".komiku.to") || host === "komiku.id" || host.endsWith(".komiku.id") || host === "komiku.co.id" || host.endsWith(".komiku.co.id"))) {
        return json({ error: "Sumber gambar tidak diizinkan." }, 400);
      }
      const upstream = await fetch(`${API}/image-proxy?url=${encodeURIComponent(imageUrl.toString())}`, { headers: { "Accept": "image/avif,image/webp,image/*,*/*" }, next: { revalidate: 3600 } });
      if (!upstream.ok) return json({ error: "Gambar tidak dapat dimuat dari sumber." }, 502);
      return new Response(await upstream.arrayBuffer(), { status: 200, headers: { "Content-Type": upstream.headers.get("content-type") || "image/jpeg", "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
    }

    let path = "";
    if (action === "latest") path = "/terbaru";
    else if (action === "library") path = "/pustaka";
    else if (action === "popular") path = "/komik-populer";
    else if (["manga", "manhwa", "manhua"].includes(action)) path = "/komik-populer/" + action;
    else if (action === "search") {
      const q = (searchParams.get("q") || "").trim().slice(0, 100);
      if (!q) return json({ data: [] });
      path = `/search?q=${encodeURIComponent(q)}`;
    } else if (action === "detail") {
      const slug = searchParams.get("slug") || "";
      if (!/^[a-z0-9-]+$/i.test(slug)) return json({ error: "Slug komik tidak valid." }, 400);
      path = `/detail-komik/${encodeURIComponent(slug)}`;
    } else if (action === "chapter") {
      const slug = searchParams.get("slug") || "";
      const chapter = searchParams.get("chapter") || "";
      if (!/^[a-z0-9-]+$/i.test(slug) || !/^[a-z0-9.-]+$/i.test(chapter)) return json({ error: "Chapter tidak valid." }, 400);
      path = `/baca-chapter/${encodeURIComponent(slug)}/${encodeURIComponent(chapter)}`;
    } else return json({ error: "Aksi tidak dikenal." }, 400);

    const response = await fetch(`${API}${path}`, {
      headers: { "Accept": "application/json", "User-Agent": "TinoXD-Tools/1.0" },
      next: { revalidate: 60 }
    });
    if (!response.ok) return json({ error: "Layanan Komiku sedang tidak tersedia. Coba lagi nanti." }, 502);
    const data = await response.json();
    if (data?.status === false || data?.status === "ERROR") return json({ error: data.message || "Layanan Komiku sedang tidak tersedia." }, 502);
    return json(data);
  } catch {
    return json({ error: "Gagal menghubungi layanan Komiku. Coba lagi sebentar." }, 502);
  }
}

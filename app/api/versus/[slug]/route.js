import characters from "../../../lib/characters.index";

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": status === 200 ? "public, s-maxage=300, stale-while-revalidate=600" : "no-store" },
  });

export async function GET(_req, { params }) {
  const { slug } = await params;
  const character = characters.find((c) => c.slug === slug);
  if (!character) return json({ ok: false, error: "Karakter tidak ditemukan." }, 404);
  return json({ ok: true, character });
}

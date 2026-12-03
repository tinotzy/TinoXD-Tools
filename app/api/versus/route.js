import characters from "../../lib/characters.index";

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": status === 200 ? "public, s-maxage=300, stale-while-revalidate=600" : "no-store" },
  });

function summarize(c) {
  const feats = Array.isArray(c.feats) ? c.feats : [];
  return {
    slug: c.slug,
    name: c.name,
    universe: c.universe,
    media: c.media,
    version: c.version,
    isDemo: !!c.isDemo,
    featCount: feats.length,
    abilityCount: Array.isArray(c.abilities) ? c.abilities.length : 0,
    verifiedCount: feats.filter((f) => f.status === "verified-canon").length,
  };
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").toLowerCase().slice(0, 80);
  const media = searchParams.get("media") || "";
  let list = characters.map(summarize);
  if (media) list = list.filter((c) => c.media === media);
  if (q) list = list.filter((c) => `${c.name} ${c.universe} ${c.version}`.toLowerCase().includes(q));
  return json({ ok: true, total: list.length, characters: list });
}

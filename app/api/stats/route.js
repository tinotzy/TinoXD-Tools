const NS = "tinoxd-tools";
const BASE = "https://abacus.jasoncameron.dev";

async function abacus(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${BASE}${path}`, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.value === "number" ? data.value : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const [visits, uses] = await Promise.all([
    abacus(`/get/${NS}/visits`),
    abacus(`/get/${NS}/uses`),
  ]);
  if (visits === null && uses === null) {
    return Response.json({ ok: false, error: "Statistik global sedang tidak tersedia." });
  }
  return Response.json(
    { ok: true, visits: visits ?? 0, uses: uses ?? 0 },
    { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } }
  );
}

export async function POST(req) {
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  const type = body?.type;
  if (type !== "visit" && type !== "use") {
    return Response.json({ ok: false, error: "invalid type" }, { status: 400 });
  }
  const key = type === "visit" ? "visits" : "uses";
  const value = await abacus(`/hit/${NS}/${key}`);
  return Response.json(value === null ? { ok: false } : { ok: true, value });
}

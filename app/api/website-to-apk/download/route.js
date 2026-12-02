import { NextResponse } from "next/server";
import { unzipSync } from "fflate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return NextResponse.json({ error: "Layanan build belum dikonfigurasi." }, { status: 503 });
  const runId = new URL(request.url).searchParams.get("runId") || "";
  if (!/^\d{1,20}$/.test(runId)) return NextResponse.json({ error: "ID build tidak valid." }, { status: 400 });

  const headers = {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "TinoXD-Tools-WebsiteToAPK",
  };
  const repo = "tinotzy/TinoXD-Tools";
  const runResponse = await fetch("https://api.github.com/repos/" + repo + "/actions/runs/" + runId, { headers, cache: "no-store" });
  if (!runResponse.ok) return NextResponse.json({ error: "Build tidak ditemukan." }, { status: 404 });
  const run = await runResponse.json();
  if (run.status !== "completed" || run.conclusion !== "success") {
    return NextResponse.json({ error: "APK belum selesai dibuat." }, { status: 409 });
  }

  const artifactsResponse = await fetch("https://api.github.com/repos/" + repo + "/actions/runs/" + runId + "/artifacts", { headers, cache: "no-store" });
  if (!artifactsResponse.ok) return NextResponse.json({ error: "File APK belum tersedia." }, { status: 404 });
  const data = await artifactsResponse.json();
  const artifact = (data.artifacts || []).find((item) => item.name.startsWith("website-apk-") && !item.expired);
  if (!artifact) return NextResponse.json({ error: "File APK tidak ditemukan atau sudah kedaluwarsa." }, { status: 404 });

  const archiveResponse = await fetch("https://api.github.com/repos/" + repo + "/actions/artifacts/" + artifact.id + "/zip", {
    headers, redirect: "manual", cache: "no-store",
  });
  const location = archiveResponse.headers.get("location");
  if (!location || !location.startsWith("https://")) return NextResponse.json({ error: "Tautan unduhan tidak tersedia." }, { status: 502 });

  const archive = await fetch(location, { cache: "no-store" });
  if (!archive.ok) return NextResponse.json({ error: "Arsip APK gagal diunduh." }, { status: 502 });
  const bytes = new Uint8Array(await archive.arrayBuffer());
  if (bytes.byteLength > 50 * 1024 * 1024) return NextResponse.json({ error: "Ukuran APK melebihi batas unduhan." }, { status: 413 });

  let files;
  try { files = unzipSync(bytes); } catch {
    return NextResponse.json({ error: "Arsip hasil build tidak valid." }, { status: 502 });
  }
  const apkEntry = Object.entries(files).find(([name]) => name.endsWith("/app-debug.apk") || name === "app-debug.apk");
  if (!apkEntry) return NextResponse.json({ error: "File APK tidak ditemukan di dalam hasil build." }, { status: 404 });

  const apk = apkEntry[1];
  return new Response(apk, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="website-app.apk"',
      "Content-Length": String(apk.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import { NextResponse } from "next/server";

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

  const download = await fetch("https://api.github.com/repos/" + repo + "/actions/artifacts/" + artifact.id + "/zip", {
    headers, redirect: "manual", cache: "no-store",
  });
  const location = download.headers.get("location");
  if (!location || !location.startsWith("https://")) return NextResponse.json({ error: "Tautan unduhan tidak tersedia." }, { status: 502 });
  return NextResponse.redirect(location, 302);
}

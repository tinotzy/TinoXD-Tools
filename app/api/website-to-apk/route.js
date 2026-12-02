import { NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OWNER = "tinotzy";
const REPO = "TinoXD-Tools";
const WORKFLOW = "website-to-apk.yml";
const API = "https://api.github.com";
const requests = new Map();

function headers(token) {
  return {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "TinoXD-Tools-WebsiteToAPK",
  };
}

function privateAddress(address) {
  const value = address.toLowerCase().split("%")[0];
  if (isIP(value) === 4) {
    const p = value.split(".").map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      p[0] >= 224;
  }
  if (isIP(value) === 6) {
    if (value === "::" || value === "::1" || value.startsWith("::ffff:")) return true;
    return !/^[23]/.test(value);
  }
  return true;
}

async function validatePublicHttps(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Masukkan URL website yang valid."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new Error("Gunakan URL publik HTTPS tanpa kredensial atau port khusus.");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host.includes(".") || host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Alamat website lokal tidak diizinkan.");
  }
  if (isIP(host)) {
    if (privateAddress(host)) throw new Error("Alamat IP privat tidak diizinkan.");
  } else {
    let records;
    try { records = await lookup(host, { all: true, verbatim: true }); }
    catch { throw new Error("Domain tidak dapat ditemukan. Periksa kembali URL website."); }
    if (!records.length || records.some((record) => privateAddress(record.address))) {
      throw new Error("Domain lokal atau alamat jaringan privat tidak diizinkan.");
    }
  }
  url.hash = "";
  return url.toString();
}

function clientKey(request) {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0].trim() || "unknown";
}

export async function POST(request) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return NextResponse.json({ error: "Layanan build belum dikonfigurasi. Admin perlu mengatur GITHUB_TOKEN di Vercel." }, { status: 503 });

  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) {
    return NextResponse.json({ error: "Permintaan lintas situs ditolak." }, { status: 403 });
  }

  const now = Date.now();
  const key = clientKey(request);
  const recent = (requests.get(key) || []).filter((time) => now - time < 60 * 60 * 1000);
  if (recent.length >= 2) return NextResponse.json({ error: "Batas sementara tercapai. Coba lagi satu jam kemudian." }, { status: 429 });

  let body;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Data permintaan tidak valid." }, { status: 400 });
  }
  const appName = String(body.appName || "").trim();
  const requestId = String(body.requestId || "").trim();
  const appId = String(body.appId || "").trim();
  if (appName.length < 2 || appName.length > 30 || !/^[\p{L}\p{N} ._-]+$/u.test(appName)) {
    return NextResponse.json({ error: "Nama aplikasi harus 2–30 karakter." }, { status: 400 });
  }
  if (!/^[a-f0-9-]{36}$/.test(requestId) || !/^com\.tinoxd\.webapp\.[a-f0-9]{8}$/.test(appId)) {
    return NextResponse.json({ error: "Identitas build tidak valid." }, { status: 400 });
  }

  let siteUrl;
  try { siteUrl = await validatePublicHttps(String(body.siteUrl || "").trim()); }
  catch (error) { return NextResponse.json({ error: error.message }, { status: 400 }); }

  const activeResponse = await fetch(API + "/repos/" + OWNER + "/" + REPO + "/actions/workflows/" + WORKFLOW + "/runs?per_page=20", {
    headers: headers(token), cache: "no-store",
  });
  if (activeResponse.ok) {
    const active = await activeResponse.json();
    if ((active.workflow_runs || []).filter((run) => ["queued", "in_progress"].includes(run.status)).length >= 2) {
      return NextResponse.json({ error: "Antrean build sedang penuh. Tunggu build lain selesai." }, { status: 429 });
    }
  }

  const dispatch = await fetch(API + "/repos/" + OWNER + "/" + REPO + "/actions/workflows/" + WORKFLOW + "/dispatches", {
    method: "POST",
    headers: { ...headers(token), "Content-Type": "application/json" },
    body: JSON.stringify({ ref: "main", inputs: { site_url: siteUrl, app_name: appName, app_id: appId, request_id: requestId } }),
    cache: "no-store",
  });
  if (!dispatch.ok) {
    const detail = await dispatch.text();
    console.error("Website APK dispatch failed:", dispatch.status, detail.slice(0, 300));
    return NextResponse.json({ error: "Tidak dapat memulai build APK. Periksa izin GitHub Actions pada token admin." }, { status: 502 });
  }
  recent.push(now);
  requests.set(key, recent);
  return NextResponse.json({ accepted: true, requestId }, { status: 202 });
}

export async function GET(request) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return NextResponse.json({ error: "Layanan build belum dikonfigurasi." }, { status: 503 });
  const requestId = new URL(request.url).searchParams.get("requestId") || "";
  if (!/^[a-f0-9-]{36}$/.test(requestId)) return NextResponse.json({ error: "ID build tidak valid." }, { status: 400 });

  const response = await fetch(API + "/repos/" + OWNER + "/" + REPO + "/actions/workflows/" + WORKFLOW + "/runs?event=workflow_dispatch&per_page=30", {
    headers: headers(token), cache: "no-store",
  });
  if (!response.ok) return NextResponse.json({ error: "Status build belum dapat diperiksa." }, { status: 502 });
  const data = await response.json();
  const run = (data.workflow_runs || []).find((item) => String(item.display_title || "").includes(requestId));
  if (!run) return NextResponse.json({ status: "queued", message: "Menunggu antrean build..." });
  if (run.status !== "completed") {
    return NextResponse.json({ status: run.status, message: run.status === "in_progress" ? "APK sedang dibuat..." : "Build masuk antrean..." });
  }
  if (run.conclusion !== "success") {
    return NextResponse.json({ status: "failed", message: "Build gagal. Coba periksa URL website atau ulangi beberapa saat lagi." });
  }
  return NextResponse.json({ status: "success", message: "APK selesai dibuat.", downloadUrl: "/api/website-to-apk/download?runId=" + run.id });
}

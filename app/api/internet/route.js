import { lookup } from "node:dns/promises";
import net from "node:net";

const headers = { "Cache-Control": "no-store" };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const privateIPv4 = (ip) => {
  const p = ip.split(".").map(Number);
  return p.length !== 4 || p[0] === 10 || p[0] === 127 || p[0] === 0 ||
    (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) || p[0] >= 224;
};
const privateIPv6 = (ip) => {
  const value = ip.toLowerCase();
  return value === "::1" || value === "::" || value.startsWith("fe80:") ||
    value.startsWith("fc") || value.startsWith("fd") || value.startsWith("::ffff:127.") ||
    value.startsWith("::ffff:10.") || value.startsWith("::ffff:192.168.");
};
function validPublicAddress(address) {
  const version = net.isIP(address);
  if (version === 4) return !privateIPv4(address);
  if (version === 6) return !privateIPv6(address);
  return false;
}
async function ipLookup() {
  const response = await fetch("https://ipwho.is/", { signal: AbortSignal.timeout(10000), cache: "no-store" });
  if (!response.ok) throw new Error("Layanan IP lookup sedang tidak tersedia.");
  const data = await response.json();
  if (!data.success) throw new Error(data.message || "Tidak dapat mendeteksi IP publik.");
  return {
    ip: data.ip, type: data.type, continent: data.continent, country: data.country,
    region: data.region, city: data.city, latitude: data.latitude, longitude: data.longitude,
    isp: data.connection?.isp, organization: data.connection?.org, timezone: data.timezone?.id
  };
}
async function dnsLookup(input) {
  let host;
  try {
    const candidate = input.trim().includes("://") ? new URL(input.trim()) : new URL("https://" + input.trim());
    host = candidate.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    throw new Error("Masukkan nama domain yang valid, misalnya example.com.");
  }
  if (!host || host.length > 253 || host.includes(" ") || net.isIP(host)) {
    throw new Error("Masukkan nama domain yang valid, misalnya example.com.");
  }
  const types = ["A", "AAAA", "MX", "TXT", "NS", "CNAME"];
  const records = await Promise.all(types.map(async (type) => {
    try {
      const response = await fetch("https://dns.google/resolve?name=" + encodeURIComponent(host) + "&type=" + type, {
        headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(9000), cache: "no-store"
      });
      if (!response.ok) return { type, records: [], error: "DNS query gagal" };
      const data = await response.json();
      return { type, records: (data.Answer || []).map((item) => ({ ttl: item.TTL, value: item.data })) };
    } catch {
      return { type, records: [], error: "Tidak dapat mengambil record" };
    }
  }));
  return { domain: host, records, found: records.reduce((n, item) => n + item.records.length, 0) };
}
async function websiteCheck(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { throw new Error("Masukkan URL lengkap, misalnya https://example.com."); }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Hanya URL HTTP atau HTTPS yang didukung.");
  if (url.username || url.password) throw new Error("URL dengan kredensial tidak diizinkan.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Alamat lokal atau jaringan privat tidak diizinkan.");
  }
  if (net.isIP(host)) {
    if (!validPublicAddress(host)) throw new Error("Alamat IP privat tidak diizinkan.");
  } else {
    let addresses;
    try { addresses = await lookup(host, { all: true, verbatim: true }); }
    catch { throw new Error("Domain tidak dapat ditemukan melalui DNS."); }
    if (!addresses.length || addresses.some((item) => !validPublicAddress(item.address))) {
      throw new Error("Domain mengarah ke alamat privat atau tidak diizinkan.");
    }
  }
  const started = Date.now();
  let response;
  try {
    response = await fetch(url, {
      method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(12000),
      headers: { "User-Agent": "TinoXD-Tools Website Checker/1.0" }, cache: "no-store"
    });
  } catch (error) {
    return { url: url.toString(), reachable: false, responseTimeMs: Date.now() - started, error: error.name === "TimeoutError" ? "Waktu koneksi habis." : "Tidak dapat terhubung ke website." };
  }
  const elapsed = Date.now() - started;
  const status = response.status;
  return {
    url: url.toString(), reachable: status > 0 && status < 500,
    status, statusText: response.statusText || "No status text",
    responseTimeMs: elapsed, contentType: response.headers.get("content-type"),
    server: response.headers.get("server"), checkedAt: new Date().toISOString(),
    note: status >= 300 && status < 400 ? "Website mengarahkan ke alamat lain; redirect tidak diikuti." : undefined
  };
}
export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const action = params.get("action");
  try {
    if (action === "ip") return reply(await ipLookup());
    if (action === "dns") return reply(await dnsLookup(params.get("domain") || ""));
    if (action === "website") return reply(await websiteCheck(params.get("url") || ""));
    return reply({ error: "Aksi tidak dikenal." }, 400);
  } catch (error) {
    return reply({ error: error.message || "Pemeriksaan gagal. Coba lagi." }, 400);
  }
}

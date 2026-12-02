import { lookup } from "node:dns/promises";
import net from "node:net";
import http from "node:http";
import https from "node:https";

const headers = { "Cache-Control": "no-store" };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const privateIPv4 = (ip) => {
  const p = ip.split(".").map(Number);
  if (p.length !== 4) return true;
  return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
    (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
    (p[0] === 169 && p[1] === 254) ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 0 && p[2] === 0) ||
    (p[0] === 192 && p[1] === 168) ||
    (p[0] === 198 && (p[1] === 18 || p[1] === 19));
};
const privateIPv6 = (ip) => {
  const value = ip.toLowerCase();
  if (value.startsWith("::ffff:") || value === "::" || value === "::1" ||
      value.startsWith("fc") || value.startsWith("fd") ||
      value.startsWith("fe8") || value.startsWith("fe9") ||
      value.startsWith("fea") || value.startsWith("feb") ||
      value.startsWith("ff") || value.startsWith("2001:db8:") ||
      value.startsWith("2001:0:") || value.startsWith("2002:")) return true;
  return !(value.startsWith("2") || value.startsWith("3"));
};
function validPublicAddress(address) {
  const version = net.isIP(address);
  if (version === 4) return !privateIPv4(address);
  if (version === 6) return !privateIPv6(address);
  return false;
}
async function resolvePublicHost(host) {
  const normalized = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  if (net.isIP(normalized)) {
    if (!validPublicAddress(normalized)) throw new Error("Alamat IP privat atau khusus tidak diizinkan.");
    return [{ address: normalized, family: net.isIP(normalized) }];
  }
  if (normalized === "localhost" || normalized.endsWith(".localhost") ||
      normalized.endsWith(".local") || normalized.endsWith(".internal")) {
    throw new Error("Alamat lokal atau jaringan privat tidak diizinkan.");
  }
  let addresses;
  try { addresses = await lookup(normalized, { all: true, verbatim: true }); }
  catch { throw new Error("Domain tidak dapat ditemukan melalui DNS."); }
  if (!addresses.length || addresses.some((item) => !validPublicAddress(item.address))) {
    throw new Error("Domain mengarah ke alamat privat atau tidak diizinkan.");
  }
  return addresses;
}
function pinnedHeadRequest(url, address) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const hostname = url.hostname.startsWith("[") && url.hostname.endsWith("]") ? url.hostname.slice(1, -1) : url.hostname;
    const req = transport.request({
      protocol: url.protocol, hostname,
      port: url.port || (url.protocol === "https:" ? 443 : 80),
      path: url.pathname + url.search, method: "HEAD",
      headers: { "User-Agent": "TinoXD-Tools Website Checker/1.0" },
      lookup: (_host, _options, callback) => callback(null, address.address, address.family),
      servername: net.isIP(hostname) ? undefined : hostname,
      timeout: 12000
    }, (res) => {
      const result = { status: res.statusCode || 0, statusText: res.statusMessage || "No status text",
        contentType: res.headers["content-type"] || null, server: res.headers.server || null };
      res.destroy(); resolve(result);
    });
    req.on("timeout", () => req.destroy(new Error("Waktu koneksi habis.")));
    req.on("error", reject);
    req.end();
  });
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
  if (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))) {
    throw new Error("Port khusus tidak diizinkan demi keamanan.");
  }
  const addresses = await resolvePublicHost(url.hostname);
  const started = Date.now();
  try {
    const result = await pinnedHeadRequest(url, addresses[0]);
    const status = result.status;
    return { url: url.toString(), reachable: status > 0 && status < 500,
      status, statusText: result.statusText, responseTimeMs: Date.now() - started,
      contentType: result.contentType, server: result.server, checkedAt: new Date().toISOString(),
      note: status >= 300 && status < 400 ? "Website mengarahkan ke alamat lain; redirect tidak diikuti." : undefined };
  } catch (error) {
    return { url: url.toString(), reachable: false, responseTimeMs: Date.now() - started,
      error: error.message === "Waktu koneksi habis." ? error.message : "Tidak dapat terhubung ke website." };
  }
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

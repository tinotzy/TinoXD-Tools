import dns from "node:dns/promises";
import net from "node:net";
import http from "node:http";
import https from "node:https";

const headers = { "Cache-Control": "no-store" };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const MAX_REDIRECTS = 6;
const TIMEOUT_MS = 10000;

function isPublicIp(address) {
  const family = net.isIP(address);
  if (family === 4) {
    const p = address.split(".").map(Number);
    return !(p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 0 && p[2] === 0) ||
      (p[0] === 192 && p[1] === 168) ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19)));
  }
  if (family === 6) {
    const value = address.toLowerCase();
    if (value === "::" || value === "::1" || value.startsWith("::ffff:") ||
        value.startsWith("fe8") || value.startsWith("fe9") ||
        value.startsWith("fea") || value.startsWith("feb") ||
        value.startsWith("fc") || value.startsWith("fd") ||
        value.startsWith("ff") || value.startsWith("2001:db8:") ||
        value.startsWith("2001:0:") || value.startsWith("2002:")) return false;
    return value.startsWith("2") || value.startsWith("3");
  }
  return false;
}

async function resolvePublicHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || host.endsWith(".test")) {
    throw new Error("Alamat lokal atau jaringan privat tidak diizinkan.");
  }
  if (net.isIP(host)) {
    if (!isPublicIp(host)) throw new Error("Alamat IP privat tidak diizinkan.");
    return [{ address: host, family: net.isIP(host) }];
  }
  let addresses;
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error("Domain tidak dapat ditemukan melalui DNS.");
  }
  if (!addresses.length || addresses.some((item) => !isPublicIp(item.address))) {
    throw new Error("Domain mengarah ke alamat privat atau tidak diizinkan.");
  }
  return addresses;
}

function requestHeaders(url, address) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const family = address.family;
    const options = {
      protocol: url.protocol,
      hostname: url.hostname,
      port: url.port || (url.protocol === "https:" ? 443 : 80),
      path: url.pathname + url.search,
      method: "GET",
      headers: {
        "User-Agent": "TinoXD-Tools Redirect Checker/1.0",
        "Range": "bytes=0-0",
        "Accept": "*/*"
      },
      lookup: (_hostname, _options, callback) => callback(null, address.address, family),
      servername: url.protocol === "https:" ? url.hostname : undefined,
      timeout: TIMEOUT_MS
    };
    const req = transport.request(options, (res) => {
      const result = {
        status: res.statusCode || 0,
        statusText: res.statusMessage || "",
        location: res.headers.location || null,
        contentType: res.headers["content-type"] || null
      };
      res.destroy();
      resolve(result);
    });
    req.on("timeout", () => req.destroy(new Error("Koneksi melewati batas waktu.")));
    req.on("error", reject);
    req.end();
  });
}

async function inspectRedirects(rawUrl) {
  let current;
  try { current = new URL(rawUrl); }
  catch { throw new Error("Masukkan URL lengkap, misalnya https://example.com/link."); }
  const history = [];
  const seen = new Set();

  for (let step = 0; step <= MAX_REDIRECTS; step += 1) {
    if (!["http:", "https:"].includes(current.protocol)) {
      throw new Error("Redirect menuju protokol selain HTTP/HTTPS diblokir.");
    }
    if (current.username || current.password) {
      throw new Error("URL yang mengandung username atau password tidak diizinkan.");
    }
    if (current.port && !((current.protocol === "http:" && current.port === "80") ||
      (current.protocol === "https:" && current.port === "443"))) {
      throw new Error("Port khusus tidak diizinkan demi keamanan.");
    }
    const normalized = current.toString();
    if (seen.has(normalized)) {
      return { originalUrl: rawUrl, finalUrl: normalized, redirects: history, redirectCount: history.length, completed: false, note: "Redirect loop terdeteksi." };
    }
    seen.add(normalized);

    const addresses = await resolvePublicHost(current.hostname);
    let result;
    try {
      result = await requestHeaders(current, addresses[0]);
    } catch (error) {
      if (history.length) {
        return { originalUrl: rawUrl, finalUrl: normalized, redirects: history, redirectCount: history.length, completed: false, note: error.message || "Koneksi ke tujuan gagal." };
      }
      throw new Error(error.message || "Tidak dapat terhubung ke link tersebut.");
    }

    history.push({
      step: step + 1,
      url: normalized,
      status: result.status,
      statusText: result.statusText,
      location: result.location
    });

    if (![301, 302, 303, 307, 308].includes(result.status) || !result.location) {
      return {
        originalUrl: rawUrl,
        finalUrl: normalized,
        finalStatus: result.status,
        finalStatusText: result.statusText,
        contentType: result.contentType,
        redirects: history,
        redirectCount: Math.max(0, history.length - 1),
        completed: true,
        note: "Hanya redirect HTTP publik yang diperiksa. Halaman perantara berbasis JavaScript, timer, CAPTCHA, atau login tidak dilewati."
      };
    }
    current = new URL(result.location, current);
  }

  return {
    originalUrl: rawUrl,
    finalUrl: current.toString(),
    redirects: history,
    redirectCount: history.length,
    completed: false,
    note: "Batas pemeriksaan redirect tercapai."
  };
}

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  if (params.get("action") !== "redirect") return reply({ error: "Aksi tidak dikenal." }, 400);
  try {
    const rawUrl = params.get("url") || "";
    if (!rawUrl.trim()) throw new Error("Masukkan link yang ingin diperiksa.");
    if (rawUrl.length > 2048) throw new Error("Link terlalu panjang.");
    return reply(await inspectRedirects(rawUrl.trim()));
  } catch (error) {
    return reply({ error: error.message || "Pemeriksaan link gagal." }, 400);
  }
}

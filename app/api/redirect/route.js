import http from "node:http";
import https from "node:https";
import { resolvePublicHost } from "../../lib/ssrf";

const headers = { "Cache-Control": "no-store" };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const MAX_REDIRECTS = 6;
const TIMEOUT_MS = 10000;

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

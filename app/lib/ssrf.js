import { lookup } from "node:dns/promises";
import net from "node:net";

// Shared SSRF guard for /api/internet and /api/redirect.
// Both routes previously carried copy-pasted copies of this logic that
// had already drifted (e.g. `.test` was only blocked in one of them).
// Keep a single implementation here so the two cannot diverge.

function isPrivateIPv4(ip) {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => Number.isNaN(n))) return true;
  return (
    p[0] === 0 ||
    p[0] === 10 ||
    p[0] === 127 ||
    p[0] >= 224 ||
    (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
    (p[0] === 169 && p[1] === 254) ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 0 && p[2] === 0) ||
    (p[0] === 192 && p[1] === 168) ||
    (p[0] === 198 && (p[1] === 18 || p[1] === 19))
  );
}

function isPrivateIPv6(ip) {
  const value = ip.toLowerCase();
  if (
    value.startsWith("::ffff:") ||
    value === "::" ||
    value === "::1" ||
    value.startsWith("fc") ||
    value.startsWith("fd") ||
    value.startsWith("fe8") ||
    value.startsWith("fe9") ||
    value.startsWith("fea") ||
    value.startsWith("feb") ||
    value.startsWith("ff") ||
    value.startsWith("2001:db8:") ||
    value.startsWith("2001:0:") ||
    value.startsWith("2002:")
  ) {
    return true;
  }
  // Only global unicast (2000::/3) is treated as public.
  return !(value.startsWith("2") || value.startsWith("3"));
}

export function isPublicIp(address) {
  const family = net.isIP(address);
  if (family === 4) return !isPrivateIPv4(address);
  if (family === 6) return !isPrivateIPv6(address);
  return false;
}

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".test"];

export async function resolvePublicHost(hostname) {
  const host = String(hostname || "")
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");

  if (!host) throw new Error("Alamat lokal atau jaringan privat tidak diizinkan.");

  if (host === "localhost" || BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    throw new Error("Alamat lokal atau jaringan privat tidak diizinkan.");
  }

  if (net.isIP(host)) {
    if (!isPublicIp(host)) throw new Error("Alamat IP privat tidak diizinkan.");
    return [{ address: host, family: net.isIP(host) }];
  }

  let addresses;
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error("Domain tidak dapat ditemukan melalui DNS.");
  }
  if (!addresses.length || addresses.some((item) => !isPublicIp(item.address))) {
    throw new Error("Domain mengarah ke alamat privat atau tidak diizinkan.");
  }
  return addresses;
}

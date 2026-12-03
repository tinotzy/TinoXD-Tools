"use client";

const KEY = "txd_stats_v1";

function blank() {
  return { visits: 0, uses: 0, firstVisit: null, lastVisit: null, tools: {}, recent: [] };
}

export function readLocal() {
  if (typeof window === "undefined") return blank();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const data = JSON.parse(raw);
    return { ...blank(), ...data, tools: data.tools || {}, recent: Array.isArray(data.recent) ? data.recent : [] };
  } catch {
    return blank();
  }
}

function writeLocal(stats) {
  try { localStorage.setItem(KEY, JSON.stringify(stats)); } catch { /* storage penuh/ditolak */ }
}

function ping(body) {
  try {
    fetch("/api/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch { /* abaikan — statistik tidak boleh mengganggu fitur utama */ }
}

// Dicatat maksimal sekali per sesi tab browser.
export function trackVisit() {
  if (typeof window === "undefined") return;
  let firstInSession = false;
  try {
    if (!sessionStorage.getItem("txd_session")) {
      sessionStorage.setItem("txd_session", "1");
      firstInSession = true;
    }
  } catch { firstInSession = true; }
  const stats = readLocal();
  const now = new Date().toISOString();
  stats.visits += 1;
  if (!stats.firstVisit) stats.firstVisit = now;
  stats.lastVisit = now;
  writeLocal(stats);
  if (firstInSession) ping({ type: "visit" });
}

// Dipanggil setelah sebuah tool berhasil dijalankan.
export function trackUse(tool) {
  if (typeof window === "undefined" || !tool) return;
  const stats = readLocal();
  const now = new Date().toISOString();
  stats.uses += 1;
  stats.tools[tool] = (stats.tools[tool] || 0) + 1;
  stats.recent = [{ tool, at: now }, ...stats.recent].slice(0, 8);
  stats.lastVisit = now;
  writeLocal(stats);
  ping({ type: "use", tool });
}

export function clearLocal() {
  try { localStorage.removeItem(KEY); } catch { /* abaikan */ }
}

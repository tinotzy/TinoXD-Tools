"use client";

import { useEffect, useMemo, useState } from "react";
import { readLocal, clearLocal } from "../lib/stats";

function formatNumber(n) {
  return new Intl.NumberFormat("id-ID").format(n || 0);
}

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  } catch { return "—"; }
}

function timeAgo(iso) {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const menit = Math.floor(diff / 60000);
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  const hari = Math.floor(jam / 24);
  if (hari < 30) return `${hari} hari lalu`;
  return formatDate(iso);
}

export default function Dashboard() {
  const [global, setGlobal] = useState({ loading: true, ok: false, visits: 0, uses: 0 });
  const [local, setLocal] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    setLocal(readLocal());
    fetch("/api/stats")
      .then((r) => r.json())
      .then((d) => setGlobal({ loading: false, ok: !!d.ok, visits: d.visits || 0, uses: d.uses || 0 }))
      .catch(() => setGlobal({ loading: false, ok: false, visits: 0, uses: 0 }));
  }, []);

  const topTools = useMemo(() => {
    if (!local) return [];
    return Object.entries(local.tools).sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [local]);

  const maxUse = topTools.length ? topTools[0][1] : 1;

  function handleReset() {
    if (!confirmReset) { setConfirmReset(true); return; }
    clearLocal();
    setLocal(readLocal());
    setConfirmReset(false);
  }

  return (
    <main className="dash-page">
      <div className="dash-shell">
        <header className="dash-nav">
          <a className="dash-brand" href="/"><span className="dash-mark">T</span><span>TinoXD <b>Tools</b></span></a>
          <a className="dash-back" href="/">← Kembali ke tools</a>
        </header>

        <section className="dash-hero">
          <span className="dash-kicker">DASHBOARD</span>
          <h1>Statistik <span>penggunaan.</span></h1>
          <p>Seberapa sering TinoXD Tools dikunjungi dan dipakai — secara global dan di perangkat kamu.</p>
        </section>

        <section aria-label="Statistik global semua pengunjung">
          <div className="dash-section-head"><h2>Global — semua pengunjung</h2><span>{global.loading ? "Memuat…" : global.ok ? "Live" : "Tidak tersedia"}</span></div>
          <div className="dash-cards">
            <div className="dash-card">
              <span className="dash-card-label">TOTAL KUNJUNGAN</span>
              <strong>{global.loading ? "…" : global.ok ? formatNumber(global.visits) : "—"}</strong>
              <small>kali situs dibuka sejak fitur ini aktif</small>
            </div>
            <div className="dash-card">
              <span className="dash-card-label">TOTAL PENGGUNAAN TOOL</span>
              <strong>{global.loading ? "…" : global.ok ? formatNumber(global.uses) : "—"}</strong>
              <small>kali tool dijalankan oleh semua pengunjung</small>
            </div>
          </div>
          {!global.loading && !global.ok && <p className="dash-note">Statistik global sedang tidak dapat dijangkau. Data perangkat kamu di bawah tetap tersedia.</p>}
        </section>

        <section aria-label="Statistik perangkat ini">
          <div className="dash-section-head"><h2>Perangkat ini</h2><span>Tersimpan lokal di browser kamu</span></div>
          <div className="dash-cards">
            <div className="dash-card">
              <span className="dash-card-label">KUNJUNGAN KAMU</span>
              <strong>{local ? formatNumber(local.visits) : "…"}</strong>
              <small>pertama kali: {local ? formatDate(local.firstVisit) : "—"}</small>
            </div>
            <div className="dash-card">
              <span className="dash-card-label">TOOL KAMU JALANKAN</span>
              <strong>{local ? formatNumber(local.uses) : "…"}</strong>
              <small>terakhir aktif: {local ? timeAgo(local.lastVisit) : "—"}</small>
            </div>
          </div>

          <div className="dash-panel">
            <h3>Tool paling sering kamu pakai</h3>
            {topTools.length === 0 && <p className="dash-empty">Belum ada tool yang dijalankan di perangkat ini. Coba jalankan salah satu tool di halaman utama.</p>}
            {topTools.map(([name, count]) => (
              <div className="dash-bar-row" key={name}>
                <span className="dash-bar-name">{name}</span>
                <span className="dash-bar-track"><span className="dash-bar-fill" style={{ width: `${Math.max(6, (count / maxUse) * 100)}%` }} /></span>
                <span className="dash-bar-count">{formatNumber(count)}×</span>
              </div>
            ))}
          </div>

          <div className="dash-panel">
            <h3>Aktivitas terakhir</h3>
            {(!local || local.recent.length === 0) && <p className="dash-empty">Belum ada aktivitas tercatat.</p>}
            <ul className="dash-recent">
              {local && local.recent.map((r, i) => (
                <li key={i}><span>{r.tool}</span><small>{timeAgo(r.at)}</small></li>
              ))}
            </ul>
          </div>

          <div className="dash-privacy">
            <p className="dash-note">Data “Perangkat ini” hanya tersimpan di browser kamu (localStorage) dan tidak dikirim ke server manapun. Penghitung global bersifat anonim — hanya angka total, tanpa identitas.</p>
            <button className={confirmReset ? "dash-reset confirm" : "dash-reset"} onClick={handleReset}>
              {confirmReset ? "Yakin? Klik lagi untuk menghapus" : "Hapus data perangkat ini"}
            </button>
          </div>
        </section>

        <footer className="dash-footer"><span>© 2026 TinoXD Tools</span><a href="/">Kembali ke beranda</a></footer>
      </div>
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";

export default function WebsiteToApkPage() {
  const [siteUrl, setSiteUrl] = useState("");
  const [appName, setAppName] = useState("");
  const [requestId, setRequestId] = useState("");
  const [status, setStatus] = useState("idle");
  const [message, setMessage] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!requestId || ["success", "failed"].includes(status)) return;
    let active = true;
    const check = async () => {
      try {
        const response = await fetch("/api/website-to-apk?requestId=" + encodeURIComponent(requestId), { cache: "no-store" });
        const data = await response.json();
        if (!active) return;
        if (!response.ok) throw new Error(data.error || "Status build tidak dapat diperiksa.");
        setStatus(data.status || "queued");
        setMessage(data.message || "Memeriksa proses build...");
        if (data.downloadUrl) setDownloadUrl(data.downloadUrl);
      } catch (err) {
        if (active) setMessage(err.message || "Koneksi status terputus. Mencoba kembali...");
      }
    };
    check();
    const timer = setInterval(check, 5000);
    return () => { active = false; clearInterval(timer); };
  }, [requestId, status]);

  async function startBuild(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setDownloadUrl("");
    setMessage("");
    setStatus("queued");
    try {
      let normalized = siteUrl.trim();
      if (!/^https:\/\//i.test(normalized)) normalized = "https://" + normalized;
      const id = crypto.randomUUID();
      const appId = "com.tinoxd.webapp." + id.replace(/-/g, "").slice(0, 8);
      const response = await fetch("/api/website-to-apk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ siteUrl: normalized, appName: appName.trim(), requestId: id, appId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal memulai proses build.");
      setRequestId(id);
      setMessage("Permintaan diterima. Menunggu runner Android...");
    } catch (err) {
      setStatus("failed");
      setError(err.message || "Terjadi kesalahan. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="webapk-page">
      <div className="webapk-wrap">
        <header className="webapk-header">
          <a className="webapk-brand" href="/">TinoXD <b>Tools</b></a>
          <a href="/" className="webapk-back">← Kembali ke tools</a>
        </header>
        <section className="webapk-intro">
          <span className="webapk-eyebrow">APP BUILDER</span>
          <h1>Website to <span>APK.</span></h1>
          <p>Ubah website milikmu menjadi aplikasi Android yang bisa dipasang. Masukkan alamat website dan nama aplikasi, lalu biarkan sistem membangun APK.</p>
        </section>
        <section className="webapk-panel">
          <form onSubmit={startBuild}>
            <label htmlFor="webapk-url">Website URL</label>
            <input id="webapk-url" type="text" inputMode="url" autoCapitalize="none" placeholder="https://example.com" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} required />
            <small>Website harus dapat diakses publik melalui HTTPS.</small>
            <label htmlFor="webapk-name">Nama aplikasi</label>
            <input id="webapk-name" type="text" maxLength={30} pattern="[A-Za-z0-9 ._-]+" title="Gunakan huruf, angka, spasi, titik, tanda hubung, atau garis bawah." placeholder="Contoh: Toko Online Saya" value={appName} onChange={(e) => setAppName(e.target.value)} required />
            <small>Nama ini akan tampil di layar aplikasi Android.</small>
            <button type="submit" disabled={busy || status === "queued" || status === "in_progress"}>
              {busy ? "Memulai..." : "Generate APK"} <span>↗</span>
            </button>
          </form>
          <div className="webapk-notes">
            <div><b>01</b><span>Masukkan website HTTPS</span></div>
            <div><b>02</b><span>APK dibangun otomatis</span></div>
            <div><b>03</b><span>Unduh dan pasang di Android</span></div>
          </div>
        </section>
        {(requestId || error) && <section className="webapk-status" aria-live="polite">
          <div className="webapk-status-head">
            <span className={"webapk-status-dot " + status}></span>
            <b>{error ? "Build tidak dapat dimulai" : status === "success" ? "APK siap diunduh" : status === "failed" ? "Build gagal" : "Proses pembuatan APK"}</b>
          </div>
          <p>{error || message}</p>
          {!error && status !== "success" && status !== "failed" && <div className="webapk-progress"><span /></div>}
          {status === "success" && downloadUrl && <a className="webapk-download" href={downloadUrl}>Unduh APK <span>↓</span></a>}
          {status === "failed" && <button className="webapk-retry" onClick={() => { setStatus("idle"); setRequestId(""); setError(""); }}>Coba lagi</button>}
        </section>}
        <p className="webapk-footnote">APK ini adalah pembungkus WebView. Fitur tertentu seperti notifikasi push, pembayaran native, dan upload file bergantung pada dukungan website dan WebView Android.</p>
        <footer className="webapk-footer">© 2026 TinoXD Tools</footer>
      </div>
    </main>
  );
}

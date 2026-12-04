"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SkeletonCards } from "../components/Skeletons";
import { trackUse } from "../lib/stats";

const HIST_KEY = "txd-novel-history";
const FAV_KEY = "txd-novel-bookmarks";

export default function NovelPage() {
  const [lang, setLang] = useState("id");
  const [tab, setTab] = useState("beranda");
  const [home, setHome] = useState(null);
  const [catalog, setCatalog] = useState({ items: [], page: 1, hasMore: false });
  const [genres, setGenres] = useState([]);
  const [genre, setGenre] = useState("");
  const [status, setStatus] = useState("0");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [detail, setDetail] = useState(null);
  const [chapter, setChapter] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [fontSize, setFontSize] = useState(17);
  const readerRef = useRef(null);

  useEffect(() => {
    trackUse("Novel Library");
    try {
      setHistory(JSON.parse(localStorage.getItem(HIST_KEY) || "[]"));
      setBookmarks(JSON.parse(localStorage.getItem(FAV_KEY) || "[]"));
      const fs = Number(localStorage.getItem("txd-novel-fontsize"));
      if (fs >= 14 && fs <= 24) setFontSize(fs);
    } catch { /* localStorage tidak tersedia */ }
  }, []);

  const api = useCallback(async (params) => {
    const res = await fetch("/api/novel?" + new URLSearchParams(params).toString());
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(data.error || "Gagal memuat.");
    return data;
  }, []);

  const loadHome = useCallback(async (l) => {
    setLoading(true); setError("");
    try { setHome(await api({ action: "home", lang: l })); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [api]);

  const loadCatalog = useCallback(async (l, page, append, g = genre, s = status) => {
    setLoading(true); setError("");
    try {
      const data = await api({ action: "catalog", lang: l, page, genre: g, status: s });
      if (data.genres?.length) setGenres(data.genres);
      setCatalog((prev) => ({
        items: append ? [...prev.items, ...data.data.filter((n) => !prev.items.some((p) => p.contentId === n.contentId))] : data.data,
        page: data.page,
        hasMore: data.hasMore,
      }));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [api, genre, status]);

  // Muat ulang saat bahasa diganti.
  useEffect(() => {
    setHome(null); setCatalog({ items: [], page: 1, hasMore: false }); setGenres([]);
    setResults(null); setDetail(null); setChapter(null); setError("");
    loadHome(lang);
    loadCatalog(lang, 1, false);
  }, [lang, loadHome, loadCatalog]);

  async function doSearch(e) {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;
    setLoading(true); setError(""); setResults(null); setDetail(null); setChapter(null);
    try { setResults(await api({ action: "search", lang, q })); }
    catch (e2) { setError(e2.message); }
    finally { setLoading(false); }
  }

  async function openDetail(item) {
    setDetail(null); setChapter(null); setLoading(true); setError("");
    try {
      const data = await api({ action: "detail", lang: item.lang || lang, cid: item.contentId, slug: item.slug || "" });
      setDetail({ ...data.data, cover: data.data.cover || item.cover });
      window.scrollTo({ top: 0 });
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function openChapter(contentId, episodeId, meta) {
    setLoading(true); setError("");
    try {
      const data = await api({ action: "chapter", lang, cid: contentId, eid: episodeId });
      setChapter(data.data);
      window.scrollTo({ top: 0 });
      const base = meta || detail;
      if (base) {
        const entry = {
          contentId, slug: base.slug || detail?.slug || null, title: base.title, cover: base.cover || detail?.cover || null,
          lang, episodeId, episodeNumber: (detail?.episodes || []).find((x) => x.episodeId === episodeId)?.number || null,
          at: Date.now(),
        };
        setHistory((prev) => {
          const next = [entry, ...prev.filter((h) => h.contentId !== contentId)].slice(0, 20);
          try { localStorage.setItem(HIST_KEY, JSON.stringify(next)); } catch {}
          return next;
        });
      }
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  function toggleBookmark() {
    if (!detail) return;
    const entry = { contentId: detail.contentId, slug: detail.slug, title: detail.title, cover: detail.cover, lang };
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.contentId === detail.contentId);
      const next = exists ? prev.filter((b) => b.contentId !== detail.contentId) : [entry, ...prev].slice(0, 40);
      try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  function changeFont(delta) {
    setFontSize((f) => {
      const next = Math.min(24, Math.max(14, f + delta));
      try { localStorage.setItem("txd-novel-fontsize", String(next)); } catch {}
      return next;
    });
  }

  const bookmarked = detail && bookmarks.some((b) => b.contentId === detail.contentId);

  const card = (item, key) => (
    <button key={key || item.contentId} className="manga-card" onClick={() => openDetail(item)}>
      <div className="manga-cover">{item.cover ? <img src={item.cover} alt={item.title} loading="lazy" /> : <span>📖</span>}</div>
      <div className="manga-meta">
        <strong>{item.title}</strong>
        <small>{item.tags?.slice(0, 3).join(" · ") || "Novel"}{item.views ? ` · ${item.views} dibaca` : ""}</small>
      </div>
    </button>
  );

  // ── Reader bab ───────────────────────────────────────────────────────────
  if (chapter) {
    return (
      <div className="comic-page">
        <div className="comic-shell">
          <div className="novel-reader-bar">
            <button className="back-home" onClick={() => setChapter(null)}>← Daftar bab</button>
            <div className="novel-reader-tools">
              <button onClick={() => changeFont(-1)} aria-label="Perkecil huruf">A−</button>
              <span>{fontSize}</span>
              <button onClick={() => changeFont(1)} aria-label="Perbesar huruf">A+</button>
            </div>
          </div>
          <article className="novel-read" ref={readerRef} style={{ fontSize }}>
            {detail && <span className="comic-kicker">{detail.title}</span>}
            <h1>{chapter.title}</h1>
            {chapter.subTitle && <p className="novel-subtitle">{chapter.subTitle}</p>}
            {chapter.paragraphs.map((p, i) => <p key={i} className="novel-para">{p}</p>)}
            <div className="reader-controls">
              {chapter.prev
                ? <button onClick={() => openChapter(chapter.prev.contentId, chapter.prev.episodeId)}>← Bab sebelumnya</button>
                : <span />}
              {chapter.next
                ? <button onClick={() => openChapter(chapter.next.contentId, chapter.next.episodeId)}>Bab berikutnya →</button>
                : <button onClick={() => setChapter(null)}>Kembali ke daftar bab</button>}
            </div>
            <p className="novel-note">Konten dari NovelToon — dukung penulis dengan membaca di <a href={chapter.sourceUrl} target="_blank" rel="noreferrer">sumber resmi</a>.</p>
          </article>
        </div>
      </div>
    );
  }

  // ── Detail novel ─────────────────────────────────────────────────────────
  if (detail) {
    return (
      <div className="comic-page">
        <div className="comic-shell">
          <div className="comic-detail">
            <button className="text-back" onClick={() => setDetail(null)}>← Kembali</button>
            <div className="detail-layout">
              <div className="detail-cover">{detail.cover ? <img src={detail.cover} alt={detail.title} /> : <span>📖</span>}</div>
              <div className="detail-info">
                <span className="comic-kicker">{lang === "id" ? "Novel Indonesia" : "English Novel"}</span>
                <h2>{detail.title}</h2>
                <div className="anime-meta">
                  {detail.author && <span>✍️ {detail.author}</span>}
                  {detail.rating && <span>★ {detail.rating}</span>}
                  {detail.views && <span>👁 {detail.views}</span>}
                  {detail.episodeCount && <span>{detail.episodeCount} bab</span>}
                </div>
                {detail.tags?.length > 0 && <div className="anime-genres">{detail.tags.map((t) => <span key={t}>{t}</span>)}</div>}
                {detail.synopsis && <p>{detail.synopsis}</p>}
                <div className="detail-actions">
                  <button onClick={toggleBookmark}>{bookmarked ? "★ Tersimpan" : "☆ Simpan"}</button>
                  {detail.episodes.length > 0 && <button onClick={() => openChapter(detail.contentId, detail.episodes[0].episodeId)}>Baca bab 1</button>}
                  {detail.episodes.length > 0 && (
                    <button onClick={() => openChapter(detail.contentId, detail.episodes[detail.episodes.length - 1].episodeId)}>Bab terbaru</button>
                  )}
                </div>
              </div>
            </div>
            <div className="comic-section-head">
              <div><h2>Daftar Bab</h2><p>{detail.episodes.length} bab tersedia</p></div>
            </div>
            <div className="chapter-list">
              {detail.episodes.map((ep) => (
                <button key={ep.episodeId} onClick={() => openChapter(ep.contentId, ep.episodeId)}>
                  <span><b>{ep.number}</b> · {ep.title}</span>
                  <small>Baca →</small>
                </button>
              ))}
              {detail.episodes.length === 0 && <div className="comic-state">Daftar bab belum termuat.</div>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Katalog utama ────────────────────────────────────────────────────────
  return (
    <div className="comic-page">
      <div className="comic-shell">
        <nav className="comic-nav">
          <a className="comic-brand" href="/"><span className="comic-logo">📖</span><span>TinoXD <span>Novel</span></span></a>
          <div className="comic-nav-links">
            <div className="novel-lang">
              <button className={lang === "id" ? "active" : ""} onClick={() => setLang("id")}>ID</button>
              <button className={lang === "en" ? "active" : ""} onClick={() => setLang("en")}>EN</button>
            </div>
            <a className="komiku-source-link" href={lang === "id" ? "https://noveltoon.mobi/id" : "https://noveltoon.mobi/en"} target="_blank" rel="noreferrer">Sumber: NovelToon ↗</a>
          </div>
        </nav>

        <header className="comic-hero">
          <span className="comic-kicker">NOVEL LIBRARY</span>
          <h1>Baca <span>Novel</span> Gratis</h1>
          <p>Ribuan novel Indonesia & Inggris dari NovelToon — bab penuh langsung di browser.</p>
        </header>

        <div className="comic-tabs">
          {[["beranda", "Beranda"], ["jelajah", "Jelajah"], ["cari", "Pencarian"], ["riwayat", "Riwayat"], ["favorit", "Favorit"]].map(([id, label]) => (
            <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        {tab === "cari" && (
          <form className="comic-search" onSubmit={doSearch}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={lang === "id" ? "Cari judul novel…" : "Search novel titles…"} />
            <button disabled={loading}>{loading ? "Memuat…" : "Cari"}</button>
          </form>
        )}

        {tab === "jelajah" && (
          <div className="dh-filters">
            <select className="dh-select" value={genre} onChange={(e) => setGenre(e.target.value)}>
              <option value="">Semua genre</option>
              {genres.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <select className="dh-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="0">Terpopuler</option>
              <option value="1">Terbaru</option>
              <option value="2">Tamat</option>
              <option value="3">Baru rilis</option>
            </select>
            <button className="dh-apply" onClick={() => loadCatalog(lang, 1, false)} disabled={loading}>Terapkan</button>
          </div>
        )}

        {error && <div className="comic-error">{error}</div>}

        {tab === "beranda" && (
          <>
            <div className="comic-section-head"><div><h2>{lang === "id" ? "Terpopuler" : "Hot"}</h2><p>{home ? `${home.hot.length} judul` : "memuat…"}</p></div></div>
            {!home && loading && <SkeletonCards count={6} />}
            {home && <div className="manga-grid">{home.hot.map((n) => card(n))}</div>}
            {home && home.hot.length === 0 && <div className="comic-state">Belum ada konten.</div>}
          </>
        )}

        {tab === "jelajah" && (
          <>
            {loading && catalog.items.length === 0 && <SkeletonCards count={12} />}
            <div className="manga-grid">{catalog.items.map((n) => card(n))}</div>
            {!loading && catalog.items.length === 0 && !error && <div className="comic-state">Tidak ada novel untuk filter ini.</div>}
            {catalog.hasMore && (
              <div className="donghua-more">
                <button onClick={() => loadCatalog(lang, catalog.page + 1, true)} disabled={loading}>{loading ? "Memuat…" : "Muat lebih banyak"}</button>
              </div>
            )}
          </>
        )}

        {tab === "cari" && (
          <>
            {loading && <SkeletonCards count={6} />}
            {results && (
              <>
                <div className="comic-section-head"><div><h2>Hasil untuk “{query}”</h2><p>{results.data.length} judul</p></div></div>
                <div className="manga-grid">{results.data.map((n) => card(n))}</div>
                {results.data.length === 0 && <div className="comic-state">Tidak ada hasil. Coba kata kunci lain.</div>}
              </>
            )}
          </>
        )}

        {tab === "riwayat" && (
          <>
            <div className="comic-section-head"><div><h2>Terakhir dibaca</h2><p>{history.length} entri tersimpan di browser</p></div></div>
            <div className="history-list">
              {history.map((h) => (
                <div key={h.contentId} className="history-item">
                  <div><strong>{h.title}</strong><small>{h.episodeNumber ? `Bab ${h.episodeNumber} · ` : ""}{h.lang.toUpperCase()} · {new Date(h.at).toLocaleDateString("id-ID")}</small></div>
                  <button onClick={() => openChapter(h.contentId, h.episodeId, h)}>Lanjutkan</button>
                </div>
              ))}
              {history.length === 0 && <div className="comic-state">Belum ada riwayat baca.</div>}
            </div>
          </>
        )}

        {tab === "favorit" && (
          <>
            <div className="comic-section-head"><div><h2>Novel tersimpan</h2><p>{bookmarks.length} judul</p></div></div>
            <div className="manga-grid">{bookmarks.map((n) => card(n))}</div>
            {bookmarks.length === 0 && <div className="comic-state">Belum ada favorit — buka detail novel lalu tekan “Simpan”.</div>}
          </>
        )}

        <footer className="comic-footer">
          Konten dari <a href="https://noveltoon.mobi" target="_blank" rel="noreferrer">NovelToon</a> — dukung penulis dengan membaca di sumber resmi.
        </footer>
      </div>
    </div>
  );
}

"use client";
import { useEffect, useMemo, useState } from "react";
import { SkeletonCards, SkeletonRows } from "../components/Skeletons";

const proxy = (url) => url ? `/api/comics?action=image&url=${encodeURIComponent(url)}` : "";
const titleOf = (m) => m?.title || "Manga";
const savedKey = "tinotools-comic-bookmarks";
const historyKey = "tinotools-comic-history";

export default function ComicsPage() {
  const [query, setQuery] = useState("");
  const [manga, setManga] = useState([]);
  const [selected, setSelected] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [language, setLanguage] = useState("id");
  const [pages, setPages] = useState([]);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState("library");
  const [bookmarks, setBookmarks] = useState([]);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    try {
      setBookmarks(JSON.parse(localStorage.getItem(savedKey) || "[]"));
      setHistory(JSON.parse(localStorage.getItem(historyKey) || "[]"));
    } catch {}
    search("");
  }, []);

  async function search(term = query) {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/comics?action=search&title=${encodeURIComponent(term)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pencarian gagal.");
      setManga(result.data || []);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function openManga(item) {
    setSelected(item); setView("detail"); setChapters([]); setPages([]); setLoading(true); setError("");
    try {
      const response = await fetch(`/api/comics?action=chapters&id=${item.id}&lang=${language}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chapter gagal dimuat.");
      setChapters(result.data || []);
      if (!result.data?.length) setError(`Belum ada chapter berbahasa ${language === "id" ? "Indonesia" : "Inggris"} yang tersedia untuk judul ini.`);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function openChapter(chapter, index) {
    setLoading(true); setError(""); setPages([]); setChapterIndex(index); setView("reader");
    try {
      const response = await fetch(`/api/comics?action=pages&id=${chapter.id}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Halaman gagal dimuat.");
      setPages(result.pages || []);
      // Keep both keys: `mangaId` for backwards compatibility with history
      // entries already in localStorage, `id` because openManga() reads .id.
      const entry = { id: selected.id, mangaId: selected.id, title: titleOf(selected), cover: selected.cover, chapter: chapter.chapter, chapterId: chapter.id, time: Date.now() };
      const next = [entry, ...history.filter((h) => h.chapterId !== chapter.id)].slice(0, 30);
      setHistory(next); localStorage.setItem(historyKey, JSON.stringify(next));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  function toggleBookmark(item) {
    const exists = bookmarks.some((b) => b.id === item.id);
    const next = exists ? bookmarks.filter((b) => b.id !== item.id) : [{ id: item.id, title: titleOf(item), cover: item.cover }, ...bookmarks];
    setBookmarks(next); localStorage.setItem(savedKey, JSON.stringify(next));
  }

  const isSaved = selected && bookmarks.some((b) => b.id === selected.id);
  const currentChapter = chapters[chapterIndex];
  const filteredHistory = useMemo(() => history.slice(0, 8), [history]);

  return <main className="comic-page"><div className="comic-shell">
    <header className="comic-nav"><a className="comic-brand" href="/"> <span className="comic-logo">T</span> Tino<span>Tools</span></a><div className="comic-nav-links"><a className="back-home" href="/komiku">Komiku</a><a className="back-home" href="/">← Kembali ke tools</a></div></header>
    <section className="comic-hero"><div className="comic-kicker">TINOTOOLS COMIC LIBRARY</div><h1>Find your next <span>story.</span></h1><p>Jelajahi manga dan baca chapter langsung dari katalog MangaDex.</p></section>
    <div className="comic-tabs">
      <button className={view !== "bookmarks" ? "active" : ""} onClick={() => setView("library")}>Discover</button>
      <button className={view === "bookmarks" ? "active" : ""} onClick={() => setView("bookmarks")}>★ Bookmark ({bookmarks.length})</button>
      <button onClick={() => setView("history")}>◷ Riwayat</button>
    </div>

    {view === "library" && <>
      <form className="comic-search" onSubmit={(e) => { e.preventDefault(); search(); }}><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari judul manga..." aria-label="Cari judul manga" /><button disabled={loading}>Cari manga</button></form>
      <div className="comic-section-head"><div><h2>Jelajahi manga</h2><p>{query ? `Hasil pencarian untuk “${query}”` : "Pilihan dari katalog MangaDex"}</p></div><span>{manga.length} judul</span></div>
      {loading && manga.length === 0 && <SkeletonCards count={12} />}
      {error && <div className="comic-error">{error}</div>}
      <div className="manga-grid">{manga.map((item) => <button className="manga-card" key={item.id} onClick={() => openManga(item)}><div className="manga-cover">{item.cover ? <img src={proxy(item.cover)} alt={titleOf(item)} loading="lazy"/> : <span>漫</span>}</div><div className="manga-meta"><strong>{titleOf(item)}</strong><small>{item.status || "Manga"} {item.year ? `· ${item.year}` : ""}</small></div></button>)}</div>
      {filteredHistory.length > 0 && <div className="comic-recent"><h2>Lanjutkan membaca</h2><div className="recent-row">{filteredHistory.map((item) => <button key={item.chapterId} onClick={() => { const mangaId = item.id || item.mangaId; const found = manga.find((m) => m.id === mangaId); openManga(found || { ...item, id: mangaId }); }}><span>{item.title}</span><small>Chapter {item.chapter}</small></button>)}</div></div>}
    </>}

    {view === "bookmarks" && <><div className="comic-section-head"><div><h2>Bookmark kamu</h2><p>Judul yang disimpan di perangkat ini.</p></div></div><div className="manga-grid">{bookmarks.map((item) => <button className="manga-card" key={item.id} onClick={() => openManga(item)}><div className="manga-cover">{item.cover ? <img src={proxy(item.cover)} alt={item.title}/> : <span>漫</span>}</div><div className="manga-meta"><strong>{item.title}</strong><small>Disimpan</small></div></button>)}</div>{!bookmarks.length && <div className="comic-state">Belum ada bookmark. Buka manga lalu tekan tombol Simpan.</div>}</>}

    {view === "history" && <><div className="comic-section-head"><div><h2>Riwayat bacaan</h2><p>Chapter terakhir yang kamu buka.</p></div></div><div className="history-list">{history.map((item) => <div className="history-item" key={item.chapterId}><div><strong>{item.title}</strong><small>Chapter {item.chapter} · {new Date(item.time).toLocaleString("id-ID")}</small></div><button onClick={() => { const mangaId = item.id || item.mangaId; const found = manga.find((m) => m.id === mangaId); openManga(found || { ...item, id: mangaId }); }}>Buka manga</button></div>)}</div>{!history.length && <div className="comic-state">Riwayat masih kosong.</div>}</>}

    {view === "detail" && selected && <section className="comic-detail"><button className="text-back" onClick={() => setView("library")}>← Kembali ke katalog</button><div className="detail-layout"><div className="detail-cover">{selected.cover ? <img src={proxy(selected.cover)} alt={titleOf(selected)}/> : <span>漫</span>}</div><div className="detail-info"><div className="comic-kicker">MANGA DETAILS</div><h2>{titleOf(selected)}</h2><p>{selected.description || "Deskripsi belum tersedia dari katalog."}</p><div className="detail-actions"><button onClick={() => toggleBookmark(selected)}>{isSaved ? "★ Tersimpan" : "☆ Simpan bookmark"}</button><label>Bahasa chapter <select value={language} onChange={(e) => { setLanguage(e.target.value); }}><option value="id">Indonesia</option><option value="en">English</option></select></label></div></div></div><div className="comic-section-head"><div><h2>Daftar chapter</h2><p>Grup penerjemah dicantumkan sebagai atribusi.</p></div><button className="refresh-chapters" onClick={() => openManga(selected)}>Muat ulang</button></div>{loading && <SkeletonRows count={6} />}{error && <div className="comic-error">{error}</div>}<div className="chapter-list">{chapters.map((chapter, index) => <button key={chapter.id} onClick={() => openChapter(chapter, index)}><span><strong>Chapter {chapter.chapter}</strong>{chapter.title ? ` — ${chapter.title}` : ""}<small>{chapter.group} · {chapter.pages} halaman</small></span><b>→</b></button>)}</div></section>}

    {view === "reader" && selected && <section className="reader"><div className="reader-top"><button className="text-back" onClick={() => setView("detail")}>← Daftar chapter</button><div><strong>{titleOf(selected)}</strong><small>Chapter {currentChapter?.chapter || chapterIndex + 1}</small></div><button className="reader-bookmark" onClick={() => toggleBookmark(selected)}>{isSaved ? "★" : "☆"}</button></div>{loading && <div className="comic-state">Memuat halaman...</div>}{error && <div className="comic-error">{error}</div>}{pages.map((src, index) => <img className="reader-page" key={src} src={src} alt={`Halaman ${index + 1}`} loading={index > 2 ? "lazy" : "eager"}/>)}{pages.length > 0 && <div className="reader-controls"><button disabled={chapterIndex <= 0} onClick={() => openChapter(chapters[chapterIndex - 1], chapterIndex - 1)}>← Chapter sebelumnya</button><button disabled={chapterIndex >= chapters.length - 1} onClick={() => openChapter(chapters[chapterIndex + 1], chapterIndex + 1)}>Chapter berikutnya →</button></div>}</section>}

    <footer className="comic-footer">Data katalog dan chapter dari <a href="https://mangadex.org" target="_blank" rel="noreferrer">MangaDex</a>. Hak cipta konten tetap milik pemegang haknya. Kredit grup penerjemah ditampilkan pada daftar chapter.</footer>
  </div></main>;
}

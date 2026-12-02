"use client";

import { useEffect, useState } from "react";
import { SkeletonCards, SkeletonRows } from "../components/Skeletons";

const api = (params) => `/api/komiku?${new URLSearchParams(params)}`;
const slugOf = (item) => item?.slug || item?.mangaSlug || item?.detailUrl?.split("/").filter(Boolean).pop() || item?.apiDetailLink?.split("/").filter(Boolean).pop() || item?.originalLink?.split("/").filter(Boolean).pop() || "";
const imageOf = (item) => item?.thumbnail || item?.cover || item?.image || "";
const chapterNumber = (item) => {
  const value = item?.chapter ?? item?.number ?? item?.chapterNumber ?? item?.title?.match(/(?:chapter|ch)\s*([\d.]+)/i)?.[1] ?? item?.name?.match(/([\d.]+)/)?.[1];
  return value == null ? "" : String(value);
};

export default function KomikuPage() {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState("library");
  const [selected, setSelected] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [chapterData, setChapterData] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { loadLatest(); }, []);

  async function loadLatest() {
    setLoading(true); setError(""); setView("library");
    try {
      const response = await fetch(api({ action: "latest" }));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Katalog gagal dimuat.");
      const list = Array.isArray(result) ? result : result.data || result.results || result.items || [];
      setItems(list);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function search(e) {
    e?.preventDefault();
    if (!query.trim()) return loadLatest();
    setLoading(true); setError(""); setView("library");
    try {
      const response = await fetch(api({ action: "search", q: query.trim() }));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Pencarian gagal.");
      setItems(result.data || result.results || []);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function openComic(item) {
    const slug = slugOf(item);
    if (!slug) { setError("Detail komik tidak tersedia untuk judul ini."); return; }
    setSelected(item); setView("detail"); setChapters([]); setBusy(true); setError("");
    try {
      const response = await fetch(api({ action: "detail", slug }));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Detail gagal dimuat.");
      setSelected({ ...item, ...result, slug });
      setChapters(result.chapters || result.chapterList || []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function openChapter(chapter) {
    const slug = slugOf(selected);
    const number = chapterNumber(chapter);
    if (!slug || !number) { setError("Nomor chapter belum tersedia dari katalog."); return; }
    setBusy(true); setError(""); setChapterData(null); setView("reader");
    try {
      const response = await fetch(api({ action: "chapter", slug, chapter: number }));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chapter gagal dimuat.");
      setChapterData(result);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const images = chapterData?.images || chapterData?.data?.images || [];

  return <main className="comic-page"><div className="comic-shell">
    <header className="comic-nav"><a className="comic-brand" href="/"><span className="comic-logo">T</span> Tino<span>Tools</span></a><div className="comic-nav-links"><a className="back-home" href="/comics">← MangaDex</a><a className="back-home" href="/">Kembali ke tools</a></div></header>
    <section className="comic-hero"><div className="comic-kicker">TINOTOOLS · KOMIKU</div><h1>Explore <span>Komiku.</span></h1><p>Temukan manga, manhwa, dan manhua dari katalog Komiku.</p></section>
    <div className="comic-tabs"><button className={view === "library" ? "active" : ""} onClick={loadLatest}>Terbaru</button><a className="komiku-source-link" href="https://komiku.org/" target="_blank" rel="noreferrer">Situs Komiku ↗</a></div>

    {view === "library" && <>
      <form className="comic-search" onSubmit={search}><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari manga, manhwa, atau manhua..." /><button disabled={loading}>Cari</button></form>
      <div className="comic-section-head"><div><h2>{query ? "Hasil pencarian" : "Komik terbaru"}</h2><p>{query ? `Pencarian untuk “${query}”` : "Pembaruan terbaru dari katalog Komiku"}</p></div><span>{items.length} judul</span></div>
      {loading && items.length === 0 && <SkeletonCards count={12} />}
      {error && <div className="comic-error">{error}</div>}
      {!loading && !error && items.length === 0 && <div className="comic-state">Belum ada hasil. Coba kata kunci lain.</div>}
      <div className="manga-grid">{items.map((item, index) => <button className="manga-card" key={slugOf(item) || index} onClick={() => openComic(item)}><div className="manga-cover">{imageOf(item) ? <img src={imageOf(item)} alt={item.title || "Cover komik"} loading="lazy"/> : <span>漫</span>}</div><div className="manga-meta"><strong>{item.title || "Komik"}</strong><small>{[item.type, item.latestChapterTitle || item.latestChapter, item.updateTime].filter(Boolean).join(" · ") || "Komiku"}</small></div></button>)}</div>
    </>}

    {view === "detail" && selected && <section className="comic-detail"><button className="text-back" onClick={() => setView("library")}>← Kembali ke katalog</button><div className="detail-layout"><div className="detail-cover">{imageOf(selected) ? <img src={imageOf(selected)} alt={selected.title || "Cover komik"}/> : <span>漫</span>}</div><div className="detail-info"><div className="comic-kicker">KOMIKU DETAILS</div><h2>{selected.title || "Detail komik"}</h2><p>{selected.description || selected.sinopsis || "Sinopsis belum tersedia."}</p><div className="detail-actions"><span>{(selected.genres || selected.genre || []).toString()}</span><span>{selected.type || ""}</span></div></div></div><div className="comic-section-head"><div><h2>Daftar chapter</h2><p>Pilih chapter untuk mulai membaca.</p></div></div>{busy && <SkeletonRows count={6}/ >}{error && <div className="comic-error">{error}</div>}<div className="chapter-list">{chapters.map((chapter, index) => <button key={chapter.id || chapter.slug || index} onClick={() => openChapter(chapter)}><span><strong>{chapter.title || `Chapter ${chapterNumber(chapter) || index + 1}`}</strong><small>{chapter.date || chapter.updated || ""}</small></span><b>→</b></button>)}</div>{!busy && !chapters.length && !error && <div className="comic-state">Daftar chapter belum tersedia.</div>}</section>}

    {view === "reader" && <section className="reader"><div className="reader-top"><button className="text-back" onClick={() => setView("detail")}>← Daftar chapter</button><strong>{chapterData?.title || selected?.title || "Komiku Reader"}</strong></div>{busy && <SkeletonRows count={5}/ >}{error && <div className="comic-error">{error}</div>}{images.map((image, index) => { const src = typeof image === "string" ? image : image.src || image.url || image.image; return src ? <img className="reader-page" key={image.id || src || index} src={src} alt={image.alt || `Halaman ${index + 1}`} loading={index > 2 ? "lazy" : "eager"}/> : null; })}{!busy && !error && !images.length && <div className="comic-state">Gambar chapter tidak tersedia.</div>}</section>}

    <footer className="comic-footer">Katalog melalui API komunitas pihak ketiga yang mengambil data publik Komiku. Konten dan hak cipta tetap milik pemegang haknya. Hormati ketentuan penggunaan <a href="https://komiku.org/tos/" target="_blank" rel="noreferrer">Komiku</a>.</footer>
  </div></main>;
}

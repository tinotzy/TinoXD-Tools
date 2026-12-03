"use client";

import { useEffect, useState } from "react";
import { SkeletonCards, SkeletonRows } from "../components/Skeletons";

const api = (params) => "/api/komiku?" + new URLSearchParams(params).toString();
const titleOf = (item) => item?.title || item?.name || "Komik tanpa judul";
const slugOf = (item) => item?.slug || item?.mangaSlug || item?.href?.split("/").filter(Boolean).pop() || item?.detailUrl?.split("/").filter(Boolean).pop() || item?.apiDetailLink?.split("/").filter(Boolean).pop() || item?.originalLink?.split("/").filter(Boolean).pop() || "";
const imageOf = (item) => item?.thumbnail || item?.cover || item?.image || item?.poster || "";
const imageProxy = (url) => url ? "/api/komiku?action=image&url=" + encodeURIComponent(url) : "";
const categories = [
  { id: "latest", label: "Terbaru" },
  { id: "popular", label: "Populer" },
  { id: "manga", label: "Manga" },
  { id: "manhwa", label: "Manhwa" },
  { id: "manhua", label: "Manhua" },
  { id: "library", label: "Pustaka" }
];

export default function KomikuPage() {
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState("latest");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState("library");
  const [selected, setSelected] = useState(null);
  const [chapters, setChapters] = useState([]);
  const [pages, setPages] = useState([]);
  const [activeChapter, setActiveChapter] = useState(null);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [busy, setBusy] = useState(false);

  async function request(params) {
    const response = await fetch(api(params));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Layanan Komiku gagal dimuat.");
    return data;
  }

  function normalizeList(data, key) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.results)) return data.results;
    if (Array.isArray(data?.items)) return data.items;
    if (Array.isArray(data?.[key]?.items)) return data[key].items;
    if (key === "popular") return ["manga", "manhwa", "manhua"].flatMap((type) => data?.[type]?.items || []);
    if (key === "library" && Array.isArray(data?.pustaka)) return data.pustaka;
    return [];
  }

  async function loadCategory(next = category) {
    setCategory(next); setView("library"); setSelected(null); setQuery("");
    setLoading(true); setError(""); setItems([]);
    try {
      const data = await request({ action: next });
      const list = normalizeList(data, next);
      setItems(list);
      if (!list.length) setError("Belum ada daftar komik yang dikirim oleh sumber untuk kategori ini. Coba kategori lain.");
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadCategory("latest"); }, []);

  async function searchKomik(event) {
    event?.preventDefault();
    if (!query.trim()) return loadCategory("latest");
    setLoading(true); setError(""); setView("library"); setItems([]);
    try {
      const data = await request({ action: "search", q: query.trim() });
      const list = normalizeList(data, "search");
      setItems(list);
      if (!list.length) setError("Komik tidak ditemukan. Coba kata kunci lain.");
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function openDetail(item) {
    const slug = slugOf(item);
    if (!slug) { setError("Detail komik tidak memiliki slug yang valid dari sumber."); return; }
    setLoading(true); setError(""); setSelected(item); setView("detail"); setChapters([]); setPages([]);
    try {
      const data = await request({ action: "detail", slug });
      const detail = data?.data || data?.result || data;
      setSelected({ ...item, ...detail, title: detail?.title || titleOf(item), thumbnail: detail?.thumbnail || imageOf(item), slug });
      const list = detail?.chapters || detail?.chapterList || detail?.data?.chapters || [];
      setChapters(Array.isArray(list) ? list : []);
      if (!list.length) setError("Daftar chapter belum tersedia untuk judul ini.");
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function openChapter(chapter, index = chapters.indexOf(chapter)) {
    const slug = selected?.slug || slugOf(selected);
    const link = chapter?.apiLink || chapter?.url || chapter?.href || "";
    const linkedNumber = link.split("/").filter(Boolean).pop();
    const number = chapter?.chapterNumber ?? chapter?.chapter ?? chapter?.number ?? chapter?.title?.match(/[0-9]+(?:[.][0-9]+)?/)?.[0] ?? (linkedNumber && /^[0-9]+(?:[.][0-9]+)?$/.test(linkedNumber) ? linkedNumber : null);
    const chapterSlug = chapter?.slug || chapter?.chapterSlug;
    const chapterId = chapterSlug || number;
    if (!slug || chapterId == null) { setError("Nomor chapter tidak dikenali."); return; }
    setBusy(true); setError(""); setPages([]); setActiveChapter(chapter); setChapterIndex(index); setView("reader");
    try {
      const data = await request({ action: "chapter", slug, chapter: String(chapterId) });
      const result = data?.data || data?.result || data;
      const images = result?.images || result?.pages || result?.data?.images || [];
      setPages(images.map((image) => typeof image === "string" ? image : image?.src || image?.url).filter(Boolean));
      if (!images.length) setError("Gambar halaman chapter tidak ditemukan.");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const heading = categories.find((item) => item.id === category)?.label || "Hasil pencarian";

  return <main className="comic-page"><div className="comic-shell">
    <header className="comic-nav">
      <a className="comic-brand" href="/"><span className="comic-logo">T</span> Tino<span>Tools</span></a>
      <div className="comic-nav-links"><a className="back-home" href="/">← Kembali ke tools</a></div>
    </header>

    <section className="comic-hero">
      <div className="comic-kicker">TINOTOOLS · KOMIK</div>
      <h1>Komik <span>Library.</span></h1>
      <p>Jelajahi manga, manhwa, dan manhua dari katalog Komiku.</p>
    </section>

    {view !== "reader" && <nav className="comic-tabs" aria-label="Kategori komik">
      {categories.map((item) => <button key={item.id} type="button" className={category === item.id && view !== "detail" ? "active" : ""} onClick={() => loadCategory(item.id)}>{item.label}</button>)}
    </nav>}

    {view === "library" && <>
      <form className="comic-search" onSubmit={searchKomik}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari judul manga, manhwa, manhua..." aria-label="Cari komik" />
        <button type="submit" disabled={loading}>Cari</button>
      </form>
      <div className="comic-section-head"><div><h2>{heading}</h2><p>{query.trim() ? "Hasil pencarian Komiku" : "Pilih kategori untuk menjelajahi katalog"}</p></div><span>{items.length} judul</span></div>
      {loading && <SkeletonCards count={12} />}
      {error && !loading && <div className="comic-error">{error}</div>}
      {!loading && !error && <div className="manga-grid">{items.map((item, index) => <button type="button" className="manga-card" key={slugOf(item) || index} onClick={() => openDetail(item)}>
        <div className="manga-cover">{imageOf(item) ? <img src={imageProxy(imageOf(item))} alt={titleOf(item)} loading="lazy" /> : <span>漫</span>}</div>
        <div className="manga-meta"><strong>{titleOf(item)}</strong><small>{item?.type || item?.latestChapterTitle || item?.chapter || "Komik"}</small></div>
      </button>)}</div>}
    </>}

    {view === "detail" && selected && <section className="comic-detail">
      <button className="text-back" type="button" onClick={() => setView("library")}>← Kembali ke katalog</button>
      <div className="detail-layout">
        <div className="detail-cover">{imageOf(selected) ? <img src={imageProxy(imageOf(selected))} alt={titleOf(selected)} /> : <span>漫</span>}</div>
        <div className="detail-info"><div className="comic-kicker">DETAIL KOMIK</div><h2>{titleOf(selected)}</h2>
          <p>{selected.description || selected.synopsis || "Deskripsi belum tersedia dari sumber."}</p>
          <div className="detail-actions"><span>{(selected.genres || []).map((g) => typeof g === "string" ? g : g?.name).filter(Boolean).join(" · ")}</span></div>
        </div>
      </div>
      <div className="comic-section-head"><div><h2>Daftar chapter</h2><p>Pilih chapter untuk mulai membaca.</p></div><span>{chapters.length} chapter</span></div>
      {loading && <SkeletonRows count={6} />}
      {error && <div className="comic-error">{error}</div>}
      <div className="chapter-list">{chapters.map((chapter, index) => <button type="button" key={chapter?.apiLink || chapter?.slug || index} onClick={() => openChapter(chapter, index)}>
        <span><strong>{chapter?.title || ("Chapter " + (chapter?.chapterNumber ?? chapter?.chapter ?? index + 1))}</strong><small>{chapter?.releaseDate || chapter?.date || "Buka chapter"}</small></span><b>→</b>
      </button>)}</div>
    </section>}

    {view === "reader" && <section className="reader">
      <div className="reader-top"><button className="text-back" type="button" onClick={() => setView("detail")}>← Daftar chapter</button><div><strong>{titleOf(selected)}</strong><small>{activeChapter?.title || "Chapter"}</small></div></div>
      {busy && <div className="comic-state">Memuat halaman...</div>}
      {error && <div className="comic-error">{error}</div>}
      {pages.map((src, index) => <img className="reader-page" key={src + index} src={imageProxy(src)} alt={"Halaman " + (index + 1)} loading={index > 2 ? "lazy" : "eager"} />)}
      {pages.length > 0 && <div className="reader-controls"><button type="button" disabled={chapterIndex <= 0 || busy} onClick={() => openChapter(chapters[chapterIndex - 1], chapterIndex - 1)}>← Chapter sebelumnya</button><button type="button" disabled={chapterIndex >= chapters.length - 1 || busy} onClick={() => openChapter(chapters[chapterIndex + 1], chapterIndex + 1)}>Chapter berikutnya →</button></div>}
      {pages.length > 0 && <div className="comic-state">Akhir chapter</div>}
    </section>}

    <footer className="comic-footer">Sumber katalog: Komiku melalui layanan API komunitas tidak resmi. Hak cipta komik tetap milik pemegang haknya.</footer>
  </div></main>;
}

"use client";

import { useEffect, useState } from "react";
import { SkeletonCards, SkeletonRows } from "../components/Skeletons";

const titleOf = (item) => item?.title || item?.name || item?.judul || "Anime tanpa judul";
const slugOf = (item) => item?.slug || item?.id || item?.linkId || item?.animeId || "";
const imageOf = (item) => item?.image || item?.cover || item?.thumbnail || item?.poster || "";
const textOf = (value) => typeof value === "string" ? value : "";

export default function SamehadakuPage() {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [source, setSource] = useState("");
  const [episodeSelected, setEpisodeSelected] = useState(null);

  async function request(params) {
    const response = await fetch("/api/samehadaku?" + new URLSearchParams(params));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Layanan Samehadaku gagal dimuat.");
    return data;
  }

  async function load(term = "") {
    setLoading(true); setError(""); setSelected(null); setEpisodeSelected(null);
    try {
      const data = await request(term ? { action: "search", q: term, page: "1" } : { action: "season" });
      setItems(Array.isArray(data.data) ? data.data : []);
      setSource(data.source || "");
      if (!data.data?.length) setError(term ? "Anime tidak ditemukan. Coba kata kunci lain." : "Katalog sedang kosong dari sumber API.");
    } catch (e) { setError(e.message); setItems([]); }
    finally { setLoading(false); }
  }

  async function openDetail(item) {
    const slug = slugOf(item);
    if (!slug) { setError("Sumber tidak memberikan ID atau slug detail untuk judul ini."); return; }
    setLoading(true); setError(""); setSelected(item); setEpisodes([]); setEpisodeSelected(null);
    try {
      const result = await request({ action: "detail", slug, url: item.sourceUrl || "" });
      const detail = result.data || {};
      setSelected({ ...item, ...detail, title: detail.title || detail.name || titleOf(item), slug });
      const list = result.episodes?.length ? result.episodes :
        detail.episodes || detail.episodeList || detail.list_episode || detail.episode_list || [];
      setEpisodes(Array.isArray(list) ? list : []);
      setSource(result.source || source);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  function episodeTitle(ep, index) {
    return ep?.title || ep?.name || ep?.episode || ep?.episode_title || ("Episode " + (index + 1));
  }
  function episodePage(ep) {
    const value = ep?.url || ep?.link || ep?.href || ep?.originalLink || ep?.link_episode || "";
    if (typeof value !== "string") return "";
    try {
      const url = new URL(value, "https://samehadaku.vip");
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  useEffect(() => { load(); }, []);

  return <main className="comic-page"><div className="comic-shell">
    <header className="comic-nav">
      <a className="comic-brand" href="/"><span className="comic-logo">T</span> Tino<span>Tools</span></a>
      <a className="back-home" href="/">← Kembali ke tools</a>
    </header>
    <section className="comic-hero">
      <div className="comic-kicker">TINOTOOLS · ANIME SOURCE</div>
      <h1>Samehadaku <span>Library.</span></h1>
      <p>Jelajahi katalog, cari judul anime, lihat informasi, dan daftar episode dari sumber Samehadaku.</p>
    </section>
    <div className="comic-tabs">
      <a className="donghua-tab" href="/anime">Anime Library</a>
      <a className="donghua-tab" href="/donghua">Donghua</a>
      <span className="donghua-tab active">Samehadaku</span>
    </div>

    {!selected ? <>
      <form className="comic-search" onSubmit={(event) => { event.preventDefault(); load(query.trim()); }}>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari judul anime di Samehadaku..." aria-label="Cari anime Samehadaku" />
        <button type="submit" disabled={loading}>Cari</button>
      </form>
      <div className="comic-section-head"><div><h2>{query.trim() ? "Hasil pencarian" : "Anime terbaru"}</h2><p>{source ? "Sumber data: " + source : "Katalog Samehadaku"}</p></div><span>{items.length} judul</span></div>
      {loading && <SkeletonCards count={12} />}
      {error && !loading && <div className="comic-error">{error}<button className="text-back" type="button" onClick={() => load(query.trim())}>Coba lagi</button></div>}
      {!loading && !error && <div className="manga-grid">{items.map((item, index) => <button className="manga-card" type="button" key={slugOf(item) || index} onClick={() => openDetail(item)}>
        <div className="manga-cover">{imageOf(item) ? <img src={imageOf(item)} alt={titleOf(item)} loading="lazy" referrerPolicy="no-referrer" /> : <span>ア</span>}</div>
        <div className="manga-meta"><strong>{titleOf(item)}</strong><small>{item.type || item.status || item.latestEpisode || "Anime"}</small></div>
      </button>)}</div>}
    </> : <section className="comic-detail">
      <button className="text-back" type="button" onClick={() => { setSelected(null); setEpisodeSelected(null); setError(""); }}>← Kembali ke katalog</button>
      <div className="detail-layout">
        <div className="detail-cover">{imageOf(selected) ? <img src={imageOf(selected)} alt={titleOf(selected)} referrerPolicy="no-referrer" /> : <span>ア</span>}</div>
        <div className="detail-info"><div className="comic-kicker">SAMEHADAKU DETAILS</div><h2>{titleOf(selected)}</h2>
          <div className="donghua-stats"><span>{selected.status || "Status tidak diketahui"}</span>{selected.rating && <span>Rating {selected.rating}</span>}{selected.type && <span>{selected.type}</span>}{selected.total_episode && <span>{selected.total_episode} episode</span>}</div>
          <p>{selected.synopsis || selected.description || selected.sinopsis || "Sinopsis belum tersedia dari sumber API."}</p>
          {selected.genre && <p>Genre: {Array.isArray(selected.genre) ? selected.genre.join(", ") : selected.genre}</p>}
        </div>
      </div>
      <section className="anime-watch">
        <div className="anime-watch-heading"><div><div className="comic-kicker">EPISODE DIRECTORY</div><h2>Daftar episode</h2><p>Pilih episode untuk melihat tautan halaman sumber.</p></div><span className="anime-live-tag">SOURCE LIST</span></div>
        {loading ? <SkeletonRows count={5} /> : error ? <div className="comic-error">{error}</div> : episodes.length ? <div className="chapter-list">{episodes.map((ep, index) => {
          const href = episodePage(ep);
          return <div className="chapter-row" key={ep?.id || ep?.slug || href || index}>
            <button type="button" className="chapter-link" onClick={() => setEpisodeSelected(ep)}><span>{episodeTitle(ep, index)}</span><small>{ep?.date || ep?.released || "Episode"}</small></button>
            {href && <a className="donghua-link" href={href} target="_blank" rel="noopener noreferrer">Buka sumber ↗</a>}
          </div>;
        })}</div> : <div className="comic-state">Daftar episode belum disediakan oleh respons detail API.</div>}
        {episodeSelected && <div className="comic-state"><strong>{episodeTitle(episodeSelected, episodes.indexOf(episodeSelected))}</strong><p>Untuk menjaga pemutaran tetap pada sumber yang berhak menayangkan video, buka halaman episode asli melalui tautan “Buka sumber”. TinoXD Tools tidak mengambil atau meng-host stream video dari situs pihak ketiga.</p></div>}
      </section>
    </section>}
    <footer className="comic-footer">Data katalog diambil dari API Samehadaku dan Sankavollerei. Ketersediaan sumber dapat berubah; video tetap diputar pada halaman sumber yang berwenang.</footer>
  </div></main>;
}

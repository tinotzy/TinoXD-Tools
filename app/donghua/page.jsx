"use client";
import { useEffect, useState } from "react";
import { SkeletonCards } from "../components/Skeletons";

export default function DonghuaPage() {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [episodes, setEpisodes] = useState([]);
  const [selectedEpisodeIndex, setSelectedEpisodeIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);

  async function load(term = query, nextOffset = 0, append = false) {
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/donghua?q=" + encodeURIComponent(term) + "&offset=" + nextOffset);
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Gagal memuat katalog.");
      setItems((old) => append ? [...old, ...(result.data || [])] : result.data || []);
      setTotal(result.total || 0); setOffset(nextOffset);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function detail(item) {
    setSelected(item); setEpisodes([]); setSelectedEpisodeIndex(-1); setLoading(true); setError("");
    try {
      const res = await fetch("/api/donghua?action=detail&id=" + item.id);
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Detail gagal dimuat.");
      setSelected(result.data);
      const episodeRes = await fetch("/api/donghua?action=episodes&id=" + item.id);
      const episodeData = await episodeRes.json();
      if (!episodeRes.ok) throw new Error(episodeData.error || "Daftar episode gagal dimuat.");
      setEpisodes(episodeData.data || []);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load("", 0); }, []);

  return <main className="comic-page"><div className="comic-shell">
    <header className="comic-nav"><a className="comic-brand" href="/"><span className="comic-logo">T</span> Tino<span>Tools</span></a><a className="back-home" href="/">← Kembali ke tools</a></header>
    <section className="comic-hero"><div className="comic-kicker">TINOTOOLS DONGHUA LIBRARY</div><h1>Discover <span>Donghua.</span></h1><p>Jelajahi animasi Tiongkok dari katalog yang tersedia.</p></section>
    <div className="comic-tabs"><a className="donghua-tab active" href="/donghua">Donghua</a><a className="donghua-tab" href="/comics">Manga & Comic Reader</a></div>
    {!selected ? <>
      <form className="comic-search" onSubmit={(e) => { e.preventDefault(); load(query, 0); }}><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari judul donghua..." /><button disabled={loading}>Cari</button></form>
      <div className="comic-section-head"><div><h2>Katalog donghua</h2><p>Judul yang dikategorikan sebagai Chinese Animation.</p></div><span>{total} judul</span></div>
      {loading && items.length === 0 && <SkeletonCards count={12} />}
      {error && <div className="comic-error">{error}</div>}
      <div className="manga-grid">{items.map((item) => <button className="manga-card" key={item.id} onClick={() => detail(item)}><div className="manga-cover">{item.poster ? <img src={item.poster} alt={item.title} loading="lazy"/> : <span>中</span>}</div><div className="manga-meta"><strong>{item.title}</strong><small>{item.status} {item.startDate ? "· " + item.startDate.slice(0,4) : ""}</small></div></button>)}</div>
      {!loading && items.length === 0 && !error && <div className="comic-state">Belum ada hasil pada kategori Chinese Animation. Coba judul lain.</div>}
      {offset + 20 < total && <div className="donghua-more"><button onClick={() => load(query, offset + 20, true)} disabled={loading}>Muat lebih banyak</button></div>}
    </> : <section className="comic-detail"><button className="text-back" onClick={() => setSelected(null)}>← Kembali ke katalog</button><div className="detail-layout"><div className="detail-cover">{selected.poster ? <img src={selected.poster} alt={selected.title}/> : <span>中</span>}</div><div className="detail-info"><div className="comic-kicker">DONGHUA DETAILS</div><h2>{selected.title}</h2>{selected.altTitle && <p>{selected.altTitle}</p>}<div className="donghua-stats"><span>{selected.status}</span><span>{selected.subtype}</span><span>{selected.episodes || "?"} episode</span><span>{selected.startDate || "Tahun tidak diketahui"}</span>{selected.rating && <span>Rating {selected.rating}</span>}</div><p>{selected.synopsis || "Sinopsis belum tersedia."}</p><div className="detail-actions"><a className="donghua-link" href={selected.url} target="_blank" rel="noreferrer">Lihat sumber Kitsu ↗</a>{selected.trailer && <a className="donghua-link" href={selected.trailer} target="_blank" rel="noreferrer">Trailer ↗</a>}</div></div></div><section className="comic-detail donghua-episodes"><div className="comic-section-head"><div><h2>Daftar episode</h2><p>Pilih episode untuk melihat detail dan lanjut ke episode berikutnya.</p></div><span>{episodes.length} episode</span></div>{error && <div className="comic-error">{error}</div>}{episodes.length > 0 ? <><div className="chapter-list">{episodes.map((episode, index) => <button type="button" key={episode.id} onClick={() => setSelectedEpisodeIndex(index)}><span><strong>Episode {episode.number ?? index + 1}{episode.title ? " — " + episode.title : ""}</strong><small>{episode.airdate || "Tanggal tayang tidak tersedia"}</small></span><b>{selectedEpisodeIndex === index ? "Dipilih" : "→"}</b></button>)}</div>{selectedEpisodeIndex >= 0 && <div className="reader-controls"><button type="button" disabled={selectedEpisodeIndex <= 0} onClick={() => setSelectedEpisodeIndex((v) => v - 1)}>← Episode sebelumnya</button><span>Episode {episodes[selectedEpisodeIndex]?.number ?? selectedEpisodeIndex + 1}</span><button type="button" disabled={selectedEpisodeIndex >= episodes.length - 1} onClick={() => setSelectedEpisodeIndex((v) => v + 1)}>Episode berikutnya →</button></div>}{episodes[selectedEpisodeIndex]?.synopsis && <p className="comic-state">{episodes[selectedEpisodeIndex].synopsis}</p>}</> : <div className="comic-state">Belum ada data episode dari Kitsu untuk judul ini.</div>}</section></section>}
    <footer className="comic-footer">Metadata dan poster dari <a href="https://kitsu.io" target="_blank" rel="noreferrer">Kitsu</a>. TinoTools bukan layanan resmi Kitsu. Ketersediaan katalog mengikuti data kategori yang disediakan Kitsu.</footer>
  </div></main>;
}

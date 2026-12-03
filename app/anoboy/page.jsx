"use client";
import { useEffect, useState } from "react";
import { SkeletonCards, SkeletonRows } from "../components/Skeletons";

const imgProxy = (url) => (url ? `/api/anoboy?action=image&url=${encodeURIComponent(url)}` : "");

export default function AnoboyPage() {
  const [view, setView] = useState("home"); // home | search | detail | episode
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [home, setHome] = useState({ results: [], page: 1 });
  const [search, setSearch] = useState({ results: [], total: 0, query: "" });
  const [detail, setDetail] = useState(null);
  const [episode, setEpisode] = useState(null);
  const [streamIdx, setStreamIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadHome(1);
  }, []);

  async function fetchJson(url) {
    const response = await fetch(url);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Permintaan gagal.");
    return result;
  }

  async function loadHome(p = 1) {
    setLoading(true); setError(""); setView("home");
    try {
      const data = await fetchJson(`/api/anoboy?action=home&page=${p}`);
      setHome(data); setPage(p);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function runSearch(q = query, p = 1) {
    const term = q.trim();
    if (!term) return;
    setLoading(true); setError(""); setView("search");
    try {
      const data = await fetchJson(`/api/anoboy?action=search&q=${encodeURIComponent(term)}&page=${p}`);
      setSearch(data); setPage(p);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function openDetail(url) {
    setLoading(true); setError(""); setDetail(null); setView("detail");
    try {
      const data = await fetchJson(`/api/anoboy?action=detail&url=${encodeURIComponent(url)}`);
      setDetail(data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function openEpisode(url) {
    setLoading(true); setError(""); setEpisode(null); setStreamIdx(0); setView("episode");
    try {
      const data = await fetchJson(`/api/anoboy?action=episode&url=${encodeURIComponent(url)}`);
      setEpisode(data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  const cards = view === "search" ? search.results : home.results;

  return <main className="comic-page"><div className="comic-shell">
    <header className="comic-nav">
      <a className="comic-brand" href="/"><span className="comic-logo">T</span> Tino<span>Tools</span></a>
      <div className="comic-nav-links"><a className="back-home" href="/">← Kembali ke tools</a></div>
    </header>

    <section className="comic-hero">
      <div className="comic-kicker">TINOTOOLS × ANOBOY</div>
      <h1>Nonton anime <span>sub Indo.</span></h1>
      <p>Katalog dan jadwal dari anoBoy. Streaming diputar di situs sumber; download mirror tersedia.</p>
    </section>

    <div className="comic-tabs">
      <button className={view === "home" ? "active" : ""} onClick={() => loadHome(1)}>Terbaru</button>
      <button className={view === "search" ? "active" : ""} onClick={() => setView("search")}>Pencarian</button>
    </div>

    <form className="comic-search" onSubmit={(e) => { e.preventDefault(); runSearch(); }}>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari judul anime…" aria-label="Cari judul anime" />
      <button disabled={loading}>Cari</button>
    </form>

    {(view === "home" || view === "search") && <>
      <div className="comic-section-head">
        <div>
          <h2>{view === "search" ? `Hasil untuk “${search.query}”` : "Rilisan terbaru"}</h2>
          <p>{view === "search" ? `${search.total} judul ditemukan` : `Halaman ${home.page}`}</p>
        </div>
        {view === "home" && <div className="anime-pager">
          <button disabled={loading || page <= 1} onClick={() => loadHome(page - 1)}>←</button>
          <span>{page}</span>
          <button disabled={loading} onClick={() => loadHome(page + 1)}>→</button>
        </div>}
      </div>
      {loading && <SkeletonCards count={12} />}
      {error && <div className="comic-error">{error}</div>}
      {!loading && !cards.length && !error && <div className="comic-state">Tidak ada hasil.</div>}
      <div className="manga-grid">
        {cards.map((item) => (
          <button className="manga-card" key={item.url} onClick={() => openDetail(item.url)}>
            <div className="manga-cover">
              {item.image ? <img src={imgProxy(item.image)} alt={item.title} loading="lazy" /> : <span>ア</span>}
            </div>
            <div className="manga-meta">
              <strong>{item.title}</strong>
              <small>{item.uploadedAt || item.date || "anoBoy"}</small>
            </div>
          </button>
        ))}
      </div>
    </>}

    {view === "detail" && <>
      <button className="text-back" onClick={() => (search.query ? setView("search") : setView("home"))}>← Kembali</button>
      {loading && <SkeletonRows count={6} />}
      {error && <div className="comic-error">{error}</div>}
      {detail && <section className="comic-detail">
        <div className="detail-layout">
          <div className="detail-cover">{detail.image ? <img src={imgProxy(detail.image)} alt={detail.title} /> : <span>ア</span>}</div>
          <div className="detail-info">
            <div className="comic-kicker">ANIME DETAIL</div>
            <h2>{detail.title}</h2>
            <div className="anime-meta">
              {detail.info.score && <span>★ {detail.info.score}</span>}
              {detail.info.studio && <span>{detail.info.studio}</span>}
              {detail.info.episodes && <span>{detail.info.episodes}</span>}
              {detail.info.duration && <span>{detail.info.duration}</span>}
            </div>
            <p>{detail.synopsis}</p>
            {detail.genres.length > 0 && <div className="anime-genres">{detail.genres.map((g) => <span key={g}>{g}</span>)}</div>}
          </div>
        </div>
        <div className="comic-section-head">
          <div><h2>Daftar episode</h2><p>Pilih episode untuk membuka opsi tonton.</p></div>
          <a className="refresh-chapters" href={detail.url} target="_blank" rel="noreferrer">Buka di anoBoy ↗</a>
        </div>
        {detail.episodes.length === 0 && <div className="comic-state">Belum ada episode terdaftar.</div>}
        <div className="chapter-list">
          {detail.episodes.map((ep, i) => (
            <button key={ep.url + i} onClick={() => openEpisode(ep.url)}>
              <span><strong>{ep.title}</strong></span><b>→</b>
            </button>
          ))}
        </div>
      </section>}
    </>}

    {view === "episode" && <>
      <button className="text-back" onClick={() => (episode?.animeUrl ? openDetail(episode.animeUrl) : setView("home"))}>← Semua episode</button>
      {loading && <div className="comic-state">Memuat episode…</div>}
      {error && <div className="comic-error">{error}</div>}
      {episode && <section className="comic-detail">
        <div className="comic-section-head">
          <div><h2>{episode.title}</h2><p>{episode.note}</p></div>
        </div>
        <div className="anime-watch">
          <div className="anime-watch-layout">
            <div className="anime-main-player">
              {episode.streams?.length > 0 ? (
                <>
                  <div className="anime-player">
                    {episode.streams[streamIdx]?.type === "video" ? (
                      <video key={episode.streams[streamIdx].url} src={episode.streams[streamIdx].url} controls preload="metadata" />
                    ) : (
                      <iframe
                        key={episode.streams[streamIdx]?.url}
                        src={episode.streams[streamIdx]?.url}
                        title={episode.title}
                        allowFullScreen
                        referrerPolicy="no-referrer"
                        sandbox="allow-scripts allow-same-origin allow-presentation"
                      />
                    )}
                  </div>
                  <div className="anime-server-tabs">
                    {episode.streams.map((s, i) => (
                      <button key={s.url + i} className={i === streamIdx ? "active" : ""} onClick={() => setStreamIdx(i)}>
                        {s.server} {s.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : episode.embeds.length > 0 ? (
                <div className="anime-player">
                  <iframe src={episode.embeds[0]} title={episode.title} allowFullScreen />
                </div>
              ) : (
                <div className="anime-player anime-no-video">
                  <span>▶</span>
                  <strong>Pemutar video ada di situs sumber</strong>
                  <p>Tidak ada mirror yang bisa disematkan untuk episode ini.</p>
                </div>
              )}
              <div className="anime-now-playing">
                <div>
                  <small>SEDANG DIPILIH</small>
                  <strong>{episode.title}</strong>
                </div>
                <a className="primary-btn" href={episode.watchUrl} target="_blank" rel="noreferrer">Tonton di anoBoy ↗</a>
              </div>
              <p className="anime-player-note">Video diputar dari mirror pihak ketiga (Gofile / mp4upload). Iframe mirror di-sandbox demi keamanan — iklan/pop-up dari mirror diblokir. Jika server tidak merespons, pilih server lain atau tonton di halaman sumber.</p>
            </div>
            <aside className="anime-episode-panel">
              <div className="anime-episode-head">
                <div><strong>Mirror download</strong><small>Kualitas bervariasi</small></div>
                <span>{episode.downloads.length}</span>
              </div>
              {episode.downloads.length === 0 && <p className="anime-panel-note">Tidak ada mirror download yang terdeteksi.</p>}
              <div className="anime-provider-links">
                {episode.downloads.map((d, i) => (
                  <a key={d.url + i} href={d.url} target="_blank" rel="noreferrer">{d.label}</a>
                ))}
              </div>
            </aside>
          </div>
        </div>
      </section>}
    </>}

    <footer className="comic-footer">
      Metadata dan jadwal dari <a href="https://anoboy.at" target="_blank" rel="noreferrer">anoBoy</a>.
      Hak cipta konten tetap milik pemegang haknya. Streaming dilakukan di situs sumber.
    </footer>
  </div></main>;
}

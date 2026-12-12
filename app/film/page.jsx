"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SkeletonCards } from "../components/Skeletons";
import { trackUse } from "../lib/stats";

const HIST_KEY = "txd-film-history";

export default function FilmPage() {
  const [tab, setTab] = useState("film"); // film | livetv | cari | riwayat
  const [home, setHome] = useState(null);
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState("action");
  const [catItems, setCatItems] = useState([]);
  const [liveCats, setLiveCats] = useState([]);
  const [liveCat, setLiveCat] = useState("featured");
  const [channels, setChannels] = useState([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [detail, setDetail] = useState(null); // {id, ...parseDetail}
  const [seasonEps, setSeasonEps] = useState({}); // {seasonNum: [eps]}
  const [activeSeason, setActiveSeason] = useState(null);
  const [player, setPlayer] = useState(null); // {title, url, live, drmNote}
  const [playerErr, setPlayerErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingStream, setLoadingStream] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  useEffect(() => {
    trackUse("Nonton Film");
    try { setHistory(JSON.parse(localStorage.getItem(HIST_KEY) || "[]")); } catch { /* noop */ }
  }, []);

  const api = useCallback(async (params) => {
    const res = await fetch("/api/film?" + new URLSearchParams(params).toString());
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(data.error || "Gagal memuat.");
    return data.data;
  }, []);

  const loadHome = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const d = await api({ action: "home" });
      setHome(d);
      if (d.categories?.length) setCategories(d.categories);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [api]);

  const loadCategory = useCallback(async (id) => {
    setLoading(true); setError("");
    try {
      const d = await api({ action: "category", id });
      setCatItems(d.items);
      if (d.categories?.length) setCategories(d.categories);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [api]);

  const loadLive = useCallback(async (cat) => {
    setLoading(true); setError("");
    try {
      const d = await api({ action: "live", cat });
      setChannels(d.channels);
      if (d.categories?.length) setLiveCats(d.categories);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [api]);

  useEffect(() => { loadHome(); }, [loadHome]);
  useEffect(() => { if (tab === "livetv" && channels.length === 0) loadLive(liveCat); }, [tab]); // eslint-disable-line

  async function doSearch(e) {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;
    setLoading(true); setError(""); setResults(null);
    try { setResults(await api({ action: "search", q })); }
    catch (e2) { setError(e2.message); }
    finally { setLoading(false); }
  }

  async function openDetail(item) {
    if (item.type === "channel") return openLiveChannel(item);
    setDetail(null); setSeasonEps({}); setActiveSeason(null); setLoading(true); setError("");
    try {
      const d = await api({ action: "detail", id: item.id });
      setDetail({ ...d, id: item.id, type: item.type, free: item.free || d.free, ratingKey: item.ratingKey || d.ratingKey });
      window.scrollTo({ top: 0 });
    } catch (e) {
      // Kartu katalog tetap bisa dibuka saat halaman detail Plex tidak dapat diambil.
      if (item.title && item.id) {
        setDetail({ ...item, backdrop: item.poster, seasons: [], sourceUrl: `https://watch.plex.tv/${item.id}`, detailUnavailable: true });
        window.scrollTo({ top: 0 });
      } else setError(e.message);
    }
    finally { setLoading(false); }
  }

  async function openSeason(slug, n) {
    setActiveSeason(n);
    if (seasonEps[n]) return;
    setLoading(true); setError("");
    try {
      const d = await api({ action: "season", slug, n: String(n) });
      setSeasonEps((prev) => ({ ...prev, [n]: d.episodes }));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  function remember(entry) {
    setHistory((prev) => {
      const next = [{ ...entry, at: Date.now() }, ...prev.filter((h) => h.key !== entry.key)].slice(0, 24);
      try { localStorage.setItem(HIST_KEY, JSON.stringify(next)); } catch { /* noop */ }
      return next;
    });
  }

  async function play(params, meta) {
    setLoadingStream(true); setPlayerErr(""); setError("");
    try {
      const d = await api({ action: "stream", ...params });
      if (d.drm || !d.url) {
        setPlayerErr("Judul ini dilindungi DRM (Widevine) dan tidak bisa diputar di sini. Gunakan aplikasi/website Plex resmi.");
        return;
      }
      setPlayer({ title: meta?.title || d.title || "Memutar", url: d.url, live: !!d.live });
      if (meta) remember({ key: params.key || params.id || params.slug, title: meta.title, poster: meta.poster || null, params });
    } catch (e) { setPlayerErr(e.message); }
    finally { setLoadingStream(false); }
  }

  const playMovie = () => play(detail.ratingKey ? { key: detail.ratingKey } : { id: detail.id }, { title: detail.title, poster: detail.backdrop });
  const playShow = () => play({ id: detail.id }, { title: `${detail.title} (E1)` });
  const playEpisode = (ep) => play({ id: ep.id }, { title: `${detail.title} — S${ep.season} E${ep.number}: ${ep.title}` });
  const openLiveChannel = (c) => play({ type: "live", slug: c.slug }, { title: c.name });

  // Pasang HLS ke <video> saat player aktif.
  useEffect(() => {
    if (!player?.url || !videoRef.current) return;
    const video = videoRef.current;
    let cancelled = false;
    let hls = null;
    async function attach() {
      // 1) Safari / dukungan HLS native.
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = player.url;
        video.play().catch(() => {});
        return;
      }
      // 2) hls.js direct ke URL Plex.
      const { default: Hls } = await import("hls.js");
      if (cancelled) return;
      if (Hls.isSupported()) {
        hls = new Hls({ maxBufferLength: 30 });
        hlsRef.current = hls;
        let retriedProxy = false;
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (!data?.fatal) return;
          // CORS/gagal jaringan → coba ulang lewat proxy internal sekali.
          if (!retriedProxy && (data.type === Hls.ErrorTypes.NETWORK_ERROR)) {
            retriedProxy = true;
            try { hls.destroy(); } catch { /* noop */ }
            hls = new Hls({ maxBufferLength: 30 });
            hlsRef.current = hls;
            hls.loadSource(`/api/film?action=hls&url=${encodeURIComponent(player.url)}`);
            hls.attachMedia(video);
            video.play().catch(() => {});
            return;
          }
          setPlayerErr((prev) => prev || "Stream gagal dimuat — judul ini mungkin memakai DRM atau dibatasi wilayah.");
        });
        hls.loadSource(player.url);
        hls.attachMedia(video);
        video.play().catch(() => {});
        return;
      }
      setPlayerErr("Browser tidak mendukung pemutaran HLS.");
    }
    attach();
    return () => {
      cancelled = true;
      try { hls?.destroy(); } catch { /* noop */ }
      hlsRef.current = null;
    };
  }, [player]);

  function closePlayer() {
    try { hlsRef.current?.destroy(); } catch { /* noop */ }
    hlsRef.current = null;
    setPlayer(null);
  }

  const card = (item) => (
    <button key={item.id} className="manga-card" onClick={() => openDetail(item)}>
      <div className="manga-cover">{item.poster ? <img src={item.poster} alt={item.title} loading="lazy" /> : <span>🎬</span>}</div>
      <div className="manga-meta">
        <strong>{item.title}</strong>
        <small>{[item.year, item.kind || (item.type === "show" ? "Serial" : "Film"), item.free ? "Gratis" : null].filter(Boolean).join(" · ")}</small>
      </div>
    </button>
  );

  // ── Layar player ─────────────────────────────────────────────────────────
  if (player) {
    return (
      <div className="comic-page">
        <div className="comic-shell">
          <div className="novel-reader-bar">
            <button className="back-home" onClick={closePlayer}>← Kembali</button>
            <span className="film-player-title">{player.title}{player.live ? " · LIVE" : ""}</span>
          </div>
          <div className="film-player">
            <video ref={videoRef} controls playsInline style={{ width: "100%", background: "#000", borderRadius: 12 }} />
          </div>
          {playerErr && <div className="comic-error">{playerErr}</div>}
          <p className="novel-note">Streaming dari Plex (gratis berbasis iklan). Sebagian judul dilindungi DRM dan hanya bisa ditonton di <a href="https://watch.plex.tv" target="_blank" rel="noreferrer">Plex</a>.</p>
        </div>
      </div>
    );
  }

  // ── Detail film / serial ────────────────────────────────────────────────
  if (detail) {
    const isShow = detail.type === "show";
    return (
      <div className="comic-page">
        <div className="comic-shell">
          <div className="comic-detail">
            <button className="text-back" onClick={() => setDetail(null)}>← Kembali</button>
            <div className="detail-layout">
              <div className="detail-cover">{detail.backdrop ? <img src={detail.backdrop} alt={detail.title} /> : <span>🎬</span>}</div>
              <div className="detail-info">
                <span className="comic-kicker">{isShow ? "SERIAL TV" : "FILM"}</span>
                <h2>{detail.title}{detail.year ? ` (${detail.year})` : ""}</h2>
                <div className="anime-meta">
                  {detail.rating && <span>★ {detail.rating}</span>}
                  {detail.contentRating && <span>{detail.contentRating}</span>}
                  {detail.duration && <span>{detail.duration}</span>}
                  {detail.free ? <span>Gratis di Plex</span> : <span>Ketersediaan belum dipastikan</span>}
                </div>
                {detail.genres?.length > 0 && <div className="anime-genres">{detail.genres.map((g) => <span key={g}>{g}</span>)}</div>}
                {detail.detailUnavailable && <p>Detail lengkap tidak tersedia saat ini. Anda tetap dapat mencoba memutar judul ini.</p>}
                {detail.synopsis && <p>{detail.synopsis}</p>}
                {detail.directors?.length > 0 && <p><small>Sutradara: {detail.directors.map((d) => d.name).join(", ")}</small></p>}
                <div className="detail-actions">
                  {isShow
                    ? <button onClick={playShow} disabled={loadingStream}>{loadingStream ? "Memuat…" : "▶ Tonton (E1)"}</button>
                    : <button onClick={playMovie} disabled={loadingStream}>{loadingStream ? "Memuat…" : "▶ Coba Tonton"}</button>}
                  <a href={detail.sourceUrl} target="_blank" rel="noreferrer"><button>Buka di Plex ↗</button></a>
                </div>
                {playerErr && <div className="comic-error">{playerErr}</div>}
              </div>
            </div>

            {detail.cast?.length > 0 && (
              <>
                <div className="comic-section-head"><div><h2>Pemeran</h2><p>{detail.cast.length} orang</p></div></div>
                <div className="manga-grid">
                  {detail.cast.slice(0, 12).map((c) => (
                    <div key={c.slug} className="manga-card" style={{ cursor: "default" }}>
                      <div className="manga-cover">{c.photo ? <img src={c.photo} alt={c.name} loading="lazy" /> : <span>👤</span>}</div>
                      <div className="manga-meta"><strong>{c.name}</strong><small>{c.role || ""}</small></div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {isShow && detail.seasons?.length > 0 && (
              <>
                <div className="comic-section-head"><div><h2>Season</h2><p>{detail.seasons.length} season</p></div></div>
                <div className="comic-tabs">
                  {detail.seasons.map((s) => (
                    <button key={s.number} className={activeSeason === s.number ? "active" : ""} onClick={() => openSeason(detail.id.split("/")[1], s.number)}>
                      S{s.number}{s.episodeCount ? ` (${s.episodeCount})` : ""}
                    </button>
                  ))}
                </div>
                <div className="chapter-list">
                  {(seasonEps[activeSeason] || []).map((ep) => (
                    <button key={ep.id} onClick={() => playEpisode(ep)} disabled={loadingStream}>
                      <span><b>E{ep.number}</b> · {ep.title}</span>
                      <small>{loadingStream ? "Memuat…" : "Putar →"}</small>
                    </button>
                  ))}
                  {activeSeason && (seasonEps[activeSeason] || []).length === 0 && !loading && <div className="comic-state">Belum ada episode.</div>}
                  {!activeSeason && <div className="comic-state">Pilih season untuk melihat episode.</div>}
                </div>
              </>
            )}
            <p className="novel-note">Konten dari <a href={detail.sourceUrl} target="_blank" rel="noreferrer">Plex</a> — gratis berbasis iklan; judul DRM tidak bisa diputar di sini.</p>
          </div>
        </div>
      </div>
    );
  }

  // ── Halaman utama ───────────────────────────────────────────────────────
  return (
    <div className="comic-page">
      <div className="comic-shell">
        <nav className="comic-nav">
          <a className="comic-brand" href="/"><span className="comic-logo">🎬</span><span>TinoXD <span>Film</span></span></a>
          <div className="comic-nav-links">
            <a className="komiku-source-link" href="https://watch.plex.tv" target="_blank" rel="noreferrer">Sumber: Plex ↗</a>
          </div>
        </nav>

        <header className="comic-hero">
          <span className="comic-kicker">NONTON FILM</span>
          <h1>Nonton <span>Film & TV</span> Gratis</h1>
          <p>Film, serial TV, dan saluran live TV dari Plex — gratis dan legal, langsung di browser.</p>
        </header>

        <div className="comic-tabs">
          {[["film", "Film & Serial"], ["livetv", "Live TV"], ["cari", "Pencarian"], ["riwayat", "Riwayat"]].map(([id, label]) => (
            <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        {tab === "film" && (
          <div className="dh-filters">
            <select className="dh-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="dh-apply" onClick={() => loadCategory(category)} disabled={loading}>{loading ? "Memuat…" : "Terapkan"}</button>
          </div>
        )}

        {tab === "livetv" && (
          <div className="dh-filters">
            <select className="dh-select" value={liveCat} onChange={(e) => setLiveCat(e.target.value)}>
              {liveCats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="dh-apply" onClick={() => loadLive(liveCat)} disabled={loading}>{loading ? "Memuat…" : "Terapkan"}</button>
          </div>
        )}

        {tab === "cari" && (
          <form className="comic-search" onSubmit={doSearch}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari film atau serial…" />
            <button disabled={loading}>{loading ? "Memuat…" : "Cari"}</button>
          </form>
        )}

        {error && <div className="comic-error">{error}</div>}

        {tab === "film" && (
          <>
            {catItems.length > 0 && (
              <>
                <div className="comic-section-head"><div><h2>Kategori: {(categories.find((c) => c.id === category) || {}).name || category}</h2><p>{catItems.length} judul</p></div></div>
                <div className="manga-grid">{catItems.map(card)}</div>
                <div className="comic-section-head"><div><h2>Jelajah Beranda</h2></div></div>
              </>
            )}
            {!home && loading && <SkeletonCards count={8} />}
            {home?.shelves?.map((shelf) => (
              <div key={shelf.id}>
                <div className="comic-section-head"><div><h2>{shelf.name}</h2><p>{shelf.items.length} judul</p></div></div>
                <div className="manga-grid">{shelf.items.map(card)}</div>
              </div>
            ))}
            {home && home.shelves?.length === 0 && catItems.length === 0 && <div className="comic-state">Belum ada konten.</div>}
          </>
        )}

        {tab === "livetv" && (
          <>
            {loading && channels.length === 0 && <SkeletonCards count={8} />}
            <div className="manga-grid">
              {channels.map((c) => (
                <button key={c.slug} className="manga-card" onClick={() => openLiveChannel(c)} disabled={loadingStream}>
                  <div className="manga-cover">{c.logo ? <img src={c.logo} alt={c.name} loading="lazy" /> : <span>📺</span>}</div>
                  <div className="manga-meta"><strong>{c.name}</strong><small>{c.nowPlaying ? `▶ ${c.nowPlaying}` : "Live"}</small></div>
                </button>
              ))}
            </div>
            {!loading && channels.length === 0 && !error && <div className="comic-state">Tidak ada channel untuk kategori ini.</div>}
          </>
        )}

        {tab === "cari" && (
          <>
            {loading && <SkeletonCards count={6} />}
            {results && (
              <>
                <div className="comic-section-head"><div><h2>Hasil untuk “{query}”</h2><p>{results.items.length} judul</p></div></div>
                <div className="manga-grid">{results.items.map(card)}</div>
                {results.items.length === 0 && <div className="comic-state">Tidak ada hasil. Coba kata kunci lain.</div>}
              </>
            )}
          </>
        )}

        {tab === "riwayat" && (
          <>
            <div className="comic-section-head"><div><h2>Terakhir ditonton</h2><p>{history.length} entri tersimpan di browser</p></div></div>
            <div className="history-list">
              {history.map((h) => (
                <div key={h.key} className="history-item">
                  <div><strong>{h.title}</strong><small>{new Date(h.at).toLocaleDateString("id-ID")}</small></div>
                  <button onClick={() => play(h.params, h)}>Tonton lagi</button>
                </div>
              ))}
              {history.length === 0 && <div className="comic-state">Belum ada riwayat tontonan.</div>}
            </div>
          </>
        )}

        <footer className="comic-footer">
          Konten dari <a href="https://watch.plex.tv" target="_blank" rel="noreferrer">Plex</a> — gratis berbasis iklan. Judul ber-DRM hanya bisa ditonton di aplikasi resmi Plex.
        </footer>
      </div>
    </div>
  );
}

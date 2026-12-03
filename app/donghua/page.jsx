"use client";

import { useEffect, useState } from "react";
import { SkeletonCards } from "../components/Skeletons";

const TABS = [
  ["terbaru", "Terbaru"],
  ["populer", "Populer"],
  ["ongoing", "Ongoing"],
  ["completed", "Completed"],
  ["semua", "Semua"],
];

const GENRES = ["Action","Adventure","Comedy","Cultivation","Demons","Drama","Fantasy","Historical","Horror","Isekai","Magic","Martial Arts","Mecha","Mystery","Psychological","Reincarnation","Romance","School","Sci-fi","Shounen","Slice of Life","Sports","Super Power","Supernatural","Suspense","Thriller","Time Travel","Urban Fantasy","Vampire","Youth"];

const SEASONS = [];
for (let y = 2026; y >= 2016; y--) for (const s of ["Winter", "Spring", "Summer", "Fall"]) SEASONS.push(`${s} ${y}`);

const slugify = (s) => s.toLowerCase().replace(/\s+/g, "-");

function Meta({ label, value }) {
  return (
    <div className="dh-meta-row"><span>{label}</span><strong>{value || <em className="dh-unknown">Tidak diketahui</em>}</strong></div>
  );
}

export default function DonghuaPage() {
  const [tab, setTab] = useState("terbaru");
  const [home, setHome] = useState(null);
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [season, setSeason] = useState("");
  const [format, setFormat] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [activeEp, setActiveEp] = useState(null);
  const [streamIdx, setStreamIdx] = useState(0);

  async function call(params) {
    const res = await fetch("/api/donghua?" + params.toString());
    const data = await res.json();
    if (!res.ok || data.ok === false) throw Object.assign(new Error(data.error || "Gagal memuat."), { payload: data });
    return data;
  }

  async function loadTab(t = tab, nextPage = 1, append = false) {
    setLoading(true); setError(""); setNote("");
    try {
      if (t === "terbaru" || t === "populer") {
        if (!home) {
          const d = await call(new URLSearchParams({ action: "home" }));
          setHome(d);
        }
        setHasMore(false);
        return;
      }
      const params = new URLSearchParams({ action: "list", page: String(nextPage) });
      if (t === "ongoing") params.set("status", "ongoing");
      if (t === "completed") params.set("status", "completed");
      if (genre) params.set("genre", slugify(genre));
      if (season) params.set("season", slugify(season));
      if (format) params.set("format", format);
      const d = await call(params);
      setItems((old) => (append ? [...old, ...(d.data || [])] : d.data || []));
      setPage(nextPage); setHasMore(!!d.hasMore);
      if (d.skippedNote) setNote(d.skippedNote);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function search(e) {
    e?.preventDefault();
    if (!query.trim()) return;
    setLoading(true); setError(""); setNote("");
    try {
      const d = await call(new URLSearchParams({ action: "search", q: query.trim() }));
      setItems(d.data || []); setHasMore(false);
      if (d.skippedNote) setNote(d.skippedNote);
    } catch (e2) { setError(e2.message); }
    finally { setLoading(false); }
  }

  async function openDetail(item) {
    setSelected(null); setActiveEp(null); setLoading(true); setError("");
    try {
      const d = await call(new URLSearchParams({ action: "detail", slug: item.slug }));
      setSelected(d.data);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e.payload?.notDonghua ? e.message : e.message || "Detail gagal dimuat.");
      setSelected(null);
    } finally { setLoading(false); }
  }

  async function openEpisode(ep) {
    setActiveEp(null); setStreamIdx(0); setLoading(true); setError("");
    try {
      const d = await call(new URLSearchParams({ action: "episode", slug: ep.slug }));
      setActiveEp(d.data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { loadTab("terbaru"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isListTab = tab !== "terbaru" && tab !== "populer";
  const gridItems = tab === "terbaru" ? home?.latest || [] : items;

  return (
    <main className="comic-page"><div className="comic-shell">
      <header className="comic-nav">
        <a className="comic-brand" href="/"><span className="comic-logo">T</span> Tino<span>Tools</span></a>
        <a className="back-home" href="/">← Kembali ke tools</a>
      </header>

      <section className="comic-hero">
        <div className="comic-kicker">TINOTOOLS DONGHUA LIBRARY</div>
        <h1>Discover <span>Donghua.</span></h1>
        <p>Katalog khusus animasi Tiongkok — setiap judul terverifikasi negara produksinya dari Anichin.</p>
      </section>

      <div className="comic-tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""}
            onClick={() => { setTab(id); setSelected(null); setActiveEp(null); setItems([]); loadTab(id); }}>{label}</button>
        ))}
      </div>

      {!selected ? <>
        <form className="comic-search" onSubmit={search}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari judul donghua…" aria-label="Cari judul donghua" />
          <button disabled={loading}>{loading ? "Memuat…" : "Cari"}</button>
        </form>

        {isListTab && (
          <div className="dh-filters">
            <select className="dh-select" aria-label="Filter genre" value={genre} onChange={(e) => setGenre(e.target.value)}>
              <option value="">Semua genre</option>
              {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <select className="dh-select" aria-label="Filter season/tahun" value={season} onChange={(e) => setSeason(e.target.value)}>
              <option value="">Semua season</option>
              {SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select className="dh-select" aria-label="Filter format animasi" value={format} onChange={(e) => setFormat(e.target.value)}>
              <option value="">Semua format</option>
              <option value="2d">2D Animation</option>
              <option value="3d">3D Animation</option>
            </select>
            <button className="dh-apply" onClick={() => loadTab(tab, 1)} disabled={loading}>Terapkan</button>
          </div>
        )}

        {note && <p className="dh-note">{note}</p>}
        {error && <div className="comic-error">{error}</div>}

        {tab === "populer" ? (
          <section className="comic-section">
            <div className="comic-section-head"><div><h2>Jadwal rilis mingguan</h2><p>Kurasi Anichin — judul bertanda SVIP adalah sorotan situs. Ini satu-satunya sinyal popularitas yang tersedia dari sumber.</p></div></div>
            {!home && loading && <SkeletonCards count={6} />}
            {home?.schedule?.length ? (
              <div className="dh-schedule">
                {home.schedule.map((d) => (
                  <div className="dh-day" key={d.day}>
                    <h3>{d.day}</h3>
                    <ul>{d.items.map((it) => (
                      <li key={it.slug}>
                        <button onClick={() => openDetail(it)}>{it.svip && <span className="dh-svip">SVIP</span>}{it.title}</button>
                      </li>
                    ))}</ul>
                  </div>
                ))}
              </div>
            ) : (!loading && <div className="comic-state">Jadwal belum termuat.</div>)}
          </section>
        ) : (
          <>
            {loading && gridItems.length === 0 && <SkeletonCards count={12} />}
            <div className="manga-grid">
              {gridItems.map((item) => (
                <button className="manga-card" key={item.slug} onClick={() => openDetail(item)}>
                  <div className="manga-cover">{item.poster ? <img src={item.poster} alt={item.title} loading="lazy" /> : <span>中</span>}</div>
                  <div className="manga-meta"><strong>{item.title}</strong><small>{[item.status, item.type].filter(Boolean).join(" · ") || "Donghua"}</small></div>
                </button>
              ))}
            </div>
            {!loading && gridItems.length === 0 && !error && (
              <div className="comic-state">Tidak ada donghua terverifikasi untuk tampilan ini. Coba tab atau filter lain.</div>
            )}
            {hasMore && (
              <div className="donghua-more"><button onClick={() => loadTab(tab, page + 1, true)} disabled={loading}>{loading ? "Memuat…" : "Muat lebih banyak"}</button></div>
            )}
          </>
        )}
      </> : (
        <section className="comic-detail">
          <button className="text-back" onClick={() => { setSelected(null); setActiveEp(null); }}>← Kembali ke katalog</button>
          <div className="detail-layout">
            <div className="detail-cover">{selected.poster ? <img src={selected.poster} alt={selected.title} /> : <span>中</span>}</div>
            <div className="detail-info">
              <div className="comic-kicker">DONGHUA · TERVERIFIKASI {selected.country?.toUpperCase()}</div>
              <h2>{selected.title}</h2>
              {selected.altTitles?.length > 0 && <p className="dh-alt">{selected.altTitles.join(" · ")}</p>}
              <div className="donghua-stats">
                {selected.status && <span>{selected.status}</span>}
                {selected.type && <span>{selected.type}</span>}
                {selected.rating && <span>Rating {selected.rating}</span>}
                {selected.followers && <span>Diikuti {selected.followers}</span>}
              </div>
              <div className="dh-meta">
                <Meta label="Judul Mandarin" value={selected.mandarin} />
                <Meta label="Studio" value={selected.studio} />
                <Meta label="Network" value={selected.network} />
                <Meta label="Tanggal rilis" value={selected.releaseDate} />
                <Meta label="Season" value={selected.season} />
                <Meta label="Jumlah episode" value={selected.episodeTotal} />
                <Meta label="Durasi" value={selected.duration} />
                <Meta label="Format animasi" value={selected.format} />
              </div>
              {selected.genres?.length > 0 && <div className="donghua-stats">{selected.genres.map((g) => <span key={g}>{g}</span>)}</div>}
              <p>{selected.synopsis || "Sinopsis belum tersedia dari sumber."}</p>
              <div className="detail-actions">
                <a className="donghua-link" href={selected.sourceUrl} target="_blank" rel="noreferrer">Sumber: Anichin ↗</a>
              </div>
            </div>
          </div>

          <section className="comic-detail donghua-episodes">
            <div className="comic-section-head"><div><h2>Episode</h2><p>{selected.episodes.length ? `${selected.episodes.length} episode terdaftar di sumber.` : "Daftar episode belum tersedia."}</p></div></div>
            {selected.episodes.length > 0 && (
              <div className="chapter-list">
                {selected.episodes.map((ep) => (
                  <button type="button" key={ep.slug} onClick={() => openEpisode(ep)} className={activeEp?.title?.startsWith(selected.title + " Episode " + ep.number) ? "dh-ep-active" : ""}>
                    <span><strong>Episode {ep.number}</strong><small>{ep.date || "Tanggal tidak tersedia"}</small></span><b>→</b>
                  </button>
                ))}
              </div>
            )}

            {activeEp && (
              <div className="anime-watch">
                <div className="comic-section-head"><div><h2>{activeEp.title}</h2><p>{activeEp.note}</p></div></div>
                {activeEp.streams.length > 0 ? (
                  <>
                    <div className="anime-player">
                      <iframe key={activeEp.streams[streamIdx]?.url} src={activeEp.streams[streamIdx]?.url}
                        allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"
                        referrerPolicy="no-referrer" title={activeEp.title} />
                    </div>
                    <div className="anime-server-tabs" role="tablist" aria-label="Pilih server video">
                      {activeEp.streams.map((s, i) => (
                        <button key={s.url} role="tab" aria-selected={streamIdx === i} className={streamIdx === i ? "active" : ""}
                          onClick={() => setStreamIdx(i)}>{s.server}{s.ads ? " (iklan)" : ""}</button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="comic-state">Player tidak bisa diekstrak otomatis. <a className="donghua-link" href={activeEp.watchUrl} target="_blank" rel="noreferrer">Tonton di Anichin ↗</a></div>
                )}
                {activeEp.downloads.length > 0 && (
                  <div className="dh-downloads">
                    <span className="anime-panel-label">Download (tautan dari sumber, apa adanya):</span>
                    <div className="donghua-stats">
                      {activeEp.downloads.map((d, i) => (
                        <a key={i} className="donghua-link" href={d.url} target="_blank" rel="noreferrer">{d.quality} · {d.label}</a>
                      ))}
                    </div>
                  </div>
                )}
                <div className="reader-controls">
                  {activeEp.prev
                    ? <button type="button" onClick={() => openEpisode(activeEp.prev)}>← Episode sebelumnya</button>
                    : <span />}
                  {activeEp.next
                    ? <button type="button" onClick={() => openEpisode(activeEp.next)}>Episode berikutnya →</button>
                    : <span />}
                </div>
              </div>
            )}
            {error && <div className="comic-error">{error}</div>}
          </section>
        </section>
      )}

      <footer className="comic-footer">
        Metadata dan poster dari <a href="https://anichin.moe" target="_blank" rel="noreferrer">Anichin</a> — hanya judul ber-Negara China yang ditampilkan. TinoTools bukan layanan resmi Anichin.
      </footer>
    </div></main>
  );
}

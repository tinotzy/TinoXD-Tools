"use client";
import { useEffect, useRef, useState } from "react";
import { SkeletonCards } from "../components/Skeletons";

export default function AnimePage() {
  const [items,setItems]=useState([]), [query,setQuery]=useState(""), [selected,setSelected]=useState(null);
  const [loading,setLoading]=useState(false), [error,setError]=useState(""), [offset,setOffset]=useState(0), [total,setTotal]=useState(0);
  const [videoUrl,setVideoUrl]=useState(""), [customVideo,setCustomVideo]=useState(null), [videoError,setVideoError]=useState("");
  const playerRef=useRef(null);

  async function load(term=query,next=0,append=false) {
    setLoading(true); setError("");
    try {
      const r=await fetch("/api/anime?q="+encodeURIComponent(term)+"&offset="+next), d=await r.json();
      if(!r.ok) throw new Error(d.error||"Gagal memuat katalog.");
      setItems(old=>append?[...old,...(d.data||[])]:d.data||[]); setTotal(d.total||0); setOffset(next);
    } catch(e) { setError(e.message); } finally { setLoading(false); }
  }
  async function detail(item) {
    setSelected(item); setCustomVideo(null); setVideoUrl(""); setVideoError(""); setLoading(true); setError("");
    try {
      const r=await fetch("/api/anime?action=detail&id="+item.id), d=await r.json();
      if(!r.ok) throw new Error(d.error||"Detail gagal dimuat.");
      setSelected(d.data);
    } catch(e) { setError(e.message); } finally { setLoading(false); }
  }
  function fullscreen(){ if(playerRef.current?.requestFullscreen) playerRef.current.requestFullscreen(); }
  function playCustomVideo(event){
    event.preventDefault(); setVideoError(""); setCustomVideo(null);
    try {
      const url = new URL(videoUrl.trim());
      if (url.protocol !== "https:") throw new Error("Gunakan tautan HTTPS yang aman.");
      const host = url.hostname.toLowerCase().replace(/^www\./, "");
      let video = null;
      if (host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com") || host === "youtube-nocookie.com") {
        const id = host === "youtu.be" ? url.pathname.split("/").filter(Boolean)[0] :
          (url.searchParams.get("v") || url.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/)?.[1]);
        if (!id || !/^[A-Za-z0-9_-]{6,20}$/.test(id)) throw new Error("Link YouTube tidak valid.");
        video = { type: "youtube", src: "https://www.youtube-nocookie.com/embed/" + id };
      } else if (/\.(mp4|webm)$/i.test(url.pathname)) {
        video = { type: "file", src: url.href };
      } else throw new Error("Gunakan link YouTube atau file video MP4/WebM langsung.");
      setCustomVideo(video);
    } catch (e) { setVideoError(e.message || "Tautan video tidak valid."); }
  }
  useEffect(()=>{load("",0);},[]);

  return <main className="comic-page"><div className="comic-shell">
    <header className="comic-nav"><a className="comic-brand" href="/"><span className="comic-logo">T</span> Tino<span>Tools</span></a><a className="back-home" href="/">← Kembali ke tools</a></header>
    <section className="comic-hero"><div className="comic-kicker">TINOTOOLS ANIME LIBRARY</div><h1>Explore <span>Anime.</span></h1><p>Jelajahi katalog anime dan nikmati video resmi yang tersedia untuk diputar langsung.</p></section>
    <div className="comic-tabs"><a className="donghua-tab active" href="/anime">Anime</a><a className="donghua-tab" href="/donghua">Donghua</a><a className="donghua-tab" href="/comics">Manga & Comic Reader</a></div>
    {!selected ? <>
      <form className="comic-search" onSubmit={e=>{e.preventDefault();load(query,0);}}><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari judul anime..."/><button disabled={loading}>Cari</button></form>
      <div className="comic-section-head"><div><h2>Katalog anime</h2><p>Metadata dan poster dari Kitsu.</p></div><span>{total} judul</span></div>
      {loading&&items.length===0&&<SkeletonCards count={12}/>}{error&&<div className="comic-error">{error}</div>}
      <div className="manga-grid">{items.map(item=><button className="manga-card" key={item.id} onClick={()=>detail(item)}><div className="manga-cover">{item.poster?<img src={item.poster} alt={item.title} loading="lazy"/>:<span>ア</span>}</div><div className="manga-meta"><strong>{item.title}</strong><small>{item.subtype} · {item.year||item.status}</small></div></button>)}</div>
      {!loading&&!items.length&&!error&&<div className="comic-state">Tidak ada hasil. Coba judul lain.</div>}
      {offset+20<total&&<div className="donghua-more"><button onClick={()=>load(query,offset+20,true)} disabled={loading}>Muat lebih banyak</button></div>}
    </> : <section className="comic-detail">
      <button className="text-back" onClick={()=>{setSelected(null);setCustomVideo(null);setVideoUrl("");setVideoError("");}}>← Kembali ke katalog</button>
      <div className="detail-layout"><div className="detail-cover">{selected.poster?<img src={selected.poster} alt={selected.title}/>:<span>ア</span>}</div><div className="detail-info"><div className="comic-kicker">ANIME DETAILS</div><h2>{selected.title}</h2>{selected.altTitle&&<p>{selected.altTitle}</p>}
      <div className="donghua-stats"><span>{selected.status}</span><span>{selected.subtype}</span><span>{selected.episodes||"?"} episode</span><span>{selected.year||"Tahun tidak diketahui"}</span>{selected.rating&&<span>Rating {selected.rating}</span>}</div>
      <p>{selected.synopsis||"Sinopsis belum tersedia."}</p><div className="detail-actions"><a className="donghua-link" href={selected.url} target="_blank" rel="noreferrer">Detail di Kitsu ↗</a></div></div></div>

      <section className="anime-watch">
        <div className="anime-watch-heading"><div><div className="comic-kicker">TINOTOOLS VIDEO PLAYER</div><h2>Watch {selected.title}</h2><p>Player video resmi · Tampilan responsif</p></div><span className="anime-live-tag">VIDEO RESMI</span></div>
        <div className="anime-watch-layout">
          <div className="anime-main-player">
            <div className="anime-player" ref={playerRef}>
              {customVideo?.type==="youtube"?<iframe src={customVideo.src+"?rel=0&modestbranding=1"} title={"Video "+selected.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:customVideo?.type==="file"?<video src={customVideo.src} controls playsInline preload="metadata"/>:selected.trailerId?<iframe src={"https://www.youtube-nocookie.com/embed/"+encodeURIComponent(selected.trailerId)+"?rel=0&modestbranding=1"} title={"Video resmi "+selected.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:<div className="anime-no-video"><span>▶</span><strong>Belum ada video untuk judul ini</strong><p>Trailer resmi belum disediakan. Kamu bisa memasukkan tautan video yang legal.</p></div>}
            </div>
            <div className="anime-now-playing"><div><small>SEDANG DIPUTAR</small><strong>{selected.trailerId?"Trailer resmi — "+selected.title:"Video belum tersedia"}</strong></div>{selected.trailerId&&<button type="button" onClick={fullscreen}>⛶ Layar penuh</button>}</div>
            <p className="anime-player-note">Gunakan kontrol bawaan video untuk play, pause, volume, dan kualitas jika tersedia dari sumbernya.</p>
            <form className="anime-video-url-form" onSubmit={playCustomVideo}>
              <label htmlFor="anime-video-url">Putar dari tautan video</label>
              <div><input id="anime-video-url" type="url" value={videoUrl} onChange={e=>setVideoUrl(e.target.value)} placeholder="Tempel link YouTube atau MP4/WebM HTTPS..." /><button type="submit">Putar</button></div>
              {videoError&&<small role="alert">{videoError}</small>}
              <small>Gunakan tautan video yang kamu miliki atau yang memang diizinkan untuk diputar. Mendukung YouTube dan file MP4/WebM langsung.</small>
            </form>
          </div>
          <aside className="anime-episode-panel">
            <div className="anime-episode-head"><div><strong>Daftar video</strong><small>Konten yang tersedia</small></div><span>{selected.trailerId?"01":"00"}</span></div>
            {customVideo||selected.trailerId?<div className="anime-episode-active"><span className="anime-episode-thumb">▶</span><span><b>{customVideo?"Video pilihan":"Trailer resmi"}</b><small>{selected.title}</small></span><i>NOW</i></div>:<div className="anime-empty-list">Belum ada video yang bisa diputar langsung.</div>}
            <div className="anime-episode-divider"/>
            <strong className="anime-panel-label">Tonton episode lengkap</strong>
            <a className="anime-source-link" href={"https://www.crunchyroll.com/search?q="+encodeURIComponent(selected.title)} target="_blank" rel="noreferrer"><span>Crunchyroll</span><b>↗</b></a>
            <a className="anime-source-link" href={"https://www.youtube.com/results?search_query="+encodeURIComponent(selected.title+" official")} target="_blank" rel="noreferrer"><span>YouTube resmi</span><b>↗</b></a>
            <p className="anime-panel-note">Daftar episode lengkap dan tombol episode berikutnya akan aktif jika sumber video legal menyediakan tautan episode yang dapat disematkan. TinoTools tidak meng-host video.</p>
          </aside>
        </div>
      </section>
    </section>}
    <footer className="comic-footer">Metadata dan poster dari <a href="https://kitsu.io" target="_blank" rel="noreferrer">Kitsu</a>. Video diputar melalui embed YouTube resmi; TinoTools tidak meng-host file video.</footer>
  </div></main>;
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { MEDIA_TYPES, STATUS_META } from "../../lib/versus-constants";

export default function ArchivePage() {
  const [data, setData] = useState({ loading: true, characters: [] });
  const [query, setQuery] = useState("");
  const [media, setMedia] = useState("");

  useEffect(() => {
    fetch("/api/versus")
      .then((r) => r.json())
      .then((d) => setData({ loading: false, characters: d.characters || [] }))
      .catch(() => setData({ loading: false, characters: [] }));
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return data.characters.filter(
      (c) =>
        (!media || c.media === media) &&
        (!q || `${c.name} ${c.universe} ${c.version}`.toLowerCase().includes(q))
    );
  }, [data.characters, query, media]);

  return (
    <main className="vs-page">
      <div className="vs-shell">
        <header className="vs-nav">
          <a className="vs-brand" href="/"><span className="vs-mark">T</span><span>TinoXD <b>Tools</b></span></a>
          <a className="vs-back" href="/versus">← Death Battle</a>
        </header>

        <section className="vs-hero small">
          <span className="vs-kicker">CHARACTER FEATS ARCHIVE</span>
          <h1>Arsip <span>Feats.</span></h1>
          <p>Setiap entri wajib menyertakan bukti. Tidak ada klaim tanpa sumber yang bisa diperiksa.</p>
        </section>

        <div className="vs-toolbar">
          <input
            className="vs-input"
            aria-label="Cari karakter"
            placeholder="Cari karakter, universe, atau versi…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select className="vs-select" aria-label="Filter media" value={media} onChange={(e) => setMedia(e.target.value)}>
            <option value="">Semua media</option>
            {MEDIA_TYPES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>

        {data.loading && <p className="vs-state">Memuat arsip…</p>}

        {!data.loading && filtered.length === 0 && (
          <div className="vs-empty">
            <p>Arsip masih kosong{query || media ? " untuk filter ini" : ""}.</p>
            <p className="vs-empty-sub">Database ini sengaja tidak diisi data karangan. Jadilah kontributor pertama — tambahkan karakter beserta bukti aslinya.</p>
            <a className="vs-cta" href="/versus/contribute">+ Tambah karakter</a>
          </div>
        )}

        <div className="vs-table" role="list">
          {filtered.map((c) => (
            <a className="vs-row" role="listitem" key={c.slug} href={`/versus/archive/${c.slug}`}>
              <span className="vs-row-main">
                <strong>{c.name}{c.isDemo && <em className="vs-demo-tag">CONTOH</em>}</strong>
                <small>{c.universe} · {c.media} · {c.version}</small>
              </span>
              <span className="vs-row-stats">
                <span>{c.featCount} feats</span>
                <span>{c.abilityCount} abilities</span>
                {c.verifiedCount > 0
                  ? <span className="vs-badge" data-status="verified-canon">{c.verifiedCount} {STATUS_META["verified-canon"].label}</span>
                  : <span className="vs-badge" data-status="unverified">0 Verified</span>}
              </span>
              <span className="vs-row-arrow" aria-hidden="true">→</span>
            </a>
          ))}
        </div>

        <footer className="vs-footer"><span>© 2026 TinoXD Tools</span><a href="/versus/contribute">Kontribusi data</a></footer>
      </div>
    </main>
  );
}

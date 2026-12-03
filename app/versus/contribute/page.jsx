"use client";

import { useMemo, useState } from "react";
import { MEDIA_TYPES, FEAT_CATEGORIES, HAX_TYPES, EVIDENCE_STATUS, CANON_TYPES, CATEGORY_LABELS, HAX_LABELS, STATUS_META } from "../../lib/versus-constants";
import { validateCharacter } from "../../lib/characterSchema";

const CANON_LABELS = { canon: "Canon", "non-canon": "Non-Canon", "fan-made": "Fan-Made", theory: "Theory" };

const emptyFeat = () => ({
  category: "strength", hax: null, name: "", description: "",
  evidence: { sourceTitle: "", mediaType: "manga", reference: "", url: "", context: "", canon: "canon" },
  status: "unverified",
});
const emptyAbility = () => ({
  name: "", function: "", limits: "", activation: "", weakness: "",
  evidence: { sourceTitle: "", mediaType: "manga", reference: "", url: "", context: "", canon: "canon" },
  status: "unverified",
});

function slugify(s) {
  return s.toLowerCase().trim().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function ContributePage() {
  const [form, setForm] = useState({ name: "", universe: "", media: "manga", version: "", source: "" });
  const [feats, setFeats] = useState([]);
  const [abilities, setAbilities] = useState([]);
  const [copied, setCopied] = useState(false);

  const character = useMemo(() => ({
    name: form.name.trim(),
    slug: slugify(form.name),
    universe: form.universe.trim(),
    media: form.media,
    version: form.version.trim(),
    isDemo: false,
    sources: form.source.trim() ? [form.source.trim()] : [],
    feats,
    abilities,
  }), [form, feats, abilities]);

  const errors = useMemo(() => validateCharacter(character), [character]);
  const json = useMemo(() => JSON.stringify(character, null, 2), [character]);

  const issueUrl = useMemo(() => {
    const title = `[Karakter] ${character.name || "(nama karakter)"}`;
    const body = `## Data karakter baru (tervalidasi schema)\n\n\`\`\`json\n${json}\n\`\`\`\n\nSimpan sebagai \`data/characters/${character.slug || "slug"}.json\`.\n\n- [ ] Saya memeriksa bahwa setiap feat memiliki sumber asli\n- [ ] Tidak ada bukti karangan`;
    const url = `https://github.com/tinotzy/TinoXD-Tools/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
    return url.length <= 7800 ? url : `https://github.com/tinotzy/TinoXD-Tools/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent("Tempel JSON karakter yang sudah kamu salin dari halaman kontribusi TinoXD Tools ke sini.\n\n- [ ] Setiap feat memiliki sumber asli\n- [ ] Tidak ada bukti karangan")}`;
  }, [character, json]);

  const setFeat = (i, patch) => setFeats((p) => p.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const setFeatEv = (i, patch) => setFeats((p) => p.map((f, j) => (j === i ? { ...f, evidence: { ...f.evidence, ...patch } } : f)));
  const setAbility = (i, patch) => setAbilities((p) => p.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const setAbilityEv = (i, patch) => setAbilities((p) => p.map((a, j) => (j === i ? { ...a, evidence: { ...a.evidence, ...patch } } : a)));

  function copyJson() {
    navigator.clipboard?.writeText(json).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }

  return (
    <main className="vs-page">
      <div className="vs-shell">
        <header className="vs-nav">
          <a className="vs-brand" href="/"><span className="vs-mark">T</span><span>TinoXD <b>Tools</b></span></a>
          <a className="vs-back" href="/versus">← Death Battle</a>
        </header>

        <section className="vs-hero small">
          <span className="vs-kicker">KONTRIBUSI</span>
          <h1>Tambah <span>karakter.</span></h1>
          <p>Arsip ini dikurasi manusia — bukan diisi otomatis. Isi data di bawah, sistem memvalidasi schema dan aturan bukti, lalu kirim hasilnya sebagai GitHub Issue untuk direview.</p>
        </section>

        <section className="vs-section">
          <h2>Profil karakter</h2>
          <div className="vs-form">
            <div className="vs-form-row">
              <input className="vs-input" aria-label="Nama karakter" placeholder="Nama karakter" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="vs-input" aria-label="Universe" placeholder="Universe (mis. One Piece)" value={form.universe} onChange={(e) => setForm({ ...form, universe: e.target.value })} />
            </div>
            <div className="vs-form-row">
              <select className="vs-select" aria-label="Media asal" value={form.media} onChange={(e) => setForm({ ...form, media: e.target.value })}>
                {MEDIA_TYPES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <input className="vs-input" aria-label="Versi karakter" placeholder="Versi (mis. Post-Timeskip) — wajib" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
            </div>
            <input className="vs-input" aria-label="Sumber informasi" placeholder="Sumber informasi utama (mis. judul manga + penerbit)" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} />
            {form.name && <p className="vs-note">Slug: <code>{character.slug || "—"}</code></p>}
          </div>
        </section>

        <section className="vs-section">
          <h2>Feats & Hax</h2>
          {feats.map((f, i) => (
            <div className="vs-feat-form" key={i}>
              <div className="vs-form-row">
                <input className="vs-input" aria-label={`Nama feat ${i + 1}`} placeholder="Nama feat" value={f.name} onChange={(e) => setFeat(i, { name: e.target.value })} />
                <select className="vs-select" aria-label={`Kategori feat ${i + 1}`} value={f.category} onChange={(e) => setFeat(i, { category: e.target.value })}>
                  {FEAT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                </select>
                <select className="vs-select" aria-label={`Hax feat ${i + 1}`} value={f.hax || ""} onChange={(e) => setFeat(i, { hax: e.target.value || null })}>
                  <option value="">Bukan hax</option>
                  {HAX_TYPES.map((h) => <option key={h} value={h}>{HAX_LABELS[h]}</option>)}
                </select>
              </div>
              <textarea className="vs-textarea" aria-label={`Deskripsi feat ${i + 1}`} placeholder="Deskripsi kejadian: apa, seberapa besar, kondisinya" value={f.description} onChange={(e) => setFeat(i, { description: e.target.value })} />
              <div className="vs-form-row">
                <input className="vs-input" aria-label={`Judul sumber feat ${i + 1}`} placeholder="Judul sumber asli" value={f.evidence.sourceTitle} onChange={(e) => setFeatEv(i, { sourceTitle: e.target.value })} />
                <input className="vs-input" aria-label={`Referensi feat ${i + 1}`} placeholder="Chapter/Episode/Vol" value={f.evidence.reference} onChange={(e) => setFeatEv(i, { reference: e.target.value })} />
              </div>
              <div className="vs-form-row">
                <input className="vs-input" aria-label={`URL bukti feat ${i + 1}`} placeholder="Link sumber (https://…)" value={f.evidence.url} onChange={(e) => setFeatEv(i, { url: e.target.value })} />
                <select className="vs-select" aria-label={`Status canon feat ${i + 1}`} value={f.evidence.canon} onChange={(e) => setFeatEv(i, { canon: e.target.value })}>
                  {CANON_TYPES.map((c) => <option key={c} value={c}>{CANON_LABELS[c]}</option>)}
                </select>
                <select className="vs-select" aria-label={`Status verifikasi feat ${i + 1}`} value={f.status} onChange={(e) => setFeat(i, { status: e.target.value })}>
                  {EVIDENCE_STATUS.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
                </select>
              </div>
              <textarea className="vs-textarea small" aria-label={`Konteks bukti feat ${i + 1}`} placeholder="Kenapa bukti ini mendukung klaim? (konteks)" value={f.evidence.context} onChange={(e) => setFeatEv(i, { context: e.target.value })} />
              <button className="vs-mini-btn" onClick={() => setFeats((p) => p.filter((_, j) => j !== i))}>hapus feat</button>
            </div>
          ))}
          <button className="vs-cta ghost" onClick={() => setFeats((p) => [...p, emptyFeat()])}>+ Tambah feat</button>
        </section>

        <section className="vs-section">
          <h2>Abilities</h2>
          {abilities.map((a, i) => (
            <div className="vs-feat-form" key={i}>
              <input className="vs-input" aria-label={`Nama ability ${i + 1}`} placeholder="Nama ability" value={a.name} onChange={(e) => setAbility(i, { name: e.target.value })} />
              <textarea className="vs-textarea small" aria-label={`Fungsi ability ${i + 1}`} placeholder="Fungsi" value={a.function} onChange={(e) => setAbility(i, { function: e.target.value })} />
              <div className="vs-form-row">
                <input className="vs-input" aria-label={`Batasan ability ${i + 1}`} placeholder="Batasan" value={a.limits} onChange={(e) => setAbility(i, { limits: e.target.value })} />
                <input className="vs-input" aria-label={`Aktivasi ability ${i + 1}`} placeholder="Kondisi aktivasi" value={a.activation} onChange={(e) => setAbility(i, { activation: e.target.value })} />
                <input className="vs-input" aria-label={`Kelemahan ability ${i + 1}`} placeholder="Kelemahan" value={a.weakness} onChange={(e) => setAbility(i, { weakness: e.target.value })} />
              </div>
              <div className="vs-form-row">
                <input className="vs-input" aria-label={`Sumber ability ${i + 1}`} placeholder="Judul sumber asli" value={a.evidence.sourceTitle} onChange={(e) => setAbilityEv(i, { sourceTitle: e.target.value })} />
                <input className="vs-input" aria-label={`Referensi ability ${i + 1}`} placeholder="Chapter/Episode" value={a.evidence.reference} onChange={(e) => setAbilityEv(i, { reference: e.target.value })} />
                <input className="vs-input" aria-label={`URL ability ${i + 1}`} placeholder="Link sumber" value={a.evidence.url} onChange={(e) => setAbilityEv(i, { url: e.target.value })} />
                <select className="vs-select" aria-label={`Status ability ${i + 1}`} value={a.status} onChange={(e) => setAbility(i, { status: e.target.value })}>
                  {EVIDENCE_STATUS.map((s) => <option key={s} value={s}>{STATUS_META[s].label}</option>)}
                </select>
              </div>
              <button className="vs-mini-btn" onClick={() => setAbilities((p) => p.filter((_, j) => j !== i))}>hapus ability</button>
            </div>
          ))}
          <button className="vs-cta ghost" onClick={() => setAbilities((p) => [...p, emptyAbility()])}>+ Tambah ability</button>
        </section>

        <section className="vs-section">
          <h2>Validasi & Kirim</h2>
          {errors.length > 0 ? (
            <ul className="vs-errors">
              {errors.map((e, i) => <li key={i}>✗ {e}</li>)}
            </ul>
          ) : (
            <p className="vs-counter-ok">✓ Data valid — memenuhi schema dan aturan bukti.</p>
          )}
          <div className="vs-form-row">
            <button className="vs-cta" onClick={copyJson} disabled={errors.length > 0}>{copied ? "✓ JSON tersalin!" : "Salin JSON"}</button>
            <a className={`vs-cta${errors.length > 0 ? " disabled" : ""}`} href={errors.length > 0 ? undefined : issueUrl} target="_blank" rel="noopener noreferrer" aria-disabled={errors.length > 0}>Kirim sebagai GitHub Issue ↗</a>
          </div>
          <p className="vs-note">Maintainer akan me-review issue dan menambahkan file ke <code>data/characters/</code> lewat PR. Build otomatis menolak data yang tidak valid.</p>
        </section>

        <footer className="vs-footer"><span>© 2026 TinoXD Tools</span><a href="/versus/archive">Lihat arsip →</a></footer>
      </div>
    </main>
  );
}

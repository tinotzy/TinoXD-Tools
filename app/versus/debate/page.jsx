"use client";

import { useEffect, useMemo, useState } from "react";
import { FEAT_CATEGORIES, CATEGORY_LABELS, STATUS_META } from "../../lib/versus-constants";
import { analyzeClaim, compareCharacters, formatDebateExport } from "../../lib/debateEngine";

const EVIDENCE_CHECKLIST = [
  "Bukti benar-benar berasal dari sumber karakter yang sama",
  "Isi bukti sesuai dengan klaim yang dibuat",
  "Bukti tidak dipotong keluar dari konteks aslinya",
  "Tidak mencampur versi/form karakter yang berbeda",
  "Tidak ada asumsi yang tidak terbukti di sumber",
  "Feat tidak dipinjam dari karakter atau bentuk lain",
];

function SlotPicker({ label, slug, list, onChange, character }) {
  return (
    <div className="vs-slot">
      <span className="vs-slot-label">{label}</span>
      <select className="vs-select" aria-label={`Pilih ${label}`} value={slug} onChange={(e) => onChange(e.target.value)}>
        <option value="">— pilih karakter —</option>
        {list.map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.version})</option>)}
      </select>
      {character && (
        <div className="vs-slot-info">
          <strong>{character.name}{character.isDemo && <em className="vs-demo-tag">CONTOH</em>}</strong>
          <small>{character.universe} · {character.version}</small>
          <a href={`/versus/archive/${character.slug}`} className="vs-mini-link">Lihat arsip feats ↗</a>
        </div>
      )}
      {slug && !character && <p className="vs-state">Memuat data…</p>}
    </div>
  );
}

export default function DebatePage() {
  const [list, setList] = useState([]);
  const [slotA, setSlotA] = useState("");
  const [slotB, setSlotB] = useState("");
  const [charA, setCharA] = useState(null);
  const [charB, setCharB] = useState(null);
  const [claim, setClaim] = useState("");
  const [category, setCategory] = useState("strength");
  const [winCondition, setWinCondition] = useState("");
  const [myArguments, setMyArguments] = useState([]);
  const [opponentClaim, setOpponentClaim] = useState("");
  const [counterResults, setCounterResults] = useState([]);
  const [checks, setChecks] = useState(EVIDENCE_CHECKLIST.map(() => null)); // null | true | false
  const [copied, setCopied] = useState(false);

  // Muat daftar karakter + prefill dari PickButton
  useEffect(() => {
    fetch("/api/versus").then((r) => r.json()).then((d) => {
      const chars = d.characters || [];
      setList(chars);
      try {
        const saved = JSON.parse(localStorage.getItem("txd_vs_debate") || "{}");
        if (saved.a && chars.some((c) => c.slug === saved.a)) setSlotA(saved.a);
        if (saved.b && chars.some((c) => c.slug === saved.b)) setSlotB(saved.b);
      } catch { /* abaikan */ }
    }).catch(() => {});
  }, []);

  // Muat detail karakter saat slot berubah
  useEffect(() => {
    if (!slotA) { setCharA(null); return; }
    fetch(`/api/versus/${slotA}`).then((r) => r.json()).then((d) => setCharA(d.character || null)).catch(() => setCharA(null));
  }, [slotA]);
  useEffect(() => {
    if (!slotB) { setCharB(null); return; }
    fetch(`/api/versus/${slotB}`).then((r) => r.json()).then((d) => setCharB(d.character || null)).catch(() => setCharB(null));
  }, [slotB]);

  // Simpan pilihan slot
  useEffect(() => {
    try { localStorage.setItem("txd_vs_debate", JSON.stringify({ a: slotA, b: slotB })); } catch { /* abaikan */ }
  }, [slotA, slotB]);

  const comparison = useMemo(() => (charA && charB ? compareCharacters(charA, charB) : null), [charA, charB]);

  function addArgument() {
    if (!claim.trim()) return;
    setMyArguments((prev) => [...prev, {
      claim: claim.trim(),
      category,
      categoryLabel: CATEGORY_LABELS[category],
      winCondition: winCondition.trim(),
      evidenceText: charA
        ? (charA.feats || []).filter((f) => f.category === category && f.status !== "debunked")
            .map((f) => `${f.name} [${STATUS_META[f.status]?.label}] — ${f.evidence?.sourceTitle || "?"}${f.evidence?.reference ? ` ${f.evidence.reference}` : ""}${f.evidence?.url ? ` (${f.evidence.url})` : ""}`)
            .join("; ") || "(belum ada bukti arsip untuk kategori ini)"
        : "",
    }]);
    setClaim("");
    setWinCondition("");
  }

  function analyzeOpponent() {
    const text = opponentClaim.trim();
    if (!text) return;
    const result = analyzeClaim(text, { myCharacter: charA, opponentCharacter: charB });
    setCounterResults((prev) => [...prev, { claim: text, ...result }]);
    setOpponentClaim("");
  }

  const checksDone = checks.filter((c) => c !== null).length;
  const checksPassed = checks.filter((c) => c === true).length;
  const checksFailed = checks.filter((c) => c === false).length;

  function copyExport() {
    const text = formatDebateExport({ a: charA, b: charB, myArguments, counterResults, verdict: comparison?.verdict });
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <main className="vs-page">
      <div className="vs-shell">
        <header className="vs-nav">
          <a className="vs-brand" href="/"><span className="vs-mark">T</span><span>TinoXD <b>Tools</b></span></a>
          <a className="vs-back" href="/versus">← Death Battle</a>
        </header>

        <section className="vs-hero small">
          <span className="vs-kicker">DEBATE & COUNTER ARGUMENT</span>
          <h1>Arena <span>Debat.</span></h1>
          <p>Susun argumen dari bukti arsip, periksa klaim lawan dengan aturan logika yang transparan, dan ekspor hasilnya. Sistem tidak memihak — bukti yang bicara.</p>
        </section>

        {/* MATCHUP */}
        <section className="vs-section">
          <h2>1 · Matchup</h2>
          <div className="vs-matchup">
            <SlotPicker label="Petarung A (pihakmu)" slug={slotA} list={list} onChange={setSlotA} character={charA} />
            <div className="vs-vs" aria-hidden="true">VS</div>
            <SlotPicker label="Petarung B (lawan)" slug={slotB} list={list} onChange={setSlotB} character={charB} />
          </div>
          {list.length <= 1 && (
            <p className="vs-note">Arsip masih berisi {list.length} karakter. <a href="/versus/contribute">Tambahkan karakter</a> untuk matchup yang sesungguhnya — slot tetap bisa dipakai dengan data arsip yang ada.</p>
          )}
        </section>

        {/* PERBANDINGAN BUKTI */}
        {comparison && (
          <section className="vs-section">
            <h2>2 · Perbandingan bukti arsip</h2>
            <div className="vs-matrix">
              <div className="vs-matrix-row head"><span>Kategori</span><span>{charA.name}</span><span>{charB.name}</span><span>Catatan</span></div>
              {comparison.rows.map((r) => (
                <div className="vs-matrix-row" key={r.category}>
                  <span>{r.label}</span>
                  <span className={r.a > r.b ? "vs-win" : ""}>{r.a}</span>
                  <span className={r.b > r.a ? "vs-win" : ""}>{r.b}</span>
                  <span className="vs-matrix-note">{r.note}</span>
                </div>
              ))}
            </div>
            <p className="vs-verdict"><strong>Evaluasi:</strong> {comparison.verdict}</p>
          </section>
        )}

        {/* ARGUMENT BUILDER */}
        <section className="vs-section">
          <h2>{comparison ? "3" : "2"} · Argument Builder</h2>
          <div className="vs-form">
            <textarea
              className="vs-textarea"
              aria-label="Tulis argumen"
              placeholder="Tulis argumenmu, contoh: 'Karakter A menang karena resistance terhadap mind manipulation membuat win condition lawan batal.'"
              value={claim}
              onChange={(e) => setClaim(e.target.value)}
            />
            <div className="vs-form-row">
              <select className="vs-select" aria-label="Kategori argumen" value={category} onChange={(e) => setCategory(e.target.value)}>
                {FEAT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
              </select>
              <input
                className="vs-input"
                aria-label="Win condition"
                placeholder="Win condition (opsional)"
                value={winCondition}
                onChange={(e) => setWinCondition(e.target.value)}
              />
              <button className="vs-cta" onClick={addArgument} disabled={!claim.trim()}>+ Tambah argumen</button>
            </div>
            {charA && <p className="vs-note">Bukti dari arsip {charA.name} untuk kategori terpilih akan dilampirkan otomatis.</p>}
          </div>
          {myArguments.length > 0 && (
            <ol className="vs-arg-list">
              {myArguments.map((a, i) => (
                <li key={i}>
                  <span className="vs-arg-cat">{a.categoryLabel}</span>
                  <p>{a.claim}</p>
                  {a.evidenceText && <small className="vs-arg-ev">Bukti: {a.evidenceText}</small>}
                  {a.winCondition && <small>Win condition: {a.winCondition}</small>}
                  <button className="vs-mini-btn" onClick={() => setMyArguments((p) => p.filter((_, j) => j !== i))}>hapus</button>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* COUNTER ARGUMENT */}
        <section className="vs-section">
          <h2>{comparison ? "4" : "3"} · Counter Argument</h2>
          <div className="vs-form">
            <textarea
              className="vs-textarea"
              aria-label="Klaim lawan"
              placeholder="Tempel klaim lawan di sini, contoh: 'Karakter A pasti kena mind control karena tidak punya pertahanan mental.'"
              value={opponentClaim}
              onChange={(e) => setOpponentClaim(e.target.value)}
            />
            <button className="vs-cta" onClick={analyzeOpponent} disabled={!opponentClaim.trim()}>Analisis klaim lawan</button>
            <p className="vs-note">Analisis berbasis aturan yang transparan — setiap temuan menyebutkan aturan yang memicunya.</p>
          </div>
          {counterResults.map((r, i) => (
            <div className="vs-counter" key={i}>
              <p className="vs-counter-claim">“{r.claim}”</p>
              {r.findings.length === 0 && <p className="vs-counter-ok">Tidak ditemukan fallacy pola umum dan klaim menyertakan rujukan. Periksa buktinya di Evidence Checker di bawah — argumen ini mungkin valid.</p>}
              {r.findings.map((f, j) => (
                <div className="vs-finding" key={j}>
                  <strong>✗ {f.name}</strong>
                  <p>{f.explanation}</p>
                  <p className="vs-finding-counter"><b>Bantahan:</b> {f.counter}</p>
                </div>
              ))}
              {r.counterEvidence.length > 0 && (
                <div className="vs-counter-ev">
                  <strong>Bukti balasan dari arsip:</strong>
                  <ul>
                    {r.counterEvidence.map((e, j) => (
                      <li key={j}>{e.featName} <span className="vs-badge" data-status={e.status}>{STATUS_META[e.status]?.label}</span> — {e.source} {e.url && <a href={e.url} target="_blank" rel="noopener noreferrer">↗</a>}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </section>

        {/* EVIDENCE CHECKER */}
        <section className="vs-section">
          <h2>{comparison ? "5" : "4"} · Evidence Checker</h2>
          <p className="vs-note">Nilai bukti yang dipakai lawan (atau milikmu sendiri) terhadap 6 kriteria:</p>
          <div className="vs-checklist">
            {EVIDENCE_CHECKLIST.map((item, i) => (
              <div className="vs-check" key={i} data-state={checks[i] === true ? "pass" : checks[i] === false ? "fail" : ""}>
                <span>{item}</span>
                <div className="vs-check-btns">
                  <button aria-label={`Kriteria ${i + 1} lulus`} onClick={() => setChecks((p) => p.map((c, j) => (j === i ? true : c)))}>✓</button>
                  <button aria-label={`Kriteria ${i + 1} gagal`} onClick={() => setChecks((p) => p.map((c, j) => (j === i ? false : c)))}>✗</button>
                </div>
              </div>
            ))}
          </div>
          {checksDone > 0 && (
            <p className="vs-verdict">
              {checksFailed > 0
                ? `${checksFailed} dari ${EVIDENCE_CHECKLIST.length} kriteria GAGAL — bukti tersebut tidak layak dipakai. Jelaskan poin yang gagal kepada lawan debat.`
                : checksDone === EVIDENCE_CHECKLIST.length
                  ? "Semua kriteria lulus — bukti ini valid untuk dipakai."
                  : `${checksPassed} lulus, ${EVIDENCE_CHECKLIST.length - checksDone} belum dinilai.`}
            </p>
          )}
        </section>

        {/* EXPORT */}
        <section className="vs-section">
          <h2>{comparison ? "6" : "5"} · Ekspor hasil debat</h2>
          <button className="vs-cta" onClick={copyExport}>{copied ? "✓ Tersalin!" : "Salin hasil debat"}</button>
          <p className="vs-note">Format teks rapi berisi argumen, bantahan, dan evaluasi — siap dikirim ke lawan debat.</p>
        </section>

        <footer className="vs-footer"><span>© 2026 TinoXD Tools</span><a href="/versus/archive">Buka arsip feats →</a></footer>
      </div>
    </main>
  );
}

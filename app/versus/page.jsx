import characters from "../lib/characters.index";
import { STATUS_META } from "../lib/versus-constants";

export const metadata = {
  title: "Death Battle — TinoTools",
  description: "Arsip feats karakter fiksi dan arena debat versus berbasis bukti terverifikasi.",
};

export default function VersusHub() {
  const realCount = characters.filter((c) => !c.isDemo).length;
  const featCount = characters.reduce((n, c) => n + (c.feats?.length || 0), 0);
  return (
    <main className="vs-page">
      <div className="vs-shell">
        <header className="vs-nav">
          <a className="vs-brand" href="/"><span className="vs-mark">T</span><span>TinoXD <b>Tools</b></span></a>
          <a className="vs-back" href="/">← Beranda</a>
        </header>

        <section className="vs-hero">
          <span className="vs-kicker">VERSUS BATTLE PLATFORM</span>
          <h1>Death <span>Battle.</span></h1>
          <p>Arsip kemampuan karakter fiksi dengan bukti yang bisa diperiksa, dan arena debat versus yang logis. Tanpa klaim kosong, tanpa fanboyisme.</p>
          <div className="vs-cta-row">
            <a className="vs-cta" href="/versus/archive">Buka Feats Archive</a>
            <a className="vs-cta ghost" href="/versus/debate">Mulai Debat →</a>
          </div>
        </section>

        <div className="vs-stats-strip">
          <div><strong>{realCount}</strong><span>karakter terkurasi</span></div>
          <div><strong>{featCount}</strong><span>entri feats & bukti</span></div>
          <div><strong>5</strong><span>tingkat status verifikasi</span></div>
        </div>

        <section className="vs-pillars">
          <a className="vs-pillar" href="/versus/archive">
            <span className="vs-pillar-num">01</span>
            <h2>Character Feats Archive</h2>
            <p>Database karakter: feats per kategori (strength, speed, durability, dst.), hax, dan abilities — setiap entri wajib menyertakan bukti dengan status verifikasi yang jelas.</p>
          </a>
          <a className="vs-pillar" href="/versus/debate">
            <span className="vs-pillar-num">02</span>
            <h2>Debate & Counter Argument</h2>
            <p>Susun argumen dari bukti arsip, periksa argumen lawan dengan checklist fallacy, dan hasilkan bantahan terstruktur yang siap disalin dan dikirim.</p>
          </a>
        </section>

        <section className="vs-rules">
          <h2>Aturan main</h2>
          <ol className="vs-rule-list">
            <li>Setiap klaim wajib punya bukti yang merujuk ke sumber asli. Tanpa bukti = Unverified.</li>
            <li>Interpretasi bukan fakta kanonis — selalu diberi label terpisah.</li>
            <li>Materi canon, non-canon, fan-made, dan teori tidak pernah dicampur.</li>
            <li>Versi karakter yang berbeda tidak boleh saling meminjam feats.</li>
            <li>Jika bukti belum cukup, jawaban yang benar adalah: belum dapat dipastikan.</li>
          </ol>
          <div className="vs-status-legend">
            {Object.entries(STATUS_META).map(([key, meta]) => (
              <span className="vs-badge" data-status={key} key={key} title={meta.desc}>{meta.label}</span>
            ))}
          </div>
          <a className="vs-contribute-link" href="/versus/contribute">+ Kontribusikan karakter atau feat baru</a>
        </section>

        <footer className="vs-footer"><span>© 2026 TinoXD Tools</span><a href="/">Kembali ke beranda</a></footer>
      </div>
    </main>
  );
}

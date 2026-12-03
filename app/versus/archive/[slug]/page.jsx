import { notFound } from "next/navigation";
import characters from "../../../lib/characters.index";
import { CATEGORY_LABELS, HAX_LABELS, FEAT_CATEGORIES, STATUS_META } from "../../../lib/versus-constants";
import PickButton from "../../PickButton";

export function generateStaticParams() {
  return characters.map((c) => ({ slug: c.slug }));
}

export const dynamic = "force-static";

function Badge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.unverified;
  return <span className="vs-badge" data-status={status} title={meta.desc}>{meta.label}</span>;
}

function CanonTag({ canon }) {
  const labels = { canon: "Canon", "non-canon": "Non-Canon", "fan-made": "Fan-Made", theory: "Theory" };
  return <span className="vs-canon" data-canon={canon}>{labels[canon] || canon}</span>;
}

function Evidence({ evidence }) {
  if (!evidence) return null;
  return (
    <div className="vs-ev">
      <div className="vs-ev-head">
        <CanonTag canon={evidence.canon} />
        <span className="vs-ev-src">{evidence.sourceTitle}{evidence.reference ? ` — ${evidence.reference}` : ""}</span>
      </div>
      {evidence.context && <p className="vs-ev-context">{evidence.context}</p>}
      {evidence.url
        ? <a className="vs-ev-link" href={evidence.url} target="_blank" rel="noopener noreferrer">Buka sumber asli ↗</a>
        : <span className="vs-ev-nolink">Link sumber belum tersedia</span>}
    </div>
  );
}

export default async function CharacterPage({ params }) {
  const { slug } = await params;
  const c = characters.find((ch) => ch.slug === slug);
  if (!c) notFound();

  const feats = c.feats || [];
  const haxFeats = feats.filter((f) => f.hax);
  const byCategory = FEAT_CATEGORIES
    .map((cat) => ({ cat, items: feats.filter((f) => f.category === cat && !f.hax) }))
    .filter((g) => g.items.length > 0);

  return (
    <main className="vs-page">
      <div className="vs-shell">
        <header className="vs-nav">
          <a className="vs-brand" href="/"><span className="vs-mark">T</span><span>TinoXD <b>Tools</b></span></a>
          <a className="vs-back" href="/versus/archive">← Arsip</a>
        </header>

        <section className="vs-profile">
          <div className="vs-profile-head">
            <div>
              <span className="vs-kicker">{c.media.toUpperCase()} · {c.universe}</span>
              <h1>{c.name}{c.isDemo && <em className="vs-demo-tag">CONTOH</em>}</h1>
              <p className="vs-version">Versi: <strong>{c.version}</strong> — feats versi lain tidak berlaku untuk profil ini.</p>
            </div>
            <PickButton slug={c.slug} name={c.name} />
          </div>
          <div className="vs-sources">
            <span>Sumber informasi:</span>
            <ul>{(c.sources || []).map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        </section>

        {byCategory.length === 0 && haxFeats.length === 0 && (c.abilities || []).length === 0 && (
          <p className="vs-state">Belum ada feats terdokumentasi untuk karakter ini. <a href="/versus/contribute">Tambahkan bukti pertama →</a></p>
        )}

        {byCategory.map(({ cat, items }) => (
          <section className="vs-cat" key={cat}>
            <h2>{CATEGORY_LABELS[cat]}</h2>
            {items.map((f, i) => (
              <article className="vs-feat" key={i}>
                <div className="vs-feat-head"><strong>{f.name}</strong><Badge status={f.status} /></div>
                <p className="vs-feat-desc">{f.description}</p>
                <Evidence evidence={f.evidence} />
              </article>
            ))}
          </section>
        ))}

        {haxFeats.length > 0 && (
          <section className="vs-cat">
            <h2>Hax</h2>
            {haxFeats.map((f, i) => (
              <article className="vs-feat" key={i}>
                <div className="vs-feat-head">
                  <strong>{f.name}</strong>
                  <span className="vs-feat-head-right"><span className="vs-hax-tag">{HAX_LABELS[f.hax] || f.hax}</span><Badge status={f.status} /></span>
                </div>
                <p className="vs-feat-desc">{f.description}</p>
                <Evidence evidence={f.evidence} />
              </article>
            ))}
          </section>
        )}

        {(c.abilities || []).length > 0 && (
          <section className="vs-cat">
            <h2>Abilities</h2>
            {c.abilities.map((a, i) => (
              <article className="vs-feat" key={i}>
                <div className="vs-feat-head"><strong>{a.name}</strong><Badge status={a.status} /></div>
                <dl className="vs-ability">
                  <div><dt>Fungsi</dt><dd>{a.function}</dd></div>
                  {a.limits && <div><dt>Batasan</dt><dd>{a.limits}</dd></div>}
                  {a.activation && <div><dt>Kondisi aktivasi</dt><dd>{a.activation}</dd></div>}
                  {a.weakness && <div><dt>Kelemahan</dt><dd>{a.weakness}</dd></div>}
                </dl>
                <Evidence evidence={a.evidence} />
              </article>
            ))}
          </section>
        )}

        <footer className="vs-footer"><span>© 2026 TinoXD Tools</span><a href="/versus/debate">Bawa ke arena debat →</a></footer>
      </div>
    </main>
  );
}

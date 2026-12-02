export default function SamehadakuPage() {
  return (
    <main className="comic-page">
      <div className="comic-shell">
        <header className="comic-nav">
          <a className="comic-brand" href="/"><span className="comic-logo">T</span> Tino<span>Tools</span></a>
          <a className="back-home" href="/">← Kembali ke tools</a>
        </header>
        <section className="comic-hero">
          <div className="comic-kicker">TINOTOOLS · SERVICE STATUS</div>
          <h1>Samehadaku <span>Library.</span></h1>
          <p>Layanan ini sedang dihentikan sementara untuk pemeliharaan.</p>
        </section>
        <section className="comic-state" style={{ marginTop: 32, padding: 28 }}>
          <div className="comic-kicker">MAINTENANCE</div>
          <h2 style={{ margin: "12px 0 8px" }}>Layanan sedang dalam perbaikan.</h2>
          <p>Katalog dan detail anime Samehadaku sementara tidak tersedia. Kami akan mengaktifkannya kembali setelah sumber API dan sistem detail sudah stabil.</p>
          <a className="donghua-link" href="/" style={{ display: "inline-flex", marginTop: 18 }}>Kembali ke TinoXD Tools ↗</a>
        </section>
        <footer className="comic-footer">Samehadaku sementara dalam maintenance. Layanan TinoXD Tools lainnya tetap dapat digunakan.</footer>
      </div>
    </main>
  );
}

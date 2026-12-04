// Tes unit parser NovelToon — murni, tanpa jaringan.
// Jalankan: node scripts/test-novel.mjs
import {
  NOVEL_BASE,
  absolute,
  hasNextPage,
  parseCards,
  parseChapter,
  parseDetail,
  parseGenres,
  parseNovelUrl,
} from "../app/lib/novel.js";

let pass = 0, fail = 0;
const t = (name, cond) => { console.log((cond ? "✓" : "✗") + name); cond ? pass++ : fail++; };

const CATALOG_HTML = `
<html><body>
<a href="/id/genre/2/88/0">Konflik Etika</a>
<a href="/id/genre/2/96/0">Cinta Romantis</a>
<a href="/id/batal-cerai-saatnya-mengubah-takdir?content_id=6440801">
  <img src="https://cn-e-pic-aliyun.mangatoon.mobi/cartoon-posters/64408014238.webp-posterup6" alt="Batal Cerai, Saatnya Mengubah Takdir"/>
  Batal Cerai, Saatnya Mengubah Takdir | Mengubah Takdir | Penyesalan Suami 631.7K
</a>
<a href="https://noveltoon.mobi/id/aku-pergi-setelah-kau-mendua?content_id=6307265">
  <img data-src="https://cn-e-pic-aliyun.mangatoon.mobi/cartoon-posters/6307265a728.webp-posterend6" alt="Aku Pergi Setelah Kau Mendua"/>
  Aku Pergi Setelah Kau Mendua | Penyesalan Suami | Tamat 1.5M
</a>
<a href="/id/batal-cerai-saatnya-mengubah-takdir?content_id=6440801">duplikat — harus dibuang</a>
<a href="/id/detail/2127097?page_source_name=homepage"><img src="https://cn-e-pic-aliyun.mangatoon.mobi/editor-upload/banner.webp" alt="Promo Banner"/></a>
<a href="https://itoon.org/api/v2/ads/onelink/jump/xyz">Link iklan aplikasi</a>
<a href="/id/genre/novel?page=1">Selanjutnya</a>
</body></html>`;

const DETAIL_HTML = `
<html><body>
<h1>Jatuhkan Talakmu, Gus</h1>
<p>Author Name: Siti Rahma</p>
<p>4.8|</p>
<p>Aira dipaksa menikah dengan pria yang tidak ia kenal sama sekali demi menyelamatkan keluarganya dari hutang yang menumpuk.</p>
<p>Namun pernikahan itu perlahan berubah menjadi sesuatu yang tidak pernah ia bayangkan sebelumnya dalam hidupnya.</p>
<p>NovelToon got authorization from Siti Rahma to publish this work, the content is the author's own point of view.</p>
<p>701.4K 11.8K</p>
<a href="/id/genre/tags/105?tag_name=Cerai">Cerai</a>
<a href="/id/genre/tags/211?tag_name=Penyesalan%20Suami">Penyesalan Suami</a>
<p>Updated 120 Episodes</p>
<a href="/id/watch/6307172/3677001">1 Pernikahan Paksa</a>
<a href="/id/watch/6307172/3677002">2 Rumah Tangga Baru</a>
<a href="/id/watch/6307172/3677003">3 Air Mata Pertama</a>
<a href="/id/watch/6307172/3677002">duplikat bab 2</a>
</body></html>`;

const CHAPTER_HTML = `
<html><body>
<a href="/id/jatuhkan-talakmu-gus?content_id=6307172">Kembali</a>
<h1>Pernikahan Paksa</h1>
<h2>Chapter 1: Pernikahan Paksa</h2>
<p>Aira menatap cincin di jarinya dengan perasaan yang campur aduk sepanjang pagi itu.</p>
<p>"Aku tidak pernah meminta ini," bisiknya pelan sambil menahan air mata yang menggenang.</p>
<p>**********</p>
<p>Malam harinya, ia duduk sendirian di kamar pengantin yang asing dan dingin.</p>
<a href="https://itoon.org/api/v2/ads/onelink/jump/x">***This work has been signed with NovelToon, and piracy such as reprinting without permission is strictly prohibited.***</a>
<p>Komentar pembaca: cerita yang bagus sekali, aku suka!</p>
<a href="/id/watch/6307172/3677002">Read Next Episode</a>
</body></html>`;

// ── URL helpers ────────────────────────────────────────────────────────────
t("url: series slug+cid", (() => { const u = parseNovelUrl(NOVEL_BASE + "/id/jatuhkan-talakmu-gus?content_id=6307172"); return u?.kind === "series" && u.contentId === "6307172" && u.slug === "jatuhkan-talakmu-gus" && u.lang === "id"; })());
t("url: detail banner", (() => { const u = parseNovelUrl(NOVEL_BASE + "/id/detail/2127097?page_source_name=homepage"); return u?.kind === "detail" && u.contentId === "2127097"; })());
t("url: watch", (() => { const u = parseNovelUrl(NOVEL_BASE + "/en/watch/4469180/3677979"); return u?.kind === "watch" && u.episodeId === "3677979" && u.lang === "en"; })());
t("url: domain luar ditolak", parseNovelUrl("https://itoon.org/api/v2/ads") === null);
t("url: path aneh ditolak", parseNovelUrl(NOVEL_BASE + "/id/genre/novel") === null);
t("absolute: relatif → absolut", absolute("/id/x?content_id=1") === NOVEL_BASE + "/id/x?content_id=1");

// ── Kartu katalog ──────────────────────────────────────────────────────────
const cards = parseCards(CATALOG_HTML);
t("katalog: 3 kartu (dedupe contentId)", cards.length === 3);
t("katalog: judul dari alt", cards[0].title === "Batal Cerai, Saatnya Mengubah Takdir");
t("katalog: cover lewat proxy", cards.every((c) => c.cover === null || c.cover.startsWith("/api/novel?action=image&url=")));
t("katalog: cover banner editor-upload ditolak", cards.find((c) => c.contentId === "2127097")?.cover === null);
t("katalog: views terbaca", cards[0].views === "631.7K");
t("katalog: tags terbaca", cards[0].tags.includes("Mengubah Takdir"));
t("katalog: iklan itoon tidak ikut", !cards.some((c) => /iklan/i.test(c.title)));
t("katalog: ada halaman berikutnya", hasNextPage(CATALOG_HTML) === true);

const genres = parseGenres(CATALOG_HTML);
t("genre: 2 genre terbaca", genres.length === 2 && genres[0].name === "Konflik Etika" && genres[0].id === "88");

// ── Detail ─────────────────────────────────────────────────────────────────
const d = parseDetail(DETAIL_HTML);
t("detail: judul", d.title === "Jatuhkan Talakmu, Gus");
t("detail: penulis", d.author === "Siti Rahma");
t("detail: rating", d.rating === "4.8");
t("detail: sinopsis tanpa lisensi", d.synopsis?.includes("Aira dipaksa menikah") && !/authorization/i.test(d.synopsis));
t("detail: tags", d.tags.join(",") === "Cerai,Penyesalan Suami");
t("detail: jumlah bab dari teks", d.episodeCount === 120);
t("detail: 3 bab unik terurut", d.episodes.length === 3 && d.episodes.map((e) => e.number).join(",") === "1,2,3");
t("detail: bab punya cid+eid", d.episodes[0].contentId === "6307172" && d.episodes[0].episodeId === "3677001");

// ── Bab ────────────────────────────────────────────────────────────────────
const ch = parseChapter(CHAPTER_HTML, "6307172", "3677001");
t("bab: judul + subjudul", ch.title === "Pernikahan Paksa" && /^Chapter 1/.test(ch.subTitle));
t("bab: 3 paragraf isi", ch.paragraphs.length === 3);
t("bab: pemisah **** dibuang", !ch.paragraphs.some((p) => /^\*+$/.test(p)));
t("bab: lisensi & komentar tidak ikut", !ch.paragraphs.some((p) => /signed with NovelToon|Komentar pembaca/i.test(p)));
t("bab: next terbaca", ch.next?.episodeId === "3677002");
t("bab: link seri ditemukan", ch.series?.slug === "jatuhkan-talakmu-gus");
t("bab: sourceUrl benar", ch.sourceUrl === NOVEL_BASE + "/watch/6307172/3677001");

console.log(`\n${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);

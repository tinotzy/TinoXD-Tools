// Uji unit parser Anichin (murni, tanpa jaringan).
// Menjalankan: node scripts/test-donghua.mjs
//
// Fixture di bawah adalah REPLIKA pola struktur HTML anichin.moe hasil audit
// (heading hari, meta <b>Label:</b>, daftar episode, blok download). Jika
// struktur situs berubah, perbarui fixture DAN parser di app/lib/donghua.js.

import {
  extractMeta,
  hasNextPage,
  isSeriesUrl,
  metaText,
  normalizeEmbed,
  parseCards,
  parseEpisodeHtml,
  parseSchedule,
  parseSeriesHtml,
  slugFromUrl,
} from "../app/lib/donghua.js";

const SERIES_HTML = `
<html><body>
<h1>Tales of Herding Gods</h1>
<p>牧神记, Mu Shen Ji, Tales of Qin Mu, TOHG</p>
<b>Rating 9.70</b>
<span>Diikuti 2363 orang</span>
<img src="https://anichin.moe/wp-content/uploads/2024/10/converted-107.webp" alt="Tales of Herding Gods"/>
<div class="info">
<b>Status:</b> Ongoing
<b>Network:</b> <a href="https://anichin.moe/network/bilibili/">Bilibili</a>
<b>Studio:</b> <a href="https://anichin.moe/studio/sparkly-key-animation-studio/">Sparkly Key Animation Studio</a>
<b>Tanggal rilis:</b> Oct 27, 2024
<b>Durasi:</b> 20 min per ep
<b>Season:</b> <a href="https://anichin.moe/season/fall-2024/">Fall 2024</a>
<b>Negara:</b> <a href="https://anichin.moe/country/china/">China</a>
<b>Tipe:</b> Donghua
<b>Episode:</b> 130
</div>
<a href="https://anichin.moe/genres/action/">Action</a>
<a href="https://anichin.moe/genres/adventure/">Adventure</a>
<h2>Sinopsis Tales of Herding Gods</h2>
<p>Di sebuah desa terpencil, tinggal sembilan orang tua misterius bersama seorang pemuda yang mereka besarkan, Qin Mu. Suatu hari, sapi yang digembalakan Qin Mu tiba-tiba berbicara dan membuka jalan takdirnya yang panjang sekali.</p>
<h2>Episode Tales of Herding Gods</h2>
<ul>
<li><a href="https://anichin.moe/tales-of-herding-god-episode-01-subtitle-indonesia/">Tales of Herding Gods Episode 01 Subtitle Indonesia</a> October 27, 2024</li>
<li><a href="https://anichin.moe/tales-of-herding-gods-episode-02-subtitle-indonesia/">Tales of Herding Gods Episode 02 Subtitle Indonesia</a> November 3, 2024</li>
</ul>
</body></html>`;

const JAPANESE_HTML = SERIES_HTML.replace(
  '<b>Negara:</b> <a href="https://anichin.moe/country/china/">China</a>',
  '<b>Negara:</b> <a href="https://anichin.moe/country/japan/">Japan</a>'
);

// Halaman tanpa field Negara sama sekali → harus ditolak (tak terverifikasi).
const NO_COUNTRY_HTML = SERIES_HTML.replace(
  '<b>Negara:</b> <a href="https://anichin.moe/country/china/">China</a>',
  ""
);

const EPISODE_HTML = `
<html><body>
<h1>Tales of Herding Gods Episode 01 Subtitle Indonesia</h1>
<a href="https://anichin.moe/tales-of-herding-god/">Semua Episode</a>
<iframe src="https://ok.ru/video/1234567890"></iframe>
<iframe data-src="https://www.dailymotion.com/video/x8abcde"></iframe>
<a href="https://dood.watch/e/xyz123">Dood</a>
<b>360p</b> <a href="https://s.id/IAUE3">Mirrored</a>
<b>720p</b> <a href="https://s.id/IAUE4">Mirrored</a> <a href="https://s.id/IAUE4">Mirrored</a>
<a href="https://anichin.moe/tales-of-herding-god-episode-00-subtitle-indonesia/">Prev</a>
<a href="https://anichin.moe/tales-of-herding-gods-episode-02-subtitle-indonesia/">Next</a>
</body></html>`;

const LIST_HTML = `
<html><body>
<a href="https://anichin.moe/perfect-world/" title="Perfect World"><img src="https://anichin.moe/wp-content/uploads/2021/01/pw.webp"/> Donghua Ongoing Sub <b>Perfect World</b></a>
<a href="https://anichin.moe/renegade-immortal/" title="Renegade Immortal"><img src="https://anichin.moe/wp-content/uploads/2024/01/ri.webp"/> Donghua Ongoing Sub <b>Renegade Immortal</b></a>
<a href="https://anichin.moe/tales-of-herding-god-episode-01-subtitle-indonesia/">Episode link — harus ditolak</a>
<a href="https://anichin.moe/country/china/">Link taksonomi — harus ditolak</a>
<a href="https://anichin.moe/riwayat-menonton/">Nav junk — harus ditolak</a>
<a href="https://anichin.moe/country/china/page/2/">Next »</a>
</body></html>`;

const HOME_HTML = `
<html><body>
<h2>Senin</h2>
<div><a href="https://anichin.moe/apotheosis/">[SVIP] Apotheosis</a> <a href="https://anichin.moe/swallowed-star/">[SVIP] Swallowed Star</a></div>
<h2>Selasa</h2>
<div><a href="https://anichin.moe/martial-master/">Martial Master</a></div>
</body></html>`;

// ── Tes ────────────────────────────────────────────────────────────────────
let pass = 0, fail = 0;
const t = (name, cond) => { cond ? pass++ : fail++; console.log((cond ? "✓" : "✗ GAGAL ") + name); };

// Meta & verifikasi negara (inti fitur)
const meta = extractMeta(SERIES_HTML);
t("meta: negara terbaca China", meta["negara"]?.text === "China");
t("meta: studio terbaca", /Sparkly Key/.test(meta["studio"]?.text || ""));
t("meta: tanggal rilis", meta["tanggal rilis"]?.text === "Oct 27, 2024");
t("meta: episode 130", metaText(meta, "episode") === "130");

// Detail seri
const series = parseSeriesHtml(SERIES_HTML, "tales-of-herding-gods");
t("detail: China diterima", series.notDonghua === false);
t("detail: judul + negara", series.data?.title === "Tales of Herding Gods" && series.data?.country === "China");
t("detail: judul Mandarin terdeteksi", series.data?.mandarin === "牧神记");
t("detail: genre + episode terdaftar", series.data?.genres.length === 2 && series.data?.episodes.length === 2);
t("detail: poster lewat proxy", /^\/api\/donghua\?action=image&url=/.test(series.data?.poster || ""));
t("detail: sinopsis terbaca", /Qin Mu/.test(series.data?.synopsis || ""));

const jp = parseSeriesHtml(JAPANESE_HTML, "naruto");
t("verifikasi: Japan DITOLAK", jp.notDonghua === true && jp.country === "Japan");
const nc = parseSeriesHtml(NO_COUNTRY_HTML, "mystery-title");
t("verifikasi: tanpa negara DITOLAK", nc.notDonghua === true && nc.country === null);

// Episode
const ep = parseEpisodeHtml(EPISODE_HTML, "tales-of-herding-god-episode-01-subtitle-indonesia");
t("episode: 3 stream terbaca", ep.streams.length === 3);
t("episode: ok.ru dinormalisasi ke embed", ep.streams.some((s) => s.url === "https://ok.ru/videoembed/1234567890"));
t("episode: dailymotion dinormalisasi", ep.streams.some((s) => s.url === "https://www.dailymotion.com/embed/video/x8abcde"));
t("episode: host [ADS] ditandai & diurut belakangan", ep.streams.at(-1).ads === true && ep.streams[0].ads === false);
t("episode: 2 download, tanpa duplikat", ep.downloads.length === 2 && ep.downloads.map((d) => d.quality).join(",") === "360p,720p");
t("episode: prev/next", ep.prev?.slug.includes("episode-00") && ep.next?.slug.includes("episode-02"));
t("episode: link seri ditemukan", ep.seriesSlug === "tales-of-herding-god");

// List
const cards = parseCards(LIST_HTML);
t("list: 2 kartu seri valid", cards.length === 2);
t("list: link episode ditolak", !cards.some((c) => /episode/.test(c.slug)));
t("list: link taksonomi ditolak", !cards.some((c) => /country/.test(c.slug)));
t("list: poster via proxy", cards.every((c) => c.poster?.startsWith("/api/donghua?action=image")));
t("list: ada halaman berikutnya", hasNextPage(LIST_HTML) === true);

// Jadwal beranda
const schedule = parseSchedule(HOME_HTML);
t("jadwal: 2 hari terbaca", schedule.length === 2);
t("jadwal: SVIP ditandai", schedule[0].items.filter((i) => i.svip).length === 2);

// URL helper & embed
t("slugFromUrl: domain luar ditolak", slugFromUrl("https://example.com/foo/") === "");
t("isSeriesUrl: genre page ditolak", isSeriesUrl("https://anichin.moe/genres/action/") === false);
t("isSeriesUrl: jadwal-rilis (nav) ditolak", isSeriesUrl("https://anichin.moe/jadwal-rilis/") === false);
t("embed: odysee", normalizeEmbed("https://odysee.com/@chan:1/video:2")?.url === "https://odysee.com/$/embed/video:2");
t("embed: rumble", normalizeEmbed("https://rumble.com/v1abc2-title.html")?.url === "https://rumble.com/embed/v1abc2/");
t("embed: host tak dikenal tetap lolos dgn nama", normalizeEmbed("https://streamruby.com/e/xyz")?.server === "Streamruby");

console.log(`\n${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);

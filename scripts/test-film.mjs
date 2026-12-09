// Tes unit parser Plex (watch.plex.tv) — murni, tanpa jaringan.
// Jalankan: node scripts/test-film.mjs
import {
  PLEX_BASE,
  unwrapImage,
  proxImg,
  parseTitleCards,
  parseCategories,
  parseDetail,
  parseEpisodes,
  parseSearch,
  parseLiveChannels,
  CATEGORIES,
  LIVE_CATEGORIES,
} from "../app/lib/plex.js";

let pass = 0, fail = 0;
const t = (name, cond) => { console.log((cond ? "✓ " : "✗ ") + name); cond ? pass++ : fail++; };

const IMG = (u) => `https://images.plex.tv/photo?size=large-1920&scale=1&url=${encodeURIComponent(u)}`;

// ── unwrapImage / proxImg ───────────────────────────────────────────────────
t("unwrapImage membuka pembungkus images.plex.tv", unwrapImage(IMG("https://metadata-static.plex.tv/x/y.jpg")) === "https://metadata-static.plex.tv/x/y.jpg");
t("unwrapImage meneruskan URL biasa", unwrapImage("https://a.b/c.jpg") === "https://a.b/c.jpg");
t("unwrapImage null-safe", unwrapImage(null) === null);
t("proxImg membungkus lewat /api/film", proxImg("https://a.b/c.jpg").startsWith("/api/film?action=image&url="));
t("proxImg null-safe", proxImg(null) === null);

// ── parseTitleCards ─────────────────────────────────────────────────────────
const CATEGORY_HTML = `
<html><body>
<a href="/movie/seven-samurai-1954">
  <h3>Seven Samurai</h3>
  <img src="${IMG("https://metadata-static.plex.tv/b/gracenote/b3a6.jpg")}" alt="Seven Samurai"/>
  <span>Free</span>
</a>
<a href="/show/hells-kitchen-us">
  <h3>Hell's Kitchen (US)</h3>
  <img src="${IMG("https://image.tmdb.org/t/p/original/abc.jpg")}" alt="Hell's Kitchen"/>
</a>
<a href="/movie/dredd-2012"><img src="${IMG("https://metadata-static.plex.tv/1/g.jpg")}" alt="Dredd"/></a>
<a href="/movie/seven-samurai-1954">duplikat harus dibuang</a>
<a href="/person/akira-kurosawa"><img src="x.jpg" alt="Akira Kurosawa"/></a>
</body></html>`;

const cards = parseTitleCards(CATEGORY_HTML);
t("parseTitleCards menemukan 3 kartu unik", cards.length === 3);
t("kartu movie punya id movie/slug", cards[0].id === "movie/seven-samurai-1954" && cards[0].type === "movie");
t("kartu mengambil judul dari heading", cards[0].title === "Seven Samurai");
t("kartu unwrap poster", cards[0].poster === "https://metadata-static.plex.tv/b/gracenote/b3a6.jpg");
t("kartu show terdeteksi", cards.some((c) => c.type === "show" && c.slug === "hells-kitchen-us"));
t("kartu fallback ke alt img", cards.find((c) => c.slug === "dredd-2012")?.title === "Dredd");
t("anchor person tidak ikut", !cards.some((c) => c.type === "person"));

// ── parseCategories ─────────────────────────────────────────────────────────
const CATLIST_HTML = `
<a href="/on-demand/category/action">Action</a>
<a href="/on-demand/category/comedy">Comedy</a>
<a href="/on-demand/category/action">Action</a>`;
const cats = parseCategories(CATLIST_HTML);
t("parseCategories unik & berurutan", cats.length === 2 && cats[0].id === "action" && cats[1].name === "Comedy");

// ── parseDetail (film) ──────────────────────────────────────────────────────
const DETAIL_HTML = `
<html><head>
<meta property="og:image" content="${IMG("https://metadata-static.plex.tv/7/gracenote/77.jpg")}"/>
</head><body>
<h1>Seven Samurai (1954)</h1>
<span>Not Rated</span><span>1954</span><span>3h 27m</span>
<a href="/on-demand/category/action">Action</a>
<a href="/on-demand/category/drama">Drama</a>
<span>8.6</span><span>100%</span>
<a href="https://watch.plex.tv/watch/movie/seven-samurai-1954?uri=provider%3A%2F%2Ftv.plex.provider.vod%2Flibrary%2Fmetadata%2F5d7768254de0ee001fcc83a9">Watch Free</a>
<a href="https://watch.plex.tv/watch/video?uri=provider%3A%2F%2Ftv.plex.provider.discover%2Flibrary%2Fmetadata%2F5d7768254de0ee001fcc83a9%2Fextras%2F6204220d50250bdeb2a3fe41">Watch Trailer</a>
<p>Share This Movie</p>
<p>A veteran samurai who has fallen on hard times answers a village's request for protection from bandits. He gathers six other samurai.</p>
Directed by <a href="/person/akira-kurosawa">Akira Kurosawa</a>
<h2>Cast of Seven Samurai</h2>
<a href="/person/toshiro-mifune"><img src="${IMG("https://metadata-static.plex.tv/8/people/83d.jpg")}"/><span>Toshirō Mifune</span><span>Kikuchiyo</span></a>
</body></html>`;

const d = parseDetail(DETAIL_HTML, `${PLEX_BASE}/movie/seven-samurai-1954`);
t("detail judul bersih", d.title === "Seven Samurai");
t("detail tahun", d.year === "1954");
t("detail durasi", d.duration === "3h 27m");
t("detail content rating", d.contentRating === "Not Rated");
t("detail rating", d.rating === "8.6");
t("detail sinopsis setelah Share This Movie", d.synopsis?.startsWith("A veteran samurai"));
t("detail genre", d.genres.join(",") === "Action,Drama");
t("detail ratingKey dari uri Watch Free", d.ratingKey === "5d7768254de0ee001fcc83a9");
t("detail free=true saat ada Watch Free", d.free === true);
t("detail sutradara", d.directors[0]?.name === "Akira Kurosawa");
t("detail cast dengan peran & foto", d.cast[0]?.name === "Toshirō Mifune" && d.cast[0]?.role === "Kikuchiyo" && d.cast[0]?.photo === "https://metadata-static.plex.tv/8/people/83d.jpg");
t("detail backdrop dari og:image", d.backdrop === "https://metadata-static.plex.tv/7/gracenote/77.jpg");
t("detail trailer keys", d.trailer?.ratingKey === "5d7768254de0ee001fcc83a9" && d.trailer?.extraKey === "6204220d50250bdeb2a3fe41");
t("detail sourceUrl absolut", d.sourceUrl === `${PLEX_BASE}/movie/seven-samurai-1954`);

// ── parseDetail (show, seasons) ─────────────────────────────────────────────
const SHOW_HTML = `
<html><body>
<h1>Hell's Kitchen (US)</h1>
<span>TV-14</span><span>2005</span><span>44m</span>
<a href="/watch/show/hells-kitchen-us?uri=provider%3A%2F%2Ftv.plex.provider.vod%2Flibrary%2Fmetadata%2F5d9c0874705e7a001e6ddc85">Watch Free</a>
<p>Share This Show</p>
<p>World renowned chef Gordon Ramsay puts aspiring young chefs through rigorous cooking challenges and dinner services at his restaurant.</p>
<a href="/show/hells-kitchen-us/season/1"><img src="${IMG("https://image.tmdb.org/t/p/original/s1.jpg")}"/><b>Season 1</b><span>11 Episodes</span></a>
<a href="/show/hells-kitchen-us/season/2"><b>Season 2</b><span>11 Episodes</span></a>
<a href="/show/hells-kitchen-us/season/17"><b>All Stars</b><span>16 Episodes</span></a>
</body></html>`;
const s = parseDetail(SHOW_HTML, `${PLEX_BASE}/show/hells-kitchen-us`);
t("show judul", s.title === "Hell's Kitchen (US)");
t("show ratingKey", s.ratingKey === "5d9c0874705e7a001e6ddc85");
t("show 3 season terurut", s.seasons.length === 3 && s.seasons[0].number === 1 && s.seasons[2].number === 17);
t("season punya episodeCount & poster", s.seasons[0].episodeCount === 11 && s.seasons[0].poster === "https://image.tmdb.org/t/p/original/s1.jpg");
t("season named (All Stars)", s.seasons[2].title === "All Stars");
t("season path benar", s.seasons[0].path === "/show/hells-kitchen-us/season/1");

// ── parseEpisodes ───────────────────────────────────────────────────────────
const SEASON_HTML = `
<html><body>
<h1>Season 1</h1>
<a href="/show/hells-kitchen-us/season/1/episode/1">
  <img src="${IMG("https://image.tmdb.org/t/p/original/e1.jpg")}"/>
  <b>Day 1</b><span>E1</span>
  <p>Twelve wannabe chefs and restaurateurs compete to impress head chef Gordon Ramsay as he works to open a world-class restaurant in Los Angeles.</p>
</a>
<a href="/show/hells-kitchen-us/season/1/episode/2">
  <b>Day 2</b><span>E2</span>
  <p>After barely surviving the opening night of the Hell's Kitchen restaurant, the heat is on as the contestants prepare for their second dinner.</p>
</a>
<a href="/show/hells-kitchen-us/season/1/episode/1">duplikat</a>
</body></html>`;
const eps = parseEpisodes(SEASON_HTML);
t("parseEpisodes 2 episode unik", eps.length === 2);
t("episode id & nomor", eps[0].id === "episode/hells-kitchen-us/1/1" && eps[0].number === 1);
t("episode judul", eps[0].title === "Day 1");
t("episode thumb unwrap", eps[0].thumb === "https://image.tmdb.org/t/p/original/e1.jpg");
t("episode path", eps[1].path === "/show/hells-kitchen-us/season/1/episode/2");

// ── parseSearch ─────────────────────────────────────────────────────────────
const SEARCH_HTML = `
<html><body>
<a href="/movie/the-last-samurai-2003"><img src="${IMG("https://metadata-static.plex.tv/6/g.jpg")}"/><span>The Last Samurai</span><span>2003 • MovieAvailable to Rent</span></a>
<a href="/movie/seven-samurai-1954"><img src="${IMG("https://metadata-static.plex.tv/b/g.jpg")}"/><span>Seven Samurai</span><span>1954 • MovieFree On Demand</span></a>
<a href="/show/samurai-jack"><img src="${IMG("https://image.tmdb.org/t/p/original/sj.jpg")}"/><span>Samurai Jack</span><span>2001 • Show</span></a>
<a href="/person/takahiro-sakurai"><img src="p.jpg"/><span>Takahiro Sakurai</span><span>Actor</span></a>
</body></html>`;
const sr = parseSearch(SEARCH_HTML);
t("parseSearch 4 hasil", sr.length === 4);
t("hasil movie punya tahun & kind", sr[0].title === "The Last Samurai" && sr[0].year === "2003" && sr[0].kind === "Movie");
t("hasil free terdeteksi dari caption", sr[1].free === true && sr[0].free === false);
t("hasil show", sr[2].type === "show" && sr[2].slug === "samurai-jack");
t("hasil person bertipe person (difilter di route)", sr[3].type === "person");

// Single-quote attributes (HTML mentah Next.js bisa pakai kedua gaya).
const SQ_HTML = `<body>
<a href='/movie/dredd-2012' class='card'><img src='${IMG("https://metadata-static.plex.tv/1/g.jpg")}' alt='Dredd'/><span>Free</span></a>
<a href='/show/heartland-2'><img src='${IMG("https://image.tmdb.org/x.jpg")}' alt='Heartland'/></a>
</body>`;
const sq = parseTitleCards(SQ_HTML);
t("parseTitleCards mendukung single-quote attributes", sq.length === 2 && sq[0].title === "Dredd" && sq[1].slug === "heartland-2");
t("year tidak menangkap angka dari size=large-1920", sq.every((c) => c.year !== "1920" && c.year === null));

// Anchor teks polos (tanpa tag pembungkus) + href absolut + merge poster.
const PLAIN_HTML = `<body>
<a href="/movie/seven-samurai-1954">Seven Samurai (1954)</a>
<a href="https://watch.plex.tv/movie/seven-samurai-1954"><img src="${IMG("https://metadata-static.plex.tv/b/g.jpg")}" alt=""/><span>Free</span></a>
<a href="https://watch.plex.tv/show/silo-2023">Silo (2023)</a>
</body>`;
const pc = parseTitleCards(PLAIN_HTML);
t("anchor teks polos terdeteksi dengan judul bersih", pc.some((c) => c.id === "movie/seven-samurai-1954" && c.title === "Seven Samurai"));
t("tahun dipisah dari judul teks polos", pc.find((c) => c.id === "movie/seven-samurai-1954")?.year === "1954");
t("anchor gambar bergabung membawa poster", pc.find((c) => c.id === "movie/seven-samurai-1954")?.poster === "https://metadata-static.plex.tv/b/g.jpg");
t("href absolut watch.plex.tv terdeteksi", pc.some((c) => c.id === "show/silo-2023" && c.title === "Silo"));
t("jumlah kartu hasil merge benar", pc.length === 2);

// Payload JSON (RSC) dari proxy render: judul hanya ada di data JSON escaped,
// tanpa anchor <a>. Struktur persis dari produksi (scrape.do /on-demand/category/horror).
const HUB_JSON_HTML = `<body><script>self.__next_f.push([1,"{\\"id\\":\\"tv.plex.provider.vod-5d776a819ab54400214ffdba\\",\\"link\\":{\\"url\\":\\"\\/movie\\/the-babadook-2014\\",\\"external\\":false},\\"title\\":\\"The Babadook\\",\\"image\\":{\\"url\\":\\"https:\\/\\/images.plex.tv\\/photo?url=x.jpg\\"},\\"metrics\\":{\\"impression\\":{\\"itemType\\":\\"movie\\"}}},{\\"id\\":\\"tv.plex.provider.vod-aaa\\",\\"link\\":{\\"url\\":\\"\\/show\\/silo-2023\\"},\\"title\\":\\"Silo\\"}"])</script></body>`;
import { parseHubJson } from "../app/lib/plex.js";
const hj = parseHubJson(HUB_JSON_HTML);
t("parseHubJson menemukan film dari payload JSON", hj.some((c) => c.id === "movie/the-babadook-2014" && c.title === "The Babadook"));
t("parseHubJson menemukan show", hj.some((c) => c.id === "show/silo-2023" && c.title === "Silo"));
t("parseHubJson dedup", hj.filter((c) => c.id === "movie/the-babadook-2014").length === 1);

// Urutan persis produksi: id → link → title BERURUTAN (judul milik item itu,
// bukan item berikutnya). Regresi off-by-one.
const ORDER_HTML = `<script>{"id":"tv.plex.provider.vod-aaa","link":{"url":"/movie/the-babadook-2014","external":false},"title":"The Babadook","image":{"url":"b.jpg"}},{"id":"tv.plex.provider.vod-bbb","link":{"url":"/movie/silent-hill-2006","external":false},"title":"Silent Hill","image":{"url":"s.jpg"}}</script>`;
const ord = parseHubJson(ORDER_HTML);
t("judul tidak tertukar (off-by-one)", ord.find((c) => c.id === "movie/the-babadook-2014")?.title === "The Babadook" && ord.find((c) => c.id === "movie/silent-hill-2006")?.title === "Silent Hill");

// Bentuk hasil render JS (React/Next): URL absolut + garis miring yang di-escape.
const ESC_HTML = `<body>
<a href="https:\\/\\/watch.plex.tv\\/movie\\/the-babadook-2014">The Babadook (2014)</a>
<a href="https:\\/\\/watch.plex.tv\\/show\\/silo-2023"><img src="${IMG("https://metadata-static.plex.tv/s/g.jpg")}" alt="Silo"/></a>
</body>`;
const esc = parseTitleCards(ESC_HTML);
t("anchor escaped-slash terdeteksi", esc.some((c) => c.id === "movie/the-babadook-2014" && c.title === "The Babadook"));
t("escaped-slash show terdeteksi", esc.some((c) => c.id === "show/silo-2023"));

// ── parseLiveChannels ───────────────────────────────────────────────────────
const LIVE_HTML = `
<html><body>
<a href="/live-tv/channel/nfl-channel"><img src="${IMG("https://provider-static.plex.tv/epg/nfl.png")}" alt="NFL Channel"/><span>NFL GameCenter Live</span><span>84m left</span></a>
<a href="/live-tv/channel/ghosts"><img src="${IMG("https://provider-static.plex.tv/epg/ghosts.png")}" alt="Ghosts"/><span>Ghosts</span><span>18m left</span></a>
<a href="/live-tv/channel/nfl-channel">duplikat</a>
</body></html>`;
const chans = parseLiveChannels(LIVE_HTML);
t("parseLiveChannels 2 channel unik", chans.length === 2);
t("channel nama dari alt", chans[0].name === "NFL Channel");
t("channel logo unwrap", chans[0].logo === "https://provider-static.plex.tv/epg/nfl.png");
t("channel nowPlaying", chans[0].nowPlaying === "NFL GameCenter Live");
t("channel slug", chans[1].slug === "ghosts");

// ── Konstanta ───────────────────────────────────────────────────────────────
t("CATEGORIES tidak kosong & format [id,nama]", CATEGORIES.length >= 10 && CATEGORIES.every((c) => Array.isArray(c) && c.length === 2));
t("LIVE_CATEGORIES tidak kosong", LIVE_CATEGORIES.length >= 10);

console.log(`\n${pass} lolos, ${fail} gagal`);
process.exit(fail ? 1 : 0);

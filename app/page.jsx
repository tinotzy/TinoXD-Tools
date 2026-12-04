"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as prettier from "prettier/standalone";
import * as htmlPlugin from "prettier/plugins/html";
import * as postcssPlugin from "prettier/plugins/postcss";
import * as babelPlugin from "prettier/plugins/babel";
import {
  Type, CaseSensitive, ArrowLeftRight, ListMinus, Link2, TextQuote, GitCompare, AlignLeft,
  Braces, Binary, Link, Code, Paintbrush, FileCode, KeyRound, Regex, Hash,
  ImageDown, Proportions, Repeat2, Crop, FileDigit, Pipette, ScanLine,
  QrCode, Lock, Fingerprint, Dices, Barcode,
  Percent, Activity, CalendarDays, Calculator, Ruler, Clock,
  Globe, Server, CircleDot, MonitorSmartphone, Gauge, CornerUpRight,
  Palette, Droplets, SwatchBook, Contrast,
  Files, Scissors, FileImage, FileOutput, FileSearch,
  BookOpen, Library, BookOpenCheck, BookMarked, Clapperboard, CirclePlay, MonitorPlay, Swords, MonitorX,
  Star, ArrowUpRight, Search, X, Sun, Moon,
} from "lucide-react";
import { trackUse } from "./lib/stats";

// ── Data alat ─────────────────────────────────────────────────────────────
// [nama, kategori, deskripsi, ikon Lucide, status: ready | soon | maintenance]
const tools = [
  ["Word Counter", "Text", "Hitung kata, karakter, kalimat, dan paragraf.", Type, "ready"],
  ["Case Converter", "Text", "Ubah teks ke uppercase, lowercase, dan title case.", CaseSensitive, "ready"],
  ["Text Reverser", "Text", "Balik urutan karakter dalam teks.", ArrowLeftRight, "ready"],
  ["Remove Duplicate Lines", "Text", "Hapus baris teks yang berulang.", ListMinus, "ready"],
  ["Slug Generator", "Text", "Ubah judul menjadi URL slug yang rapi.", Link2, "ready"],
  ["Lorem Ipsum", "Text", "Buat teks placeholder untuk desain.", TextQuote, "ready"],
  ["Text Diff", "Text", "Bandingkan dua teks dan temukan perbedaannya.", GitCompare, "soon"],
  ["Text Formatter", "Text", "Rapikan spasi dan format teks.", AlignLeft, "ready"],
  ["JSON Formatter", "Developer", "Format dan validasi JSON dengan cepat.", Braces, "ready"],
  ["Base64 Encoder / Decoder", "Developer", "Encode atau decode string Base64.", Binary, "ready"],
  ["URL Encoder / Decoder", "Developer", "Encode dan decode komponen URL.", Link, "ready"],
  ["HTML Formatter", "Developer", "Rapikan struktur HTML.", Code, "ready"],
  ["CSS Formatter", "Developer", "Rapikan kode CSS.", Paintbrush, "ready"],
  ["JavaScript Formatter", "Developer", "Rapikan kode JavaScript.", FileCode, "ready"],
  ["JWT Decoder", "Developer", "Baca header dan payload JSON Web Token.", KeyRound, "ready"],
  ["Regex Tester", "Developer", "Uji pola regex terhadap teks dan lihat hasil pencocokan.", Regex, "ready"],
  ["Hash Generator", "Developer", "Buat hash SHA dari teks menggunakan Web Crypto.", Hash, "ready"],
  ["Image Compressor", "Image", "Kompres ukuran gambar langsung di browser.", ImageDown, "soon"],
  ["Image Resizer", "Image", "Ubah dimensi gambar dengan mudah.", Proportions, "soon"],
  ["Image Converter", "Image", "Konversi format gambar.", Repeat2, "soon"],
  ["Image Cropper", "Image", "Potong gambar sesuai kebutuhan.", Crop, "soon"],
  ["Image to Base64", "Image", "Ubah gambar menjadi string Base64.", FileDigit, "soon"],
  ["Color Picker", "Image", "Ambil warna dari gambar.", Pipette, "soon"],
  ["QR Scanner", "Image", "Baca QR code dari gambar.", ScanLine, "soon"],
  ["QR Generator", "Generator", "Buat QR code dari teks atau tautan.", QrCode, "soon"],
  ["Password Generator", "Generator", "Buat password acak yang kuat.", Lock, "soon"],
  ["UUID Generator", "Generator", "Buat identifier UUID unik.", Fingerprint, "soon"],
  ["Random Number", "Generator", "Hasilkan angka acak sesuai rentang.", Dices, "soon"],
  ["Barcode Generator", "Generator", "Buat barcode untuk kebutuhan produk.", Barcode, "soon"],
  ["Percentage Calculator", "Calculator", "Hitung persentase dan perubahan nilai.", Percent, "soon"],
  ["BMI Calculator", "Calculator", "Kalkulator indeks massa tubuh.", Activity, "soon"],
  ["Age Calculator", "Calculator", "Hitung usia dari tanggal lahir.", CalendarDays, "soon"],
  ["Scientific Calculator", "Calculator", "Kalkulator matematika ilmiah.", Calculator, "soon"],
  ["Unit Converter", "Calculator", "Konversi satuan panjang, berat, dan lainnya.", Ruler, "soon"],
  ["Time Converter", "Calculator", "Konversi zona dan format waktu.", Clock, "soon"],
  ["IP Lookup", "Internet", "Lihat informasi alamat IP publik.", Globe, "ready"],
  ["DNS Lookup", "Internet", "Periksa record DNS domain.", Server, "ready"],
  ["HTTP Status Checker", "Internet", "Cari arti kode status HTTP.", CircleDot, "ready"],
  ["User Agent Checker", "Internet", "Lihat informasi browser dan perangkat.", MonitorSmartphone, "ready"],
  ["Website Response Checker", "Internet", "Periksa respons sebuah website.", Gauge, "ready"],
  ["Link Redirect Checker", "Internet", "Periksa tujuan redirect publik dan riwayat pengalihan link.", CornerUpRight, "ready"],
  ["HEX / RGB Converter", "Color", "Konversi warna HEX dan RGB.", Palette, "soon"],
  ["Gradient Generator", "Color", "Buat kombinasi gradient CSS.", Droplets, "soon"],
  ["Color Palette", "Color", "Temukan kombinasi palet warna.", SwatchBook, "soon"],
  ["Contrast Checker", "Color", "Periksa kontras warna untuk aksesibilitas.", Contrast, "soon"],
  ["PDF Merger", "PDF", "Gabungkan beberapa file PDF.", Files, "soon"],
  ["PDF Splitter", "PDF", "Pisahkan halaman dari dokumen PDF.", Scissors, "soon"],
  ["PDF to Image", "PDF", "Ubah halaman PDF menjadi gambar.", FileImage, "soon"],
  ["Image to PDF", "PDF", "Satukan gambar menjadi dokumen PDF.", FileOutput, "soon"],
  ["PDF Metadata", "PDF", "Lihat metadata dokumen PDF.", FileSearch, "soon"],
  ["Manga Library", "Comic Reader", "Cari manga, lihat detail, dan jelajahi chapter MangaDex.", BookOpen, "ready"],
  ["Komiku", "Comic Reader", "Jelajahi manga, manhwa, dan manhua dari Komiku.", Library, "ready"],
  ["Comic Reader", "Comic Reader", "Baca chapter manga dengan reader yang nyaman di HP.", BookOpenCheck, "ready"],
  ["Donghua Library", "Donghua", "Jelajahi katalog animasi Tiongkok.", Clapperboard, "ready"],
  ["Anime Library", "Anime", "Cari anime dan putar video resmi yang mendukung embed.", CirclePlay, "ready"],
  ["Anoboy", "Anime", "Nonton anime sub Indo dari anoBoy — jadwal, detail, dan mirror download.", MonitorPlay, "ready"],
  ["Novel Library", "Novel", "Baca ribuan novel Indonesia & Inggris dari NovelToon — bab penuh, riwayat, dan bookmark.", BookMarked, "ready"],
  ["Nonton Film", "Film", "Nonton film, serial TV, dan live TV gratis dari Plex — langsung di browser.", MonitorPlay, "ready"],
  ["Death Battle", "Versus", "Arsip feats karakter fiksi berbasis bukti dan arena debat versus.", Swords, "ready"],
  ["Samehadaku", "Anime", "Layanan sedang dalam maintenance sementara.", MonitorX, "maintenance"],
];

const CAT_LABEL = {
  Text: "Teks", Developer: "Pengembang", Image: "Gambar", PDF: "PDF", Generator: "Generator",
  Calculator: "Kalkulator", Internet: "Internet", Color: "Warna",
  "Comic Reader": "Komik", Donghua: "Donghua", Anime: "Anime", Versus: "Versus", Novel: "Novel", Film: "Film",
};
const MODES = [
  { id: "produktivitas", label: "Produktivitas & Utilitas", cats: ["Text", "Developer", "Image", "PDF", "Generator", "Calculator", "Internet", "Color"] },
  { id: "hiburan", label: "Hiburan & Media", cats: ["Comic Reader", "Donghua", "Anime", "Versus", "Novel", "Film"] },
];

// ── Logika alat (tidak berubah) ───────────────────────────────────────────
async function runTool(name, value) {
  if (name === "Word Counter") { const words = value.trim() ? value.trim().split(/\s+/).length : 0; return `Words: ${words}\nCharacters: ${value.length}\nCharacters (no spaces): ${value.replace(/\s/g, "").length}\nSentences: ${value.split(/[.!?]+/).filter(x => x.trim()).length}\nParagraphs: ${value.split(/\n\s*\n/).filter(x => x.trim()).length}`; }
  if (name === "Case Converter") return value.toUpperCase() + "\n\n--- lowercase ---\n" + value.toLowerCase() + "\n\n--- Title Case ---\n" + value.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  if (name === "Text Reverser") return [...value].reverse().join("");
  if (name === "Remove Duplicate Lines") return [...new Set(value.split(/\r?\n/))].join("\n");
  if (name === "Slug Generator") return value.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (name === "Lorem Ipsum") return "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";
  if (name === "Text Formatter") return value.split(/\r?\n/).map(x => x.trim().replace(/\s+/g, " ")).filter(Boolean).join("\n");
  if (name === "JSON Formatter") return JSON.stringify(JSON.parse(value), null, 2);
  if (name === "Base64 Encoder / Decoder") return value.startsWith("decode:") ? atob(value.slice(7)) : btoa(unescape(encodeURIComponent(value)));
  if (name === "URL Encoder / Decoder") return value.startsWith("decode:") ? decodeURIComponent(value.slice(7)) : encodeURIComponent(value);
  if (name === "HTML Formatter" || name === "CSS Formatter" || name === "JavaScript Formatter") {
    if (!value.trim()) throw new Error("Masukkan kode yang ingin dirapikan.");
    const plugin = name === "HTML Formatter" ? htmlPlugin : name === "CSS Formatter" ? postcssPlugin : babelPlugin;
    const parser = name === "HTML Formatter" ? "html" : name === "CSS Formatter" ? "css" : "babel";
    return await prettier.format(value, { parser, plugins: [plugin], tabWidth: 2, useTabs: false, semi: true, singleQuote: false });
  }
  if (name === "JWT Decoder") {
    const parts = value.trim().split(".");
    if (parts.length !== 3) throw new Error("JWT harus memiliki tiga bagian: header.payload.signature.");
    const decodePart = (part) => { const normalized = part.replace(/-/g, "+").replace(/_/g, "/"); const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4); return JSON.parse(decodeURIComponent(Array.from(atob(padded)).map(c => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""))); };
    const header = decodePart(parts[0]); const payload = decodePart(parts[1]);
    const exp = payload.exp ? new Date(payload.exp * 1000).toISOString() : null;
    return JSON.stringify({ header, payload, signature: parts[2], expiration: exp, expired: payload.exp ? Date.now() >= payload.exp * 1000 : null, note: "Signature tidak diverifikasi; ini hanya decoder lokal." }, null, 2);
  }
  if (name === "Regex Tester") {
    const lines = value.split(String.fromCharCode(10)); const expression = (lines.shift() || "").trim();
    const lastSlash = expression.lastIndexOf("/");
    if (!expression.startsWith("/") || lastSlash === 0) throw new Error("Baris pertama harus berformat /pola/flags, contoh: /cat/gi. Baris berikutnya adalah teks uji.");
    const source = expression.slice(1, lastSlash); const flags = expression.slice(lastSlash + 1);
    if (!/^[dgimsuvy]*$/.test(flags)) throw new Error("Flags regex tidak valid.");
    const pattern = new RegExp(source, flags); const sample = lines.join(String.fromCharCode(10));
    const scanFlags = pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g";
    const matches = [...sample.matchAll(new RegExp(pattern.source, scanFlags))].map(m => ({ match: m[0], index: m.index, groups: m.groups || null }));
    return JSON.stringify({ pattern: pattern.toString(), valid: true, testedText: sample, matches, count: matches.length }, null, 2);
  }
  if (name === "Hash Generator") {
    if (!value) throw new Error("Masukkan teks yang ingin dibuat hash.");
    if (!globalThis.crypto?.subtle) throw new Error("Web Crypto tidak tersedia. Buka situs melalui HTTPS.");
    const bytes = new TextEncoder().encode(value); const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
    return JSON.stringify({ algorithm: "SHA-256", inputLength: value.length, hash }, null, 2);
  }
  if (name === "HTTP Status Checker") {
    const code = Number(value.trim()); if (!Number.isInteger(code) || code < 100 || code > 599) throw new Error("Masukkan kode status HTTP antara 100 dan 599.");
    const labels = { 100: "Continue", 101: "Switching Protocols", 200: "OK", 201: "Created", 202: "Accepted", 204: "No Content", 301: "Moved Permanently", 302: "Found", 304: "Not Modified", 307: "Temporary Redirect", 308: "Permanent Redirect", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 408: "Request Timeout", 409: "Conflict", 410: "Gone", 413: "Content Too Large", 414: "URI Too Long", 415: "Unsupported Media Type", 418: "I'm a teapot", 422: "Unprocessable Content", 429: "Too Many Requests", 451: "Unavailable For Legal Reasons", 500: "Internal Server Error", 501: "Not Implemented", 502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout", 505: "HTTP Version Not Supported" };
    const category = code < 200 ? "Informational" : code < 300 ? "Success" : code < 400 ? "Redirection" : code < 500 ? "Client Error" : "Server Error";
    return JSON.stringify({ code, status: labels[code] || "Kode status terdaftar/khusus", category, meaning: code < 200 ? "Informasi proses komunikasi." : code < 300 ? "Permintaan berhasil diproses." : code < 400 ? "Terjadi pengalihan atau resource tidak berubah." : code < 500 ? "Periksa permintaan dari sisi klien." : "Terjadi masalah pada server." }, null, 2);
  }
  return "Tool belum tersedia.";
}

const PLACEHOLDER = {
  "DNS Lookup": "Masukkan domain, contoh: example.com",
  "Website Response Checker": "Masukkan URL lengkap, contoh: https://example.com",
  "Link Redirect Checker": "Masukkan link pendek atau link redirect, contoh: https://example.com/short",
  "HTTP Status Checker": "Masukkan kode status, contoh: 404",
  "User Agent Checker": "Tidak perlu input. Tekan tombol pemeriksaan.",
  "IP Lookup": "Tidak perlu input. Tekan tombol pemeriksaan.",
  "HTML Formatter": "Tempel kode HTML di sini...",
  "CSS Formatter": "Tempel kode CSS di sini...",
  "JavaScript Formatter": "Tempel kode JavaScript di sini...",
  "JWT Decoder": "Tempel token JWT lengkap di sini...",
  "Regex Tester": "Baris 1: /pola/flags, contoh /\\d+/g\nBaris berikutnya: teks yang ingin diuji.",
  "Hash Generator": "Masukkan teks yang ingin dibuat hash SHA-256...",
};

const readyCount = tools.filter(t => t[4] === "ready").length;
const offCount = tools.length - readyCount;

function StripButton({ tool, onOpen }) {
  const Icon = tool[3];
  return <button onClick={() => onOpen(tool)}><Icon size={13} strokeWidth={1.5} />{tool[0]}</button>;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [favOnly, setFavOnly] = useState(false);
  const [hideOff, setHideOff] = useState(true);
  const [theme, setTheme] = useState("light");
  const [favorites, setFavorites] = useState([]);
  const [recent, setRecent] = useState([]);
  const [selected, setSelected] = useState(null);
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const searchRef = useRef(null);
  const cardRefs = useRef([]);

  // Muat preferensi lokal sekali di klien.
  useEffect(() => {
    try {
      const t = localStorage.getItem("txd-theme");
      if (t === "dark" || t === "light") setTheme(t);
      setFavorites(JSON.parse(localStorage.getItem("txd-fav") || "[]"));
      setRecent(JSON.parse(localStorage.getItem("txd-recent") || "[]"));
    } catch { /* localStorage tidak tersedia */ }
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem("txd-theme", theme); } catch {} }, [theme]);

  // Shortcut global: / atau Cmd/Ctrl+K memfokuskan pencarian.
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isReady = (t) => t[4] === "ready";

  // Kategori yang punya alat siap pakai, mengikuti urutan domain.
  const catList = useMemo(() => MODES.flatMap(m => m.cats).filter(c => tools.some(t => t[1] === c && isReady(t))), []);

  // Daftar terlihat: pencarian selalu lintas domain (termasuk yang belum tersedia,
  // ditampilkan muted berbadge agar tidak tertukar dengan alat aktif).
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return tools.filter(t => `${t[0]} ${CAT_LABEL[t[1]]} ${t[2]}`.toLowerCase().includes(q));
    if (favOnly) return tools.filter(t => isReady(t) && favorites.includes(t[0]));
    return tools.filter(t => isReady(t) && (category === "all" || t[1] === category));
  }, [query, favOnly, favorites, category]);

  // Kedua domain selalu tampil sebagai grup visual bertumpuk.
  const groups = useMemo(
    () => MODES.map(m => ({ ...m, items: visible.filter(t => m.cats.includes(t[1])) })).filter(g => g.items.length > 0),
    [visible]
  );

  const catCount = (c) => tools.filter(t => isReady(t) && (c === "all" || t[1] === c)).length;

  const offTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tools.filter(t => !isReady(t) && (!q || `${t[0]} ${CAT_LABEL[t[1]]} ${t[2]}`.toLowerCase().includes(q)));
  }, [query]);

  function remember(name) {
    setRecent(prev => {
      const next = [name, ...prev.filter(x => x !== name)].slice(0, 4);
      try { localStorage.setItem("txd-recent", JSON.stringify(next)); } catch {}
      return next;
    });
  }
  function toggleFav(e, name) {
    e.stopPropagation();
    setFavorites(prev => {
      const next = prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name];
      try { localStorage.setItem("txd-fav", JSON.stringify(next)); } catch {}
      return next;
    });
  }

  function openTool(tool) {
    if (tool[4] !== "ready") return;
    remember(tool[0]);
    if (tool[0] === "Komiku") { window.location.href = "/komiku"; return; }
    if (tool[1] === "Comic Reader") { window.location.href = "/comics"; return; }
    if (tool[1] === "Donghua") { window.location.href = "/donghua"; return; }
    if (tool[0] === "Samehadaku") { window.location.href = "/samehadaku"; return; }
    if (tool[0] === "Anoboy") { window.location.href = "/anoboy"; return; }
    if (tool[1] === "Novel") { window.location.href = "/novel"; return; }
    if (tool[1] === "Film") { window.location.href = "/film"; return; }
    if (tool[0] === "Death Battle") { window.location.href = "/versus"; return; }
    if (tool[1] === "Anime") { window.location.href = "/anime"; return; }
    setSelected(tool); setInput(""); setOutput(""); setError("");
  }

  // Navigasi keyboard antar kartu: panah berpindah, Enter membuka.
  function onCardKey(e, idx, tool) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTool(tool); }
    else if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); cardRefs.current[Math.min(idx + 1, visible.length - 1)]?.focus(); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); idx === 0 ? searchRef.current?.focus() : cardRefs.current[idx - 1]?.focus(); }
  }
  function onSearchKey(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); cardRefs.current[0]?.focus(); }
    if (e.key === "Escape") { setQuery(""); e.target.blur(); }
    if (e.key === "Enter" && visible.length > 0) openTool(visible[0]);
  }

  async function execute() {
    if (!selected || busy) return;
    try {
      setBusy(true); setError(""); setOutput("");
      const name = selected[0];
      if (name === "User Agent Checker") {
        const info = { userAgent: navigator.userAgent, platform: navigator.platform || "Tidak terdeteksi", language: navigator.language, languages: navigator.languages, online: navigator.onLine, cookiesEnabled: navigator.cookieEnabled, screen: { width: screen.width, height: screen.height, pixelRatio: devicePixelRatio }, viewport: { width: innerWidth, height: innerHeight } };
        setOutput(JSON.stringify(info, null, 2)); trackUse(name); return;
      }
      if (name === "IP Lookup" || name === "DNS Lookup" || name === "Website Response Checker" || name === "Link Redirect Checker") {
        const action = name === "IP Lookup" ? "ip" : name === "DNS Lookup" ? "dns" : name === "Link Redirect Checker" ? "redirect" : "website";
        const params = new URLSearchParams({ action });
        if (name === "DNS Lookup") params.set("domain", input.trim());
        if (name === "Website Response Checker" || name === "Link Redirect Checker") params.set("url", input.trim());
        const endpoint = name === "Link Redirect Checker" ? "/api/redirect" : "/api/internet";
        const response = await fetch(endpoint + "?" + params.toString());
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Pemeriksaan gagal.");
        setOutput(JSON.stringify(data, null, 2)); trackUse(name); return;
      }
      setOutput(await runTool(name, input)); trackUse(name);
    } catch (e) { setOutput(""); setError(e.message || "Terjadi kesalahan. Coba lagi."); }
    finally { setBusy(false); }
  }

  const byName = (n) => tools.find(t => t[0] === n);

  const renderCard = (tool, idx) => {
    const [name, cat, desc, Icon, status] = tool;
    const off = status !== "ready";
    const pinned = favorites.includes(name);
    return (
      <div
        key={name}
        ref={el => (cardRefs.current[idx] = el)}
        role="button"
        tabIndex={off ? -1 : 0}
        aria-disabled={off}
        className={"tx-card" + (off ? " is-off" : "")}
        onClick={() => openTool(tool)}
        onKeyDown={(e) => onCardKey(e, idx, tool)}
      >
        <span className="tx-ic" aria-hidden="true"><Icon size={17} strokeWidth={1.5} /></span>
        <span className="tx-card-body">
          <b>{name}</b>
          <small>{desc}</small>
        </span>
        <span className="tx-card-foot">
          <em className="tx-cat">{CAT_LABEL[cat]}</em>
          {off
            ? <span className={"tx-badge" + (status === "maintenance" ? " is-maint" : "")}>{status === "maintenance" ? "Maintenance" : "Segera"}</span>
            : <ArrowUpRight className="tx-go" size={14} strokeWidth={1.5} aria-hidden="true" />}
        </span>
        {!off && (
          <button
            className={"tx-pin" + (pinned ? " is-pinned" : "")}
            aria-label={pinned ? `Lepas ${name} dari favorit` : `Jadikan ${name} favorit`}
            aria-pressed={pinned}
            onClick={(e) => toggleFav(e, name)}
          >
            <Star size={14} strokeWidth={1.5} fill={pinned ? "currentColor" : "none"} />
          </button>
        )}
      </div>
    );
  };

  return (
    <main className="tx-home">
      <header className="tx-topbar">
        <div className="tx-bar">
          <a className="tx-wordmark" href="/">TinoXD&nbsp;<span>Tools</span></a>
          <div className="tx-cmd">
            <Search size={15} strokeWidth={1.5} aria-hidden="true" />
            <input
              ref={searchRef}
              aria-label="Cari alat"
              placeholder={`Cari ${readyCount} alat siap pakai…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
            />
            {query
              ? <button className="tx-clear" aria-label="Hapus pencarian" onClick={() => setQuery("")}><X size={14} strokeWidth={1.5} /></button>
              : <kbd>⌘K</kbd>}
          </div>
          <nav className="tx-nav" aria-label="Navigasi utama">
            <a href="#alat">Eksplorasi</a>
            <button className={favOnly ? "is-on" : ""} onClick={() => { setFavOnly(v => !v); setQuery(""); }}>Favorit</button>
            <a href="#tentang">Tentang</a>
            <button className="tx-themebtn" aria-label={theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"} onClick={() => setTheme(t => (t === "dark" ? "light" : "dark"))}>
              {theme === "dark" ? <Sun size={15} strokeWidth={1.5} /> : <Moon size={15} strokeWidth={1.5} />}
            </button>
          </nav>
        </div>
      </header>

      <div className="tx-main">
        <section className="tx-utility" aria-label="Akses cepat">
          <p className="tx-line"><b>{tools.length} alat</b> · <b>{readyCount} siap pakai</b> — gratis, tanpa akun, langsung dari browser.</p>
          {recent.length > 0 && (
            <div className="tx-strip">
              <span>Terakhir digunakan</span>
              {recent.map(n => { const t = byName(n); return t ? <StripButton key={n} tool={t} onOpen={openTool} /> : null; })}
            </div>
          )}
          {favorites.length > 0 && (
            <div className="tx-strip">
              <span>Favorit</span>
              {favorites.map(n => { const t = byName(n); return t ? <StripButton key={n} tool={t} onOpen={openTool} /> : null; })}
            </div>
          )}
        </section>

        {!query && !favOnly && (
          <div className="tx-cats" role="tablist" aria-label="Kategori">
            <button role="tab" aria-selected={category === "all"} className={category === "all" ? "is-active" : ""} onClick={() => setCategory("all")}>
              Semua <span className="tx-n">{catCount("all")}</span>
            </button>
            {catList.map(c => (
              <button key={c} role="tab" aria-selected={category === c} className={category === c ? "is-active" : ""} onClick={() => setCategory(c)}>
                {CAT_LABEL[c]} <span className="tx-n">{catCount(c)}</span>
              </button>
            ))}
          </div>
        )}

        <section className="tx-directory" id="alat" aria-label="Direktori alat">
          {query && <p className="tx-result">{visible.length} hasil untuk “{query}”</p>}
          {favOnly && !query && <p className="tx-result">{visible.length} alat favorit</p>}
          {groups.map(g => (
            <div key={g.id} className="tx-group">
              <div className="tx-group-head">
                <h2>{g.label}</h2>
                <span className="tx-n">{g.items.length} alat</span>
              </div>
              <div className="tx-grid">
                {g.items.map(t => renderCard(t, visible.indexOf(t)))}
              </div>
            </div>
          ))}
          {visible.length === 0 && (
            <div className="tx-empty">
              {favOnly && !query ? "Belum ada favorit — arahkan ke kartu alat lalu klik ikon bintang." : "Tidak ada alat yang cocok. Coba kata kunci lain."}
            </div>
          )}
        </section>

        <section className="tx-soon" aria-label="Alat yang belum tersedia">
          <label className="tx-soon-toggle">
            <input type="checkbox" checked={hideOff} onChange={(e) => setHideOff(e.target.checked)} />
            Sembunyikan yang belum tersedia <span className="tx-n">({offCount})</span>
          </label>
          {!hideOff && (
            <div className="tx-grid tx-grid-soon">
              {offTools.map((t) => renderCard(t, -1))}
            </div>
          )}
        </section>

        <footer className="tx-footer" id="tentang">
          <a className="tx-wordmark" href="/">TinoXD&nbsp;<span>Tools</span></a>
          <p>Kumpulan alat online yang cepat, gratis, dan langsung bisa dipakai — tanpa akun, tanpa instalasi.</p>
          <nav><a href="/dashboard">Dasbor</a><span>© 2026 TinoXD Tools</span></nav>
        </footer>
      </div>

      {selected && (
        <div className="tx-modal-backdrop" onClick={() => setSelected(null)}>
          <section className="tx-modal" role="dialog" aria-modal="true" aria-label={selected[0]} onClick={e => e.stopPropagation()}>
            <div className="tx-modal-top">
              <div>
                <em className="tx-cat">{CAT_LABEL[selected[1]]}</em>
                <h2>{selected[0]}</h2>
              </div>
              <button className="tx-close" aria-label="Tutup" onClick={() => setSelected(null)}><X size={15} strokeWidth={1.5} /></button>
            </div>
            <textarea
              className="tx-input"
              aria-label={"Input untuk " + selected[0]}
              placeholder={PLACEHOLDER[selected[0]] || "Masukkan teks di sini..."}
              value={input}
              onChange={e => setInput(e.target.value)}
              disabled={busy}
            />
            <div className="tx-actions">
              <button className="tx-btn-primary" onClick={execute} disabled={busy}>
                {busy ? "Memproses…" : selected[0] === "IP Lookup" || selected[0] === "User Agent Checker" ? "Periksa sekarang" : "Proses"}
              </button>
              <button className="tx-btn-ghost" onClick={() => { setInput(""); setOutput(""); setError(""); }}>Bersihkan</button>
              {output && <button className="tx-btn-ghost" onClick={() => navigator.clipboard?.writeText(output)}>Salin hasil</button>}
            </div>
            {error && <p className="tx-note is-error">{error}</p>}
            {output && <div className="tx-output">{output}</div>}
            <p className="tx-note">{selected[1] === "Internet" ? "Hasil pemeriksaan diambil saat tombol dijalankan." : "Proses dilakukan langsung di browser kamu."}</p>
          </section>
        </div>
      )}
    </main>
  );
}

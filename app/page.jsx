"use client";
import { useMemo, useState } from "react";
import * as prettier from "prettier/standalone";
import * as htmlPlugin from "prettier/plugins/html";
import * as postcssPlugin from "prettier/plugins/postcss";
import * as babelPlugin from "prettier/plugins/babel";
import { trackUse } from "./lib/stats";
const tools = [
["Word Counter","Text","Hitung kata, karakter, kalimat, dan paragraf.","Aa","ready"],["Case Converter","Text","Ubah teks ke uppercase, lowercase, dan title case.","Tt","ready"],["Text Reverser","Text","Balik urutan karakter dalam teks.","↔","ready"],["Remove Duplicate Lines","Text","Hapus baris teks yang berulang.","≡","ready"],["Slug Generator","Text","Ubah judul menjadi URL slug yang rapi.","#","ready"],["Lorem Ipsum","Text","Buat teks placeholder untuk desain.","¶","ready"],["Text Diff","Text","Bandingkan dua teks dan temukan perbedaannya.","⇄","soon"],["Text Formatter","Text","Rapikan spasi dan format teks.","Tf","ready"],
["JSON Formatter","Developer","Format dan validasi JSON dengan cepat.","{}","ready"],["Base64 Encoder / Decoder","Developer","Encode atau decode string Base64.","64","ready"],["URL Encoder / Decoder","Developer","Encode dan decode komponen URL.","↗","ready"],["HTML Formatter","Developer","Rapikan struktur HTML.","<>","ready"],["CSS Formatter","Developer","Rapikan kode CSS.","#","ready"],["JavaScript Formatter","Developer","Rapikan kode JavaScript.","JS","ready"],["JWT Decoder","Developer","Baca header dan payload JSON Web Token.","◈","ready"],["Regex Tester","Developer","Uji pola regex terhadap teks dan lihat hasil pencocokan.",".*","ready"],["Hash Generator","Developer","Buat hash SHA dari teks menggunakan Web Crypto.","⌘","ready"],
["Image Compressor","Image","Kompres ukuran gambar langsung di browser.","▧","soon"],["Image Resizer","Image","Ubah dimensi gambar dengan mudah.","⤢","soon"],["Image Converter","Image","Konversi format gambar.","◩","soon"],["Image Cropper","Image","Potong gambar sesuai kebutuhan.","▣","soon"],["Image to Base64","Image","Ubah gambar menjadi string Base64.","B","soon"],["Color Picker","Image","Ambil warna dari gambar.","◉","soon"],["QR Scanner","Image","Baca QR code dari gambar.","▦","soon"],
["QR Generator","Generator","Buat QR code dari teks atau tautan.","▦","soon"],["Password Generator","Generator","Buat password acak yang kuat.","**","soon"],["UUID Generator","Generator","Buat identifier UUID unik.","⌗","soon"],["Random Number","Generator","Hasilkan angka acak sesuai rentang.","42","soon"],["Barcode Generator","Generator","Buat barcode untuk kebutuhan produk.","▥","soon"],
["Percentage Calculator","Calculator","Hitung persentase dan perubahan nilai.","%","soon"],["BMI Calculator","Calculator","Kalkulator indeks massa tubuh.","kg","soon"],["Age Calculator","Calculator","Hitung usia dari tanggal lahir.","◷","soon"],["Scientific Calculator","Calculator","Kalkulator matematika ilmiah.","∑","soon"],["Unit Converter","Calculator","Konversi satuan panjang, berat, dan lainnya.","⇌","soon"],["Time Converter","Calculator","Konversi zona dan format waktu.","◴","soon"],
["IP Lookup","Internet","Lihat informasi alamat IP publik.","⌁","ready"],["DNS Lookup","Internet","Periksa record DNS domain.","⌘","ready"],["HTTP Status Checker","Internet","Cari arti kode status HTTP.","↗","ready"],["User Agent Checker","Internet","Lihat informasi browser dan perangkat.","▤","ready"],["Website Response Checker","Internet","Periksa respons sebuah website.","◎","ready"],
["Link Redirect Checker","Internet","Periksa tujuan redirect publik dan riwayat pengalihan link.","↪","ready"],
["HEX / RGB Converter","Color","Konversi warna HEX dan RGB.","◉","soon"],["Gradient Generator","Color","Buat kombinasi gradient CSS.","◒","soon"],["Color Palette","Color","Temukan kombinasi palet warna.","▦","soon"],["Contrast Checker","Color","Periksa kontras warna untuk aksesibilitas.","◐","soon"],
["PDF Merger","PDF","Gabungkan beberapa file PDF.","▤","soon"],["PDF Splitter","PDF","Pisahkan halaman dari dokumen PDF.","⫶","soon"],["PDF to Image","PDF","Ubah halaman PDF menjadi gambar.","▧","soon"],["Image to PDF","PDF","Satukan gambar menjadi dokumen PDF.","▣","soon"],["PDF Metadata","PDF","Lihat metadata dokumen PDF.","ⓘ","soon"],
["Manga Library","Comic Reader","Cari manga, lihat detail, dan jelajahi chapter MangaDex.","漫","ready"],["Komiku","Comic Reader","Jelajahi manga, manhwa, dan manhua dari Komiku.","冊","ready"],["Comic Reader","Comic Reader","Baca chapter manga dengan reader yang nyaman di HP.","▣","ready"],["Donghua Library","Donghua","Jelajahi katalog animasi Tiongkok.","中","ready"],["Anime Library","Anime","Cari anime dan putar video resmi yang mendukung embed.","ア","ready"],["Anoboy","Anime","Nonton anime sub Indo dari anoBoy — jadwal, detail, dan mirror download.","あ","ready"],["Death Battle","Versus","Arsip feats karakter fiksi berbasis bukti dan arena debat versus dengan counter argument.","⚔","ready"],["Samehadaku","Anime","Layanan sedang dalam maintenance sementara.","サ","maintenance"]
];
const cats=["All Tools","Text","Developer","Image","PDF","Generator","Calculator","Internet","Color","Comic Reader","Donghua","Anime","Versus"];
async function runTool(name,value){
 if(name==="Word Counter"){const words=value.trim()?value.trim().split(/\s+/).length:0;return `Words: ${words}\nCharacters: ${value.length}\nCharacters (no spaces): ${value.replace(/\s/g,"").length}\nSentences: ${value.split(/[.!?]+/).filter(x=>x.trim()).length}\nParagraphs: ${value.split(/\n\s*\n/).filter(x=>x.trim()).length}`}
 if(name==="Case Converter")return value.toUpperCase()+"\n\n--- lowercase ---\n"+value.toLowerCase()+"\n\n--- Title Case ---\n"+value.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
 if(name==="Text Reverser")return [...value].reverse().join("");
 if(name==="Remove Duplicate Lines")return [...new Set(value.split(/\r?\n/))].join("\n");
 if(name==="Slug Generator")return value.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 if(name==="Lorem Ipsum")return "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";
 if(name==="Text Formatter")return value.split(/\r?\n/).map(x=>x.trim().replace(/\s+/g," ")).filter(Boolean).join("\n");
 if(name==="JSON Formatter")return JSON.stringify(JSON.parse(value),null,2);
 if(name==="Base64 Encoder / Decoder")return value.startsWith("decode:")?atob(value.slice(7)):btoa(unescape(encodeURIComponent(value)));
 if(name==="URL Encoder / Decoder")return value.startsWith("decode:")?decodeURIComponent(value.slice(7)):encodeURIComponent(value);
 if(name==="HTML Formatter"||name==="CSS Formatter"||name==="JavaScript Formatter"){
  if(!value.trim())throw new Error("Masukkan kode yang ingin dirapikan.");
  const plugin=name==="HTML Formatter"?htmlPlugin:name==="CSS Formatter"?postcssPlugin:babelPlugin;
  const parser=name==="HTML Formatter"?"html":name==="CSS Formatter"?"css":"babel";
  return await prettier.format(value,{parser,plugins:[plugin],tabWidth:2,useTabs:false,semi:true,singleQuote:false});
 }
 if(name==="JWT Decoder"){
  const parts=value.trim().split(".");
  if(parts.length!==3)throw new Error("JWT harus memiliki tiga bagian: header.payload.signature.");
  const decodePart=(part)=>{const normalized=part.replace(/-/g,"+").replace(/_/g,"/");const padded=normalized+"=".repeat((4-normalized.length%4)%4);return JSON.parse(decodeURIComponent(Array.from(atob(padded)).map(c=>"%"+c.charCodeAt(0).toString(16).padStart(2,"0")).join("")));};
  const header=decodePart(parts[0]);const payload=decodePart(parts[1]);
  const exp=payload.exp?new Date(payload.exp*1000).toISOString():null;
  return JSON.stringify({header,payload,signature:parts[2],expiration:exp,expired:payload.exp?Date.now()>=payload.exp*1000:null,note:"Signature tidak diverifikasi; ini hanya decoder lokal."},null,2);
 }
 if(name==="Regex Tester"){
  const lines=value.split(String.fromCharCode(10));const expression=(lines.shift()||"").trim();
  const lastSlash=expression.lastIndexOf("/");
  if(!expression.startsWith("/")||lastSlash===0)throw new Error("Baris pertama harus berformat /pola/flags, contoh: /cat/gi. Baris berikutnya adalah teks uji.");
  const source=expression.slice(1,lastSlash);const flags=expression.slice(lastSlash+1);
  if(!/^[dgimsuvy]*$/.test(flags))throw new Error("Flags regex tidak valid.");
  const pattern=new RegExp(source,flags);const sample=lines.join(String.fromCharCode(10));
  const scanFlags=pattern.flags.includes("g")?pattern.flags:pattern.flags+"g";
  const matches=[...sample.matchAll(new RegExp(pattern.source,scanFlags))].map(m=>({match:m[0],index:m.index,groups:m.groups||null}));
  return JSON.stringify({pattern:pattern.toString(),valid:true,testedText:sample,matches,count:matches.length},null,2);
 }
 if(name==="Hash Generator"){
  if(!value)throw new Error("Masukkan teks yang ingin dibuat hash.");
  if(!globalThis.crypto?.subtle)throw new Error("Web Crypto tidak tersedia. Buka situs melalui HTTPS.");
  const bytes=new TextEncoder().encode(value);const digest=await crypto.subtle.digest("SHA-256",bytes);
  const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  return JSON.stringify({algorithm:"SHA-256",inputLength:value.length,hash},null,2);
 }
 if(name==="HTTP Status Checker"){
  const code=Number(value.trim());if(!Number.isInteger(code)||code<100||code>599)throw new Error("Masukkan kode status HTTP antara 100 dan 599.");
  const labels={100:"Continue",101:"Switching Protocols",200:"OK",201:"Created",202:"Accepted",204:"No Content",301:"Moved Permanently",302:"Found",304:"Not Modified",307:"Temporary Redirect",308:"Permanent Redirect",400:"Bad Request",401:"Unauthorized",403:"Forbidden",404:"Not Found",405:"Method Not Allowed",408:"Request Timeout",409:"Conflict",410:"Gone",413:"Content Too Large",414:"URI Too Long",415:"Unsupported Media Type",418:"I'm a teapot",422:"Unprocessable Content",429:"Too Many Requests",451:"Unavailable For Legal Reasons",500:"Internal Server Error",501:"Not Implemented",502:"Bad Gateway",503:"Service Unavailable",504:"Gateway Timeout",505:"HTTP Version Not Supported"};
  const category=code<200?"Informational":code<300?"Success":code<400?"Redirection":code<500?"Client Error":"Server Error";
  return JSON.stringify({code,status:labels[code]||"Kode status terdaftar/khusus",category,meaning:code<200?"Informasi proses komunikasi.":code<300?"Permintaan berhasil diproses.":code<400?"Terjadi pengalihan atau resource tidak berubah.":code<500?"Periksa permintaan dari sisi klien.":"Terjadi masalah pada server."},null,2);
 }
 return "Tool belum tersedia.";
}
export default function Home(){
 const [query,setQuery]=useState("");const [category,setCategory]=useState("All Tools");const [selected,setSelected]=useState(null);const [input,setInput]=useState("");const [output,setOutput]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);
 const filtered=useMemo(()=>tools.filter(t=>(category==="All Tools"||t[1]===category)&&(`${t[0]} ${t[1]} ${t[2]}`).toLowerCase().includes(query.toLowerCase())),[category,query]);
 const readyCount=tools.filter(t=>t[4]==="ready").length;
 function openTool(tool){if(tool[4]==="maintenance")return;if(tool[0]==="Komiku"){window.location.href="/komiku";return;}if(tool[1]==="Comic Reader"){window.location.href="/comics";return;}if(tool[1]==="Donghua"){window.location.href="/donghua";return;}if(tool[0]==="Samehadaku"){window.location.href="/samehadaku";return;}if(tool[0]==="Anoboy"){window.location.href="/anoboy";return;}if(tool[0]==="Death Battle"){window.location.href="/versus";return;}if(tool[1]==="Anime"){window.location.href="/anime";return;}if(tool[4]!=="ready")return;setSelected(tool);setInput("");setOutput("");setError("");}
 async function execute(){
  if(!selected||busy)return;
  try{
   setBusy(true);setError("");setOutput("");
   const name=selected[0];
   if(name==="User Agent Checker"){
    const info={userAgent:navigator.userAgent,platform:navigator.platform||"Tidak terdeteksi",language:navigator.language,languages:navigator.languages,online:navigator.onLine,cookiesEnabled:navigator.cookieEnabled,screen:{width:screen.width,height:screen.height,pixelRatio:devicePixelRatio},viewport:{width:innerWidth,height:innerHeight}};
    setOutput(JSON.stringify(info,null,2));trackUse(name);return;
   }
   if(name==="IP Lookup"||name==="DNS Lookup"||name==="Website Response Checker"||name==="Link Redirect Checker"){
    const action=name==="IP Lookup"?"ip":name==="DNS Lookup"?"dns":name==="Link Redirect Checker"?"redirect":"website";
    const params=new URLSearchParams({action});
    if(name==="DNS Lookup")params.set("domain",input.trim());
    if(name==="Website Response Checker"||name==="Link Redirect Checker")params.set("url",input.trim());
    const endpoint=name==="Link Redirect Checker"?"/api/redirect":"/api/internet";
    const response=await fetch(endpoint+"?"+params.toString());
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Pemeriksaan gagal.");
    setOutput(JSON.stringify(data,null,2));trackUse(name);return;
   }
   setOutput(await runTool(name,input));trackUse(name);
  }catch(e){setOutput("");setError(e.message||"Terjadi kesalahan. Coba lagi.");}
  finally{setBusy(false);}
 }
 return <main className="tx-home"><div className="tx-wrap">
  <header className="tx-header"><a className="tx-brand" href="/"><span className="tx-mark">T</span><span>TinoXD <b>Tools</b></span></a><nav><a href="#tx-tools">Explore tools</a><a href="/dashboard">Dashboard</a><a href="#tx-about">About</a><span className="tx-online"><i/> All services online</span></nav></header>
  <section className="tx-hero"><div className="tx-hero-copy"><span className="tx-overline">A BETTER WAY TO GET THINGS DONE</span><h1>Everyday tools,<br/><span>made simple.</span></h1><p>Kumpulan alat digital praktis untuk membantu pekerjaan sehari-hari. Gratis, ringan, dan bisa langsung digunakan dari browser.</p><a href="#tx-tools" className="tx-cta">Jelajahi tools <span>↗</span></a></div><aside className="tx-hero-aside"><span className="tx-aside-label">THE COLLECTION</span><strong>{String(tools.length).padStart(2,"0")}</strong><p>TOOLS & UTILITIES</p><div className="tx-aside-line"/><div><b>{readyCount}</b><span> siap digunakan sekarang</span></div></aside></section>
  <section className="tx-directory" id="tx-tools"><div className="tx-section-title"><div><span className="tx-overline">DISCOVER</span><h2>Tool directory</h2><p>Pilih alat yang kamu butuhkan.</p></div><span className="tx-result">{filtered.length} tools</span></div>
   <div className="tx-browser"><label className="tx-search"><span aria-hidden="true">⌕</span><input aria-label="Cari tools" placeholder="Cari tools..." value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Hapus pencarian" onClick={()=>setQuery("")}>×</button>}</label><div className="tx-categories">{cats.map(c=><button key={c} className={category===c?"selected":""} onClick={()=>setCategory(c)}>{c}</button>)}</div></div>
   <div className="tx-grid">{filtered.map((t,i)=><button key={t[0]} className={`tx-tool ${t[4]!=="ready"?"unavailable":""}`} onClick={()=>openTool(t)}><span className="tx-tool-icon">{t[3]}</span><span className="tx-tool-info"><b>{t[0]}</b><small>{t[2]}</small><em>{t[1]}</em></span><span className="tx-tool-arrow">{t[4]==="maintenance"?"Maintenance":t[4]==="ready"?"↗":"—"}</span></button>)}{filtered.length===0&&<div className="tx-empty">Tidak ada tools yang cocok. Coba kata kunci lain.</div>}</div>
  </section>
  <section className="tx-about" id="tx-about"><div><span className="tx-overline">WHY TINOXD TOOLS</span><h2>Less friction.<br/>More done.</h2></div><p>Dibuat untuk hal-hal kecil yang sering menyita waktu. Tanpa akun, tanpa instalasi, dan tanpa proses yang berbelit.</p></section>
  <footer className="tx-footer"><a className="tx-brand" href="/"><span className="tx-mark">T</span><span>TinoXD <b>Tools</b></span></a><span>© 2026 TinoXD Tools</span><span>Simple utilities for everyday work.</span></footer>
 </div>
 {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><section className="modal" role="dialog" aria-modal="true" aria-label={selected[0]} onClick={e=>e.stopPropagation()}><div className="modal-top"><div><div className="tag">{selected[1]} TOOL</div><h2>{selected[0]}</h2></div><button className="close" aria-label="Tutup" onClick={()=>setSelected(null)}>×</button></div><textarea className="tool-input" aria-label={"Input untuk "+selected[0]} placeholder={selected[0]==="DNS Lookup"?"Masukkan domain, contoh: example.com":selected[0]==="Website Response Checker"?"Masukkan URL lengkap, contoh: https://example.com":selected[0]==="Link Redirect Checker"?"Masukkan link pendek atau link redirect, contoh: https://example.com/short":selected[0]==="HTTP Status Checker"?"Masukkan kode status, contoh: 404":selected[0]==="User Agent Checker"||selected[0]==="IP Lookup"?"Tidak perlu input. Tekan tombol pemeriksaan.":selected[0]==="HTML Formatter"?"Tempel kode HTML di sini...":selected[0]==="CSS Formatter"?"Tempel kode CSS di sini...":selected[0]==="JavaScript Formatter"?"Tempel kode JavaScript di sini...":selected[0]==="JWT Decoder"?"Tempel token JWT lengkap di sini...":selected[0]==="Regex Tester"?"Baris 1: /pola/flags, contoh /\\\\d+/g\\nBaris berikutnya: teks yang ingin diuji.":selected[0]==="Hash Generator"?"Masukkan teks yang ingin dibuat hash SHA-256...":"Masukkan teks di sini..."} value={input} onChange={e=>setInput(e.target.value)} disabled={busy}/><div className="action-row"><button className="primary-btn" onClick={execute} disabled={busy}>{busy?"Memeriksa...":selected[0]==="IP Lookup"||selected[0]==="User Agent Checker"?"Check now":"Process"}</button><button className="secondary-btn" onClick={()=>{setInput("");setOutput("");setError("");}}>Clear</button>{output&&<button className="secondary-btn" onClick={()=>navigator.clipboard?.writeText(output)}>Copy result</button>}</div>{error&&<p className="notice" style={{color:"#ff8f9a"}}>{error}</p>}{output&&<div className="tool-output">{output}</div>}<p className="notice">{selected[1]==="Internet"?"Hasil pemeriksaan diambil saat tombol dijalankan.":"Proses dilakukan langsung di browser kamu."}</p></section></div>}
 </main>;
}
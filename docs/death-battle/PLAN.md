# Death Battle Platform — Rencana Implementasi

## Tujuan
Platform untuk komunitas versus battle / powerscaling:
1. **Character Feats Archive** — database karakter dengan feats, hax, abilities, dan bukti terverifikasi.
2. **Death Battle Debate & Counter Argument** — arena debat terstruktur dengan evidence checker.

## Prinsip non-negosiable
- Tidak ada data/bukti karangan. Arsip diluncurkan **kosong**; konten masuk lewat alur kontribusi yang tervalidasi.
- Bedakan canon / non-canon / fan-made / theory.
- Tidak ada verdict berdasarkan popularitas; "bukti belum cukup" adalah jawaban yang sah.
- Tidak ada API key di frontend, tidak ada API karangan.

## Kendala teknis yang ditemukan (Tahap 1)
- Vercel Hobby: tanpa database → data disimpan sebagai JSON di Git ("git as database"), divalidasi saat build.
- Tanpa LLM API key → counter-argument memakai **mesin berbasis aturan** (fallacy checklist), bukan AI.
- Rate-limit build Vercel sedang aktif → push ke GitHub ditahan sampai tahap awal selesai lokal; watcher auto-retry akan men-deploy saat kuota pulih.

## Model data — data/characters/<slug>.json
```json
{
  "name": "...", "slug": "...", "universe": "...",
  "media": "manga|anime|manhwa|novel|comic|game",
  "version": "...",
  "sources": ["..."],
  "feats": [{
    "category": "strength|speed|durability|attack-potency|destructive-capacity|intelligence|stamina|endurance|resistance|regeneration|combat-skill|special",
    "hax": "mind-manipulation|reality-warping|time-manipulation|space-manipulation|soul-manipulation|existence-erasure|causality-manipulation|fate-manipulation|conceptual-manipulation|dimensional-manipulation|power-nullification|sealing|immortality-negation|null",
    "name": "...", "description": "...",
    "evidence": { "sourceTitle": "...", "mediaType": "...", "reference": "...", "url": "https://...", "context": "...", "canon": "canon|non-canon|fan-made|theory" },
    "status": "verified-canon|supported|interpretation|unverified|debunked"
  }],
  "abilities": [{ "name": "...", "function": "...", "limits": "...", "activation": "...", "weakness": "...", "evidence": { "...": "..." }, "status": "..." }]
}
```
Validator (`scripts/validate-characters.mjs`): menolak `verified-canon` tanpa `url`+`reference`; menolak enum di luar daftar; build gagal jika invalid.

## Rute baru (tidak menyentuh fitur lama)
- `/versus` — hub + aturan komunitas
- `/versus/archive` — list + search + filter (media/universe/status)
- `/versus/archive/[slug]` — profil, feats/hax per kategori, badge status, link bukti
- `/versus/debate` — matchup, argument builder, counter engine, evidence checker, verdict, export teks
- `app/api/versus/route.js`, `app/api/versus/[slug]/route.js` — cached read-only

## Badge status verifikasi
| Status | Warna |
|---|---|
| Verified Canon | hijau |
| Supported | biru |
| Interpretation | kuning |
| Unverified | abu-abu |
| Debunked | merah |

## Desain
Dark premium minimalis: token warna existing (`--bg:#090811`, `--purple:#9b70ff`, Space Grotesk), ikon `lucide-react`, layout tabel/daftar padat (bukan grid kartu), tanpa glow/gradient berlebih.

## Alur kontribusi
Form di web → validasi client → JSON siap salin + tombol "Kirim sebagai GitHub Issue" (pre-filled URL, tanpa API key) → review manual → merge.

## Tahapan
1. ✅ Analisis repo
2. Schema + validator + karakter contoh berlabel CONTOH
3. Arsip (list/detail/badge)
4. Evidence checker
5. Debate arena
6. Integrasi arsip ↔ debat
7. Uji keamanan/perf/responsif
8. Deploy (menunggu kuota Vercel)

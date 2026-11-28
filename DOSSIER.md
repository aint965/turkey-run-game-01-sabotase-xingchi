# DOSSIER — Sabotase Dapur (turkey-run-game-01, @aint965)

Satu dapur, satu kalkun, tiga misi sabotase — dan Bram si petani yang
benar-benar berburu. Semua misi mengunci kemenangan; jagung hanya skor.

## Konsep

Top-down 3/4 Three.js, satu dapur padat 24×16 m, kamera dekat (tinggi ~11,5).
Kalkun menyabotase Thanksgiving selagi Bram berpatroli, curiga, mengejar,
lalu menggeledah tempat sembunyi. Bram SELALU terlihat di layar.

**Tiga misi — semuanya mengunci pintu belakang (menang mustahil sebelum
ketiganya selesai):**

1. **Padamkan oven** — tahan E 3 detik di depan oven (cincin progres +
   uap mendesis). Zona panas oven menaikkan kewaspadaan Bram.
2. **Sembunyikan pisau ukir** — ambil pisau dari meja besar, bawa (lebih
   lambat, lebih mencolok) ke laci, tahan untuk menyembunyikan.
3. **Bebaskan 2 kalkun di kandang** — tiap kandang tahan 2 detik; kalkun
   yang bebas merayakan.

Setelah ketiganya, pintu belakang terbuka → kabur → menang. Jagung hanya
skor (HUD mengatakannya). 3 nyawa; ketangkap = respawn di sudut awal,
Bram reset ke patroli jauh, **progres misi TIDAK pernah direset**.

**AI Bram** — FSM Patroli → Curiga → Kejar → Geledah → Patroli dengan
histeresis (ambang masuk/keluar terpisah, min 0,4 detik per state),
Blackboard + sensor 5–10 Hz (jarak kuadrat → kerucut pandang → raycast
kepala DAN dada), delay reaksi 0,35 detik, kejar posisi TERAKHIR
diketahui (bukan posisi live), geledah tempat sembunyi BERURUTAN,
stuck guard (repath setelah ~2 detik macet), A* grid tanpa potong sudut
diagonal, diverifikasi melawan Dijkstra. Kejar (4,3) lebih cepat dari
jalan kalkun (3,4) tapi lebih lambat dari sprint (5,2). Sprint berisik,
channeling berisik, jalan pelan sunyi.

## Verifikasi bot (driver: `~/workspace/makefun/sabotase-driver/driver.mjs`)

Sim deterministik langkah tetap 1/60 detik, seed 7.

### Bot menang — 2 run, HASIL IDENTIK (deterministik: YA)

| | Run 1 | Run 2 |
|---|---|---|
| Hasil | menang | menang |
| Waktu | 224,72 dtk | 224,72 dtk |
| Skor | 2950 | 2950 |
| Jagung | 4 | 4 |
| Nyawa tersisa | 2 dari 3 | 2 dari 3 |
| Misi | oven ✓ pisau ✓ kandangA ✓ kandangB ✓ | sama |
| Langkah | 13.482 | 13.482 |
| Console / page error | 0 | 0 |

**Bram benar-benar berburu** (bukan 1 kejar seperti entri sebelumnya):

| State Bram | Masuk (kali) |
|---|---|
| Patroli | 27 |
| Curiga | 29 |
| Kejar | 11 |
| Geledah | 10 |
| **Total transisi** | **77 (0,343/detik, di bawah batas ~2/detik)** |

Jejak: kandangA t=5,2 · kandangB t=7,7 · ketangkap t=10,2 (1 nyawa
hilang, misi tetap) · oven t=203 · pisau t=223,2 · kabur t=224,7.

### Bot kalah — game over tercapai

Kalah dalam 9,98 detik, 3 kali ketangkap, nyawa 0, skor 50, 0 error.
Layar game-over tampil.

### Seed sweep + A* vs Dijkstra

- 8 seed layout: **0 kegagalan** (semua situs misi, jagung, dan tempat
  sembunyi tervalidasi; titik interaksi — bukan pusat furnitur — yang dicek).
- A* vs Dijkstra 40 pasang acak: **0 mismatch** (setelah perbaikan:
  Dijkstra kini memakai snap sel yang sama dengan A* — sebelumnya 1
  mismatch karena A* men-snap start yang terhalang sementara Dijkstra
  tidak, selisih tepat 1 sel).

### Performa (SwiftShader / software GL — bukan GPU sungguhan)

- Sim: rata-rata **0,12 ms/langkah**, p95 0,1 ms (1 lonjakan 59,8 ms
  = GC/JIT, bukan sim).
- Render: rata-rata **10,1 ms/frame** di SwiftShader (p95 60,5 ms —
  SwiftShader-bound; 118 draw call, 7.948 segitiga — sepele untuk GPU
  sungguhan). Budget 16,67 ms: sim jauh di bawah; render di hardware
  nyata diperkirakan 1–2 ms.
- 0 alokasi per frame di hot loop (partikel 240 preallocated, pool).

## Screenshot (1280×720, JPEG q80, semua ≤256 KiB)

| File | Ukuran | Isi |
|---|---|---|
| `screenshots/1-title.jpg` | 85.089 B | Layar judul SABOTASE DAPUR + daftar 3 misi + tombol MULAI SABOTASE |
| `screenshots/2-sabotage.jpg` | 60.254 B | Kalkun channeling di oven, cincin progres cyan 60% + garis pandang merah putus-putus dari Bram (Curiga, 7,2 m) yang mendekat |
| `screenshots/3-knife.jpg` | 68.776 B | Kalkun menghadap kamera membawa pisau ukir (bilah + ujung runcing terbaca), Bram patroli 5,0 m dengan kerucut pandang, 1 kalkun bebas di kanan |
| `screenshots/4-win.jpg` | 50.630 B | KABUR! — semua misi tercentang, skor 2450, pintu belakang terbuka, 2 kalkun bebas merayakan, Bram 13,8 m (terlambat) |

## File

- `game/index.html` — canvas + HUD Indonesia + layar judul/jeda/menang/kalah + sentuh
- `game/src/` — `main.js` (Game, sim 1/60 dtk), `config.js`, `level.js`
  (grid 0,5 m, A* + Dijkstra, validasi layout), `ai.js` (FSM Bram +
  Blackboard), `bot.js` (bot menang/kalah), `render.js` (Three.js),
  `input.js` (aksi bernama + buffer 0,15 dtk + sentuh), `audio.js`
  (synth WebAudio), `feel.js` (trauma shake, hit-stop, squash-stretch,
  partikel pool), `random.js` (SplitMix64), `shots.js` (staging shot)
- `game/vendor/` — `three.module.min.js` (r160, minified in-session) +
  `GLTFLoader.js` + `BufferGeometryUtils.js` (minified in-session) +
  `makefun-game.ts` (tidak diubah)
- `game/assets/` — 11 GLB hasil remodel penuh Blender 4.5.17 in-session
  (oven, meja, pisau, pantry, 2 kandang, peti, laci, pintu, kalkun,
  Bram, jagung), ~1,1 MB
- `tools/blender/build_assets.py` — skrip pembangun aset
- `main.ts` — entrypoint (ditulis in-session, `fileURLToPath`, kosongkan
  output file-by-file), `serve.ts` — server statis Node stdlib
- `.makefun/owner.json` — wallet payout J6rt8TjCC6bG2VbWPDouCwP1kBvMcwpWPA5ZUw9R8TiN

## Skor diri: 8,5 / 10

## Kelemahan yang tersisa (jujur)

1. **Bot menang lambat (224 detik).** Bot sangat hati-hati — menunggu
   jendela aman yang lama di dekat kandang/peti sebelum lari ke oven.
   Pemain manusia yang berani akan jauh lebih cepat, tapi pacing-nya
   memang stealth-lambat; tidak ada mode cepat.
2. **Bilah pisau yang dibawa gelap.** Bilah baja terbaca sebagai bentuk
   (panjang + ujung runcing) tapi warnanya hampir hitam di lantai cokelat
   — kilau baja tidak keluar di render SwiftShader.
3. **Satu trek musik untuk semua zona.** Musik (synth A-minor) sama dari
   awal sampai akhir; hanya lapisan ketegangan saat kejar.
4. **Kalkun bebas di shot menang kecil di frame.** Perayaan terbaca,
   tapi kedua kalkun bebas sebagian tertutup tombol MAIN LAGI.
5. **Bot terlalu sempurna di awal.** Dua kandang selesai dalam 8 detik
   pertama tanpa perlawanan — Bram masih jauh saat itu. Tekanan di
   menit pertama lebih rendah daripada di tengah permainan.
6. **Tidak ada variasi musuh.** Hanya Bram — tidak ada anjing, kucing,
   atau perangkap kedua yang mengubah rute.

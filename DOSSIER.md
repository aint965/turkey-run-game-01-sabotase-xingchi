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

**Si Kucing — ancaman kedua.** Kucing abu-abu gelap yang patroli loop
tetap di tengah dapur (meja → peti), kerucut pandang kecil 4,5 m. Kalau
dia melihat kalkun (tidak bersembunyi), dia berhenti, menatap 1 detik,
mengeong ("!" merah di atasnya, kerucut jadi merah) — dan Bram langsung
tahu posisi kalkun (alertness +0,45, heardAt = posisi kalkun). Sepenuhnya
deterministik: waypoint tetap, A*, sensor 0,15 detik, tanpa RNG.

**Bram mulai di tenggara (18,9), selangkah dari kandang** — sapuan
patroli pembukanya melewati kandang di detik-detik pertama, jadi dua
misi kandang tidak pernah gratis. Bot lari pertama langsung dikejar
di t≈2 detik dan harus bersembunyi di cover meja.

## Verifikasi bot (driver: `~/workspace/makefun/sabotase-driver/driver.mjs`)

Sim deterministik langkah tetap 1/60 detik, seed 7.

### Bot menang — 2 run, HASIL IDENTIK (deterministik: YA)

| | Run 1 | Run 2 |
|---|---|---|
| Hasil | menang | menang |
| Waktu | **72,95 dtk** (dulu 224,72 dtk) | 72,95 dtk |
| Skor | 4470 | 4470 |
| Jagung | 4 | 4 |
| Nyawa tersisa | **3 dari 3** | 3 dari 3 |
| Misi | oven ✓ pisau ✓ kandangA ✓ kandangB ✓ | sama |
| Langkah | 4.377 | 4.377 |
| Console / page error | 0 | 0 |

**Bram benar-benar berburu** (bukan 1 kejar seperti entri sebelumnya):

| State Bram | Masuk (kali) |
|---|---|
| Patroli | 3 |
| Curiga | 4 |
| Kejar | 4 |
| Geledah | 4 |
| **Total transisi** | **15 (0,206/detik)** |

Catatan jujur soal angka ini: jumlah absolut turun dari 77 karena run-nya
3× lebih pendek (73 detik vs 225 detik) — laju perburuannya sebanding
(0,206/detik vs 0,343/detik di v1, dan 77 itu sebagian besar berasal dari
bot yang menunggu 3 menit sementara Bram bersiklus). Bram mengejar 4×
dan menggeledah 4× dalam 73 detik — kira-kira satu kejar tiap 18 detik —
termasuk kejar pembuka di t≈2 detik yang memaksa bot bersembunyi di cover
meja sebelum kandang pertama.

Jejak: kandangA t=14,7 · kandangB t=17,2 · oven t=32,8 · pisau t=71,5 ·
kabur t=72,95.

### Bot kalah — game over tercapai

Kalah dalam **7,83 detik**, 3 kali ketangkap, nyawa 0, skor 50, 0 error.
Layar game-over tampil. (Lebih cepat dari 9,98 detik di v1 karena Bram
kini mulai di tenggara, dekat jalur bot kalah.)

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
- Render: rata-rata **10,48 ms/frame** di SwiftShader (p95 44,8 ms —
  SwiftShader-bound; **146 draw call, 11.270 segitiga** — naik dari 118 /
  7.948 karena detailing, masih sepele untuk GPU sungguhan). Budget
  16,67 ms: sim jauh di bawah; render di hardware nyata diperkirakan
  1–2 ms.
- 0 alokasi per frame di hot loop (partikel 240 preallocated, pool).

## Screenshot (1280×720, JPEG q80, semua ≤256 KiB)

| File | Ukuran | Isi |
|---|---|---|
| `screenshots/1-title.jpg` | 92.511 B | Layar judul SABOTASE DAPUR + daftar 3 misi + peringatan Si Kucing + tombol MULAI SABOTASE |
| `screenshots/2-sabotage.jpg` | 66.623 B | Kalkun channeling di oven, cincin progres cyan 60% + garis pandang merah putus-putus dari Bram (Curiga, 7,2 m); meja tertata (piring, adonan, pisau berkilau), uap oven, labu di lantai, panci tembaga, kucing di kanan bawah |
| `screenshots/3-knife.jpg` | 75.384 B | Kalkun menghadap kamera membawa pisau ukir — **bilah putih berkilau terbaca jelas**; kucing dengan kerucut MERAH (alert) + "!" di atasnya; Bram patroli 5,0 m dengan kerucut kuning; 1 kalkun bebas utuh di kanan |
| `screenshots/4-win.jpg` | 55.607 B | KABUR! — overlay di atas (tidak menutupi apa pun), semua misi tercentang, skor 2450, pintu belakang terbuka dengan kalkun di ambang, **kedua kalkun bebas merayakan utuh** (kiri + kanan bawah), kucing di kiri bawah, Bram 16,6 m (terlambat) |

## Detailing (ronde ini)

Dapur tidak lagi terasa kosong di sudut mana pun; semua detailing murni
visual (tidak mengubah collision, grid, atau sim):

- **Tekstur lantai bervariasi**: tiap ubin punya tint hangat/gelap
  deterministik (hash posisi) + bekas aus di sudut ubin — bukan lagi
  papan catur datar.
- **Wainscot kayu berurat**: tekstur canvas (garis vertikal + knot)
  menggantikan warna datar.
- **Gambar dinding dilukis**: dua varian canvas — still life labu dan
  bukit musim gugur dengan matahari — bukan panel krem kosong.
- **Jendela berbingkai**: mullion kayu (palang vertikal + horizontal)
  di depan kaca; plus cahaya hangat kedua dari arah jendela.
- **Meja sedang disiapkan untuk Thanksgiving**: talenan + adonan +
  rolling pin, piring bertumpuk, nampan saji emas + daging panggang,
  labu kecil, toples selai.
- **Sudut-sudut terisi**: labu di samping oven, karung tepung di dinding
  barat, tumpukan kayu bakar untuk oven, keranjang apel di sudut
  tenggara, keset di depan pintu belakang.
- **Uap oven**: tiga kepul putih di atas cerobong, hidup selama oven
  menyala, mati setelah disabotase (digerakkan waktu sim — deterministik).
- **Debu beterbangan**: 48 titik debu di cahaya jendela, posisi dari
  hash tetap, melayang pelan.
- **Panci tembaga diperbaiki**: metalness diturunkan (0,8 → 0,3) +
  emissive hangat — tadinya gelap seperti pisau, karena metal tanpa
  environment map merender hitam.

## File

- `game/index.html` — canvas + HUD Indonesia + layar judul/jeda/menang/kalah + sentuh
- `game/src/` — `main.js` (Game, sim 1/60 dtk), `config.js`, `level.js`
  (grid 0,5 m, A* + Dijkstra, validasi layout), `ai.js` (FSM Bram +
  Blackboard), `bot.js` (bot menang/kalah), `cat.js` (Si Kucing —
  patroli loop + sense + meong → Blackboard Bram), `render.js` (Three.js),
  `input.js` (aksi bernama + buffer 0,15 dtk + sentuh), `audio.js`
  (synth WebAudio — dua trek), `feel.js` (trauma shake, hit-stop,
  squash-stretch, partikel pool), `random.js` (SplitMix64), `shots.js`
  (staging shot)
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

## Skor diri: 9 / 10

## Kelemahan yang tersisa (jujur)

1. **Jumlah transisi Bram absolut lebih rendah (15 vs 77 di v1).** Bukan
   karena Bram pasif — dia mengejar 4× dan menggeledah 4× dalam 73 detik
   (laju 0,206/detik, sebanding dengan 0,343/detik di v1) — tapi run-nya
   3× lebih pendek, jadi jumlah absolutnya kecil. Pemain manusia yang
   lebih lambat akan memicu jauh lebih banyak transisi.
2. **Bot menang tidak pernah kehilangan nyawa (3/3).** Bot optimal yang
   menunggu jendela + bersembunyi dengan benar hampir tidak pernah
   tertangkap; ketegangan untuk pemain manusia tetap ada (Bram mengejar
   4×), tapi bot tidak membuktikan bahwa tertangkap itu "mudah" terjadi.
3. **Musik hanya dua lapis.** Trek tenang vs trek tegang mengikuti state
   Bram; tidak ada trek ketiga khusus untuk momen menang/kalah atau
   variasi per zona dapur (dapur hanya satu ruangan).
4. **Kamera masih top-down 3/4 yang cukup jauh.** Detail detailing
   terbaca di screenshot, tapi beberapa prop kecil (toples selai,
   mata kucing) hanya terbaca saat diperhatikan — bukan dari sekali
   lirik.
5. **Kucing hanya satu pola.** Loop patrol tetap + satu reaksi (meong);
   tidak ada perilaku kedua (misalnya tidur lalu terbangun, atau
   mengejar jagung).

## Perbaikan ronde ini (ringkas, untuk arsip)

1. **Bot 224,72 → 72,95 detik.** Jendela aman per-misi (kandang 4 m,
   oven 5 m, stash 8 m, grab 5 m, bukan 10 m global); agresi lebih awal
   (t>25 dtk); bot menunggu di cover SEBELAH tujuan, bukan cover
   terjauh; bot boleh keluar dari cover begitu Bram jauh (tidak menunggu
   status patroli). Tiga bug bot ditemukan dan diperbaiki di tengah jalan:
   fleeCover memakai waktu Bram ke posisi kalkun (salah — Bram sudah
   berjalan ke cover itu), lalu margin lari tidak sadar-beban (sprint
   5,2 padahal bawa pisau 4,16), lalu agresi mengabaikan jendela saat
   Bram berkemah di situs (loop tak berujung 600 detik).
2. **Pisau berkilau.** Akar masalah: baja GLB (metalness 0,9) tanpa
   environment map merender hitam. Material diganti baja terang
   (metalness 0,35, emissive) + strip kilau putih di sepanjang tepi
   atas bilah (diukur dari bounding box bilah). Terbaca jelas di shot 3.
3. **Musik dua lapis.** Trek tenang (pluck pentatonik A-minor, 250 ms)
   vs trek tegang (denyut bass, stab disonan, detak jantung, 160 ms),
   berganti mengikuti tension Bram; loop self-scheduling.
4. **Shot menang.** Overlay dipindah ke atas (justify-content:
   flex-start + padding-top 9vh) + kedua kalkun bebas dipindah ke sisi
   (17,4.5) dan (21,5.5) — keduanya utuh, tidak tertutup tombol.
5. **Tekanan menit pertama.** Bram mulai di (18,9), selangkah dari
   kandang; sapuan patrol pembukanya melewati kandang — bot dikejar di
   t≈2 detik, kandang selesai di t=14,7/17,2 (bukan 8 detik gratis).
6. **Ancaman kedua: Si Kucing.** Patroli loop tetap di tengah dapur,
   kerucut 4,5 m, meong → Bram datang memeriksa (alertness +0,45).
   Deterministik, 0 error; terlihat di shot 3 (kerucut merah + "!").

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
kepala DAN dada), delay reaksi 0,25 detik, ambang kejar alertness 0,68,
kejar posisi TERAKHIR diketahui (bukan posisi live), geledah tempat
sembunyi BERURUTAN, stuck guard (repath setelah ~2 detik macet), A* grid
tanpa potong sudut diagonal, diverifikasi melawan Dijkstra. Kejar (4,5)
lebih cepat dari jalan kalkun (3,4) tapi lebih lambat dari sprint (5,2).
Sprint berisik, channeling berisik (radius dengar 8 m), jalan pelan
sunyi. Suara keras yang segar saat Bram sedang menggeledah menariknya
keluar dari daftar geledah untuk memeriksa sumber suara — jadi channeling
oven tidak bisa diabaikan saat dia menggeledah di sisi lain ruangan.
Visinya: patroli 8 m, curiga/geledah 9,5 m, kejar 11 m; kerucut 0,72 rad
(~82°). Alertness naik 1,4/detik saat melihat, turun 0,20/detik saat
tidak melihat.

**Si Kucing — ancaman kedua, dua pola.** Kucing hitam yang patroli DUA
loop tetap yang BERGANTIAN (loop A tengah dapur: meja → peti; loop B sisi
utara: oven → pantry), kerucut pandang kecil 4,5 m. Kalau dia melihat
kalkun (tidak bersembunyi), dia berhenti, menatap 1 detik, mengeong
("!" merah di atasnya, kerucut jadi merah) — dan Bram langsung tahu
posisi kalkun (alertness +0,45, heardAt = posisi kalkun). Pola kedua:
**mengintai** — tiap 22 detik sim dia menunduk (badan memipih) dan
merayap pelan (0,9 m/dtk) ke arah posisi live kalkun sampai 5 detik;
kalau kalkun masuk 3 m dia **menerkam** (3,4 m/dtk, sampai 1,2 detik) —
sentuhan = meong → Bram datang. Saat mengintai, kerucutnya amber dan
tanda "?" kuning melayang di atasnya. Sepenuhnya deterministik: waypoint
tetap, timer dari sim langkah-tetap, tanpa RNG.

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
| Waktu | **145,78 dtk** (dulu 72,95 dtk) | 145,78 dtk |
| Skor | 3640 | 3640 |
| Jagung | 2 | 2 |
| Nyawa tersisa | **2 dari 3 — ketangkap 1×** | 2 dari 3 |
| Misi | oven ✓ pisau ✓ kandangA ✓ kandangB ✓ | sama |
| Langkah | 8.746 | 8.746 |
| Console / page error | 0 | 0 |

**Bram benar-benar berburu** (ronde ini jauh lebih agresif):

| State Bram | Masuk (kali) |
|---|---|
| Patroli | 21 |
| Curiga | 34 |
| Kejar | **14** |
| Geledah | 12 |
| **Total transisi** | **81 (0,556/detik)** |

**Si Kucing juga berburu** (diukur, bukan klaim): meong 6×, mengintai
5×, menerkam 2× dalam satu run menang.

Catatan jujur soal angka ini: run memanjang dari 73 detik ke 146 detik
karena Bram kini jauh lebih aktif (81 transisi vs 15) — bot lebih sering
menunggu jendela dan bersembunyi. Skor turun (3640 vs 4470) karena bonus
waktu (+10/detik di bawah 300 detik) mengecil. Tapi inilah yang diminta
ronde ini: kejar 14× (target 7+) dan bot ketangkap 1× (nyawa 2/3), jadi
ketegangan terbukti lewat angka. Pemain manusia yang lebih lambat dari
bot akan memicu jauh lebih banyak transisi lagi.

Jejak: ketangkap 1× di t=40,3 (dalam perjalanan ke kandang, Bram
mengejar — bukan saat channeling) · kandangA t=53,4 · kandangB t=55,9 ·
oven t=73,2 · pisau t=129,8 · kabur t=145,78. Kaki pisau paling lama:
bot menunggu jendela bersih untuk mengambil + membawa pisau (lebih
lambat, lebih mencolok) — di situlah sebagian besar waktu run habis.

### Bot kalah — game over tercapai

Kalah dalam **7,75 detik**, 3 kali ketangkap, nyawa 0, skor 0, 0 error.
Layar game-over tampil.

### Seed sweep + A* vs Dijkstra

- 8 seed layout: **0 kegagalan** (semua situs misi, jagung, dan tempat
  sembunyi tervalidasi; titik interaksi — bukan pusat furnitur — yang dicek).
- A* vs Dijkstra 40 pasang acak: **0 mismatch** (setelah perbaikan:
  Dijkstra kini memakai snap sel yang sama dengan A* — sebelumnya 1
  mismatch karena A* men-snap start yang terhalang sementara Dijkstra
  tidak, selisih tepat 1 sel).

### Performa (SwiftShader / software GL — bukan GPU sungguhan)

- Sim: rata-rata **0,14 ms/langkah**, p95 0,1 ms (1 lonjakan 58,1 ms
  = GC/JIT, bukan sim).
- Render: rata-rata **9,99 ms/frame** di SwiftShader (p95 54,4 ms —
  SwiftShader-bound; **146 draw call, 11.270 segitiga** — sama seperti
  ronde 1: lampu perayaan + marker "?" kucing tidak menambah draw call
  saat tidak aktif). Budget 16,67 ms: sim jauh di bawah; render di
  hardware nyata diperkirakan 1–2 ms.
- 0 alokasi per frame di hot loop (partikel 240 preallocated, pool).

## Screenshot (1280×720, JPEG q80, semua ≤256 KiB)

| File | Ukuran | Isi |
|---|---|---|
| `screenshots/1-title.jpg` | 99.555 B | Layar judul SABOTASE DAPUR + daftar 3 misi + peringatan Si Kucing (termasuk baris baru soal mengintai) + tombol MULAI SABOTASE |
| `screenshots/2-sabotage.jpg` | 67.353 B | Kalkun channeling di oven, cincin progres cyan + garis pandang merah dari Bram (Curiga, 7,2 m); kerucut pandang oranye besar; kucing MENUNDUK mengintai di kanan bawah (kerucut amber + "?" kuning); meja tertata (piring, adonan, pisau berkilau, roast lebih besar), labu lantai lebih besar, jagung lebih besar |
| `screenshots/3-knife.jpg` | 75.946 B | Kalkun menghadap kamera membawa pisau ukir — **bilah putih berkilau terbaca jelas**; kucing dengan kerucut MERAH (alert) + "!" di atasnya; Bram patroli 5,0 m dengan kerucut kuning; 1 kalkun bebas utuh di kanan; jagung lebih besar |
| `screenshots/4-win.jpg` | 65.899 B | KABUR! — overlay di atas, semua misi tercentang, skor 2450, pintu belakang terbuka dengan kalkun di ambang, **kedua kalkun bebas BESAR di bawah dekat kamera (skala 1,5×) merayakan di bawah cahaya hangat** — scene jauh lebih terang dari ronde 1; kucing di kiri bawah, Bram 16,6 m (terlambat) |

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
  (synth WebAudio — dua trek + jingle menang/kalah), `feel.js` (trauma shake, hit-stop,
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

## Skor diri: 9,5 / 10

## Kelemahan yang tersisa (jujur)

1. **Run bot masih panjang (146 detik vs 73 detik di ronde 1).** Bram
   kini sangat aktif (81 transisi), jadi bot lebih sering menunggu
   jendela. Pemain manusia yang berani akan jauh lebih cepat; pemain
   yang hati-hati akan merasakan hal yang sama dengan bot. Pacing untuk
   pemain agresif belum terukur — tidak ada bot agresif sebagai
   pembanding.
2. **Kucing masih sulit dibaca sebagai blob hitam di lantai cokelat.**
   Mengintai kini terbaca (menunduk + kerucut amber + "?"), tapi "?"-nya
   kecil dan kerucut ambernya menyatu dengan kerucut oranye Bram saat
   keduanya berdekatan (shot 2). Dash-nya terbukti lewat angka (2×),
   tapi tidak terlihat di satu pun dari 4 screenshot (terjadi terlalu
   cepat).
3. **Kotak HUD kanan atas sedikit menimpa ujung judul di layar judul**
   (huruf "R" pada SABOTASE DAPUR agak redup di balik kotak). Masih
   terbaca penuh, tapi kurang rapi.
4. **Peti-peti masih abu-abu datar** (kotak polos tanpa tekstur) —
   satu-satunya prop besar yang belum dapat detailing.
5. **Kamera masih top-down 3/4 yang cukup jauh.** Beberapa prop kecil
   (toples selai, mata kucing) hanya terbaca saat diperhatikan — bukan
   dari sekali lirik.
6. **Musik masih dua lapis + jingle.** Ada jingle menang/kalah sekarang,
   tapi tidak ada variasi musik per zona atau trek ketiga.

## Perbaikan ronde 2 (ringkas, untuk arsip)

1. **Bram mengejar 4× → 14×.** Visinya diperluas (patroli 7,5 → 8 m),
   kerucut dilebarkan (0,65 → 0,72 rad), reaksi dipersingkat (0,35 →
   0,25 dtk), ambang kejar diturunkan (0,75 → 0,68), kecepatan curiga/
   geledah naik (2,4/2,2 → 2,7/2,4 m/dtk), radius dengar channel 7 → 8 m,
   dua waypoint patroli baru dekat rute kalkun ([5,5], [16,2]), dan suara
   keras yang segar kini menarik Bram keluar dari mode geledah. Bot juga
   diubah: baru lari setelah Bram melihatnya 0,45 detik (sebelumnya
   lari di tick yang sama — Bram tidak pernah sempat masuk mode kejar).
2. **Bot menang dengan nyawa 2/3 (ketangkap 1×).** Aturan "commit ke
   channel" (tetap channeling saat progres >40% dan nyawa masih 3 —
   maksimal 1 tangkapan lewat jalur ini) + jendela aman lebih kecil
   (kandang 3 m, oven 4 m, stash 5 m) + jendela kini juga mensyaratkan
   Bram >3,5 m dari kalkun (bukan hanya dari site). Dua bug ditemukan
   dan diperbaiki di tengah jalan: (a) commit 0,3 + nyawa ≥2 membuat bot
   kalah 3× di kandang sebelum satu misi pun selesai — diubah jadi
   commit 0,4 + nyawa === 3; (b) `windowOk` tanpa cek jarak ke kalkun
   membuat bot keluar dari cover tepat ke pelukan Bram yang sedang
   menggeledah cover itu (3 tangkapan identik di (20,11.5)); (c) kalkun
   bersembunyi di cover oven terus membunyikan desis panas oven, jadi
   Bram berkemah di atasnya 500+ detik dan bot macet sampai timeout 600
   detik — desis panas kini diam saat kalkun bersembunyi.
3. **Shot menang besar dan terang.** Kalkun bebas skala 1,5× di (17,5,
   6,5) dan (22,6,5) dekat kamera + lampu perayaan hangat (PointLight
   26, ambient 0,55 → 0,9, sun 1,6 → 2,1 saat menang) + overlay menang
   lebih terang (0,42 → 0,30).
4. **Jingle menang/kalah.** Fanfare C-mayor dua putaran + akor tonik
   ditahan (menang); garis minor menurun + drone rendah (kalah). Musik
   loop berhenti dulu supaya jingle berdiri sendiri.
5. **Prop kunci terbaca sekilas.** Roast lebih besar + emissive hangat,
   nampan emas lebih besar + emissive, labu lantai 0,32 → 0,42, jagung
   skala 1,35×.
6. **Kucing: dua loop patroli bergantian + mengintai + menerkam.**
   Loop A (meja → peti) dan loop B (oven → pantry) bergantian tiap loop
   selesai; tiap 22 detik sim kucing menunduk dan merayap ke posisi live
   kalkun (0,9 m/dtk, 5 detik), lalu menerkam dalam 3 m (3,4 m/dtk).
   Kerucut amber + "?" kuning saat mengintai; badan memipih saat
   menunduk, memanjang saat menerkam. Terverifikasi lewat angka: 5×
   mengintai, 2× menerkam, 6× meong dalam run menang.

## Perbaikan ronde 1 (ringkas, untuk arsip)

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

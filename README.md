# 🦃 Sabotase Dapur — Kalkun Kabur dari Dapur

[![make.fun](https://img.shields.io/badge/make.fun-turkey--run--game--01-orange)](https://make.fun/bounty/turkey-run-game-01)
[![make.fun bounty](https://img.shields.io/badge/bounty-%24250-green)](https://make.fun/bounty/turkey-run-game-01)
[![make.fun entry](https://img.shields.io/badge/entry-Sabotase%20Dapur-blue)](https://make.fun/bounty/turkey-run-game-01)

Satu dapur, satu kalkun, satu petani yang sangat serius soal Thanksgiving. **Sabotase Dapur** adalah game stealth sabotase 3D (Three.js, kamera 3/4 dari atas) untuk kompetisi [turkey-run-game-01](https://make.fun/bounty/turkey-run-game-01).

## Cara main

Kalkunmu harus merusak semua persiapan Thanksgiving, lalu kabur lewat pintu belakang. **Ketiga misi harus selesai** sebelum pintu terbuka:

1. **Padamkan oven** — tahan E di depan oven 3 detik. Uapnya berisik, Bram bisa dengar!
2. **Sembunyikan pisau ukir** — ambil pisau di meja besar, bawa ke laci. Membawa pisau membuatmu lambat dan lebih terlihat.
3. **Bebaskan 2 kalkun di kandang** — tahan E di tiap kandang 2 detik. Mereka merayakan kebebasan dengan berlari ke pintu.

🌽 Jagung hanya menambah skor — **bukan** syarat menang.

**Bram si petani** patroli, curiga, mengejar, lalu menggeledah tempat sembunyimu. Lari (Shift) itu berisik; jalan pelan itu aman. Jongkok (C) di balik perabot dan diam: dia tidak bisa melihatmu. Ketangkap 3 kali = tamat. Misi yang sudah selesai **tetap tersimpan** saat ketangkap.

## Kontrol

WASD / panah: gerak · Shift: lari (berisik) · E: aksi / tahan · C: jongkok & sembunyi · P: jeda · M: suara · R: ulang. Sentuh: joystick + tombol di layar.

## Teknologi

- Three.js r160 (di-vendor di `game/vendor/`), aset 3D dibuat di Blender 4.5.17 khusus untuk game ini (oven, meja, pisau, pantry, kandang, peti, laci, pintu, kalkun, Bram)
- Sim deterministik 60 langkah/detik dengan RNG tersendiri; bot autopilot menyelesaikan ketiga misi dan menang
- Suara disintesis WebAudio (SFX + musik, sting "SPOTTED!")
- Struktur: `game/src/` — `config` (angka & layout), `random` (RNG), `level` (grid + A*), `ai` (FSM Bram), `input` (aksi bernama), `audio` (synth), `feel` (shake/partikel), `render` (Three.js), `bot` (autopilot), `main` (Game), `shots` (staging screenshot)

## Jalankan

```sh
node serve.ts   # lalu buka http://localhost:8080
```

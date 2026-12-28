# Urus Diri

Catatan yang selalu terbuka, juga saat offline, ditambah halaman "Hari ini" untuk tugas, rutin, dan Check-in Maghrib.
HTML, CSS, dan JavaScript biasa: tidak ada framework dan tidak ada proses build. Servernya Cloudflare Pages Functions dengan database D1.

## Menjalankan di komputer sendiri

```
npm install
npm run dev
```

Buka http://localhost:8797. Tanpa akun pun semuanya jalan; akun hanya untuk sinkron antarperangkat.

## Cara kerjanya

- Setiap ketikan masuk ke penyimpanan perangkat (IndexedDB) dulu, baru dikirim ke server di belakang layar.
- Server memberi nomor urut pada setiap perubahan. Perangkat meminta "semua setelah nomor sekian", jadi jam perangkat tidak berpengaruh.
- Kalau dua perangkat mengubah catatan yang sama, isinya digabung per baris lalu per kata (`public/js/gabung.js`). Kalau benar-benar bertabrakan, dua-duanya disimpan.
- Catatan disimpan sebagai teks dengan tanda sederhana (`- [ ]`, `- `, `# `, `**tebal**`), jadi tetap terbaca kalau diekspor.
- Sebelum bagian yang agak panjang terhapus, isi lamanya disimpan di perangkat itu (menu ⋯ → Versi sebelumnya, paling banyak 20 per catatan).
- Foto dikecilkan di perangkat sebelum disimpan, umumnya 120–250 KB, lalu masuk ke D1.

### Kunci catatan

Isinya diacak di perangkat dengan sandi kunci (PBKDF2 600.000 putaran, AES-256-GCM). Server hanya menerima acakannya, dan sandinya tidak disimpan di mana pun, jadi **kalau lupa, isinya tidak bisa dikembalikan**. Yang tidak ikut diacak: nama di daftar, folder, waktu, dan foto. Kalau dua perangkat mengubahnya bersamaan, kedua versi dibawa dan digabung saat kuncinya dibuka. Menghapus selamanya butuh sandinya; kalau lupa, buang saja ke Sampah dan catatannya terhapus sendiri setelah 30 hari. Versi sebelum dikunci bisa saja masih ada di cadangan otomatis D1 (Time Travel) sampai masanya habis.

### Tulisan tanpa akun

Saat masuk dan sudah ada tulisan di perangkat, aplikasi bertanya: bawa ke akun (digabung), atau simpan terpisah (muncul lagi setelah akun itu keluar). Membuat akun baru selalu membawa semuanya. Keluar membersihkan milik akun dari perangkat.

### Lupa kata sandi akun

Aplikasi ini tidak mengirim email. Saat membuat akun muncul kode pemulihan; hanya kode itu yang bisa memasang kata sandi baru. Kode baru bisa dibuat dari Pengaturan selama masih masuk.

| Berkas | Isi |
| --- | --- |
| `src/index.js` | Server: akun, sinkron, foto |
| `public/js/simpan.js` | Penyimpanan di perangkat |
| `public/js/sinkron.js` | Mesin sinkronisasi |
| `public/js/editor.js`, `teks.js`, `naskah.js`, `cari.js` | Editor catatan dan cari di dalamnya |
| `public/js/kunci.js` | Pengacakan catatan terkunci |
| `public/js/catatan.js`, `hari.js`, `riwayat.js`, `masuk.js`, `atur.js`, `impor.js` | Layar: catatan, hari ini dan Check-in Maghrib, riwayatnya, halaman masuk, pengaturan, impor |

## Tes

```
npm test
```

Uji layar butuh `pip install playwright` (sekali `playwright install`) dan server yang sedang jalan. Alamatnya diatur lewat `UJI_URL`, bawaannya `http://localhost:8797`.

```
python test/ui_editor.py            # atau: ui_editor.py webkit / firefox
python test/ui_sinkron.py
python test/ui_lain.py
python test/ui_cekin.py
python test/ui_aman.py              # kode pemulihan, ganti sandi, versi sebelumnya
python test/ui_akun.py              # masuk, keluar, akun sama, akun beda
python test/ui_cari.py
python test/ui_kunci.py
python test/ui_foto.py              # butuh pip install pillow
python test/ui_panjang.py 2000 6    # 2.000 baris, CPU diperlambat 6 kali
python test/ui_kacau.py 11 30       # tiga perangkat menulis sambil sinyal putus-putus: benih, detik
```

Pendaftaran dibatasi 10 kali per jam per alamat IP. Kalau tes ditolak karena itu, kosongkan hitungannya di database lokal:

```
npx wrangler d1 execute DB --local --command "DELETE FROM percobaan"
```

## Memasang

Alamatnya https://urus-diri-sendiri.pages.dev. Setiap push ke `main` dibangun dan dipasang otomatis oleh Cloudflare Pages.

1. `npm run versi` sebelum commit, supaya perangkat mengambil berkas baru. Kalau lupa, pembangunannya sengaja gagal dan situs yang lama tetap jalan.
2. Kalau ada berkas baru di `migrations/`, jalankan `npm run tabel` sebelum push.

Untuk menutup pendaftaran, ubah `DAFTAR` di `wrangler.jsonc` menjadi `"tutup"`. Untuk kembali ke pemasangan sebelumnya, pakai Rollback di dashboard Cloudflare.

## Pindah dari aplikasi lama

Versi lama (React) ada di riwayat commit sebelum penggantian ini. Cadangannya (`.json`) bisa dimasukkan lewat Pengaturan → Impor file; mengimpor dua kali tidak menggandakan.

Yang tidak ikut: isi catatan terkunci, catatan pribadi terenkripsi, dan riwayat versi catatan. Rutin "tiap beberapa hari" masuk sebagai rutin harian, jaraknya ditulis di catatan "Keterangan rutin dari aplikasi lama". `skrip/lama.mjs` mengubah salinan mentah database lama menjadi berkas cadangan itu.

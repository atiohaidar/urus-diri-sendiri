# Urus Diri

Catatan yang selalu terbuka, juga saat offline, ditambah halaman "Hari ini" untuk tugas, rutin, dan cerita harian.
HTML, CSS, dan JavaScript biasa, tanpa framework. `npm run build` hanya menyalin berkas ke `dist/`, tidak mengubah isinya. Servernya Cloudflare Pages Functions dengan database D1.

## Menjalankan di komputer sendiri

```
npm install
npm run dev
```

Buka http://localhost:8797. Tanpa akun pun semuanya jalan; akun hanya untuk sinkron antarperangkat.

## Cara kerjanya

- Setiap ketikan masuk ke penyimpanan perangkat (IndexedDB) dulu, baru dikirim ke server di belakang layar.
- Server memberi nomor urut pada setiap perubahan. Perangkat meminta "semua setelah nomor sekian", jadi jam perangkat tidak berpengaruh.
- Kalau dua perangkat mengubah catatan yang sama, isinya digabung per baris lalu per kata (`public/js/gabung.js`). Kalau benar-benar bertabrakan, dua-duanya disimpan. Kalau satu perangkat memindah urutan baris (misalnya lewat Rapikan), urutannya disamakan dulu supaya barisnya tidak jadi dobel.
- Catatan disimpan sebagai teks dengan tanda sederhana (`- [ ]`, `- `, `# `, `**tebal**`), jadi tetap terbaca kalau diekspor.
- Sebelum bagian yang agak panjang terhapus, isi lamanya disimpan di perangkat itu (menu ⋯ → Versi sebelumnya, paling banyak 20 per catatan).
- Foto dikecilkan di perangkat sebelum disimpan, umumnya 120–250 KB, lalu masuk ke D1.

### Hemat kuota

- **Ditinggal atau ditutup: tidak ada permintaan sama sekali**, kecuali mengirim yang belum terkirim. Aplikasi Android menambah satu sinkron tiap empat jam, supaya pengingat dari perangkat lain ikut berbunyi.
- **Menulis:** perubahan pertama langsung dikirim, berikutnya dikumpulkan paling cepat tiap 15 detik dan dipadatkan (gzip, header `x-padat`). Saat halaman atau catatannya ditinggal, sisanya langsung dikirim.
- **Tulisan sendiri tidak diunduh balik.** Server mengirim `sampai` kalau tidak ada perubahan lain di antaranya; kalau ada, perangkat menariknya.
- **Memeriksa perubahan dari perangkat lain:** 15 detik, lalu makin jarang sampai 5 menit selama tidak ada yang baru. Kembali rapat begitu ada perubahan atau aplikasinya dibuka lagi, dan langsung memeriksa kalau layar disentuh sesudah semenit didiamkan.
- **Versi baru** hanya mengunduh berkas yang isinya berubah, dicocokkan dengan sidik di `sw.js`.

`python test/kuota.py` mengukur semuanya.

### Corat-coret

Satu ide satu kiriman, seperti mengobrol dengan diri sendiri. Pintunya **Kolam ide** di Hari ini: satu corat-coret umum dengan ID tetap (`c-kolam`), jadi semua perangkat mengisi kolam yang sama, juga kalau dimulai saat offline. Kalau dikunci, dibuang, atau penuh, kolam berikutnya dimulai (`c-kolam-2`, lihat `kolamKini`). Corat-coret untuk satu topik dimulai dari "Topik baru" di dalamnya. Hasilnya catatan biasa dengan satu data tambahan:

- **`teks` tetap satu-satunya isi.** Tiap gelembung adalah satu baris atau lebih di `teks`, jadi pencarian, ekspor, kunci, AI, editor, dan versi lama aplikasi membacanya tanpa perlu tahu apa-apa.
- **`corat` hanya mencatat pemiliknya**, dengan kunci per gelembung: waktunya (`w`), sidik pendek tiap barisnya (`s`), dan catatan yang dibuat darinya (`ke`). Tidak ada salinan tulisan di sana.
- **Diedit di editor biasa:** baris lama dan baru dicocokkan, jadi gelembung yang disunting atau dipindah tetap memegang waktunya, dan baris baru jadi gelembung baru. Kalau versi lama aplikasi hanya mengubah `teks`, pencocokannya dilakukan saat dibaca, dengan ID yang sama di semua perangkat.
- **Digabung per gelembung** (`gabungCorat`), bukan per baris: "beli" dan "beli susu" dari dua perangkat tetap dua ide, dan yang baru diurutkan menurut waktunya.
- **Dikunci:** `corat` dibuang supaya tidak ada jejak isinya, jadi catatannya menjadi catatan biasa.
- Ketikan yang belum dikirim dititipkan di perangkat (toko `meta`, kunci `draf`) dan ikut tersimpan saat halamannya ditinggal.

### Tag dan peta tag

Ikon peta di halaman Catatan membuka gambar semua catatan dan tag (`#/tag`). Tarik garis dari catatan ke tag, atau sebaliknya, untuk memasang tagnya tanpa membuka catatan. Ketuk simpulnya untuk melepas tag, mengganti namanya, menghapusnya, atau membuka catatan. Tag juga ada di menu ⋯, dan bisa dicari di daftar catatan.

- **Tag disimpan di catatannya** sebagai `tag: { '#kerja': 1 }`, jadi tag dari dua perangkat digabung satu per satu tanpa aturan baru. Server dan database tidak berubah.
- **Tag baru belum tersimpan** sampai terhubung ke satu catatan. Huruf besar dan kecil dianggap sama.
- **Catatan terkunci boleh bertag**, tapi tagnya tidak ikut diacak, sama seperti nama dan foldernya.
- Yang ditampilkan paling banyak 200 catatan bertag dan 30 yang belum bertag. Sisanya muncul lewat kotak cari di peta itu.

### Kunci catatan

Isinya diacak di perangkat dengan sandi kunci (PBKDF2 600.000 putaran, AES-256-GCM). Server hanya menerima acakannya, dan sandinya tidak disimpan di mana pun, jadi **kalau lupa, isinya tidak bisa dikembalikan**. Yang tidak ikut diacak: nama di daftar, folder, tag, waktu, dan foto. Kalau dua perangkat mengubahnya bersamaan, kedua versi dibawa dan digabung saat kuncinya dibuka. Menghapus selamanya butuh sandinya; kalau lupa, buang saja ke Sampah dan catatannya terhapus sendiri setelah 30 hari. Versi sebelum dikunci bisa saja masih ada di cadangan otomatis D1 (Time Travel) sampai masanya habis.

### AI (pilihan, bawaannya mati)

Pengguna memasukkan kunci API miliknya sendiri di Pengaturan → AI. Sesudah itu ada halaman "Tanya" untuk bertanya tentang isi catatannya, "Rapikan tulisan" di menu ⋯, dan "Tanya AI" di corat-coret: AI bertanya balik satu pertanyaan pendek tentang ide-ide di halaman itu saja (paling banyak 40 yang terakhir), dan tidak disimpan kecuali diminta.

- **Langsung ke penyedia.** Perangkat memanggil Claude, Gemini, ChatGPT, OpenRouter, DeepSeek, GLM, atau Qwen tanpa lewat server aplikasi ini. Alamat yang boleh dihubungi dibatasi `connect-src` di `public/_headers`; penyedia baru harus ditambahkan di sana dan di `PENYEDIA` (`public/js/ai.js`).
- **Kunci hanya di perangkat** (IndexedDB, toko `meta`). Tidak ikut sinkron, cadangan, atau catatan, dan terhapus saat keluar akun. Kuncinya tidak diacak, jadi orang yang memegang perangkatnya bisa memakainya.
- **Yang tidak pernah dikirim:** catatan terkunci (termasuk namanya, juga selagi terbuka), isi Sampah, foto, serta catatan atau folder yang ditandai "Jangan dibaca AI" (`tanpaAi: 1` di isinya, ikut sinkron). Semua lewat satu pintu, `boleh()` di `public/js/ai-data.js`; kalau ragu, jawabannya tidak.
- **Pencariannya di perangkat.** AI hanya menerima cuplikan dan catatan yang ia minta lewat alat `cari`, `baca`, dan `lihat_hari`, dengan batas per pertanyaan.
- **AI tidak bisa mengubah catatan.** Catatan baru dan hasil rapikan selalu menunggu tombol ditekan; isi lama masuk ke Versi sebelumnya. Jawaban ditampilkan sebagai teks biasa, tanpa HTML, gambar, atau tautan keluar.
- **Menandai sekaligus.** Pengaturan → AI → "Pilih catatan yang rahasia" menampilkan semua catatan dan folder untuk dicentang.
- **Obrolan tidak disimpan**, dan dibersihkan begitu salah satu catatan yang dibacanya dikunci, dibuang, atau ditandai.
- Untuk Claude, `fallbacks` dinyalakan: kalau model utama menolak karena saringan keamanannya, model Claude lain mencoba menjawab.
- Tidak memakai SDK karena aplikasi ini tidak punya pembungkus pustaka; permintaannya ditulis dengan `fetch`.

### Sambungkan ke Claude

Claude bisa mencari, membaca, serta menambah catatan dan tugas langsung dari obrolannya, dan mengubah catatan kalau diizinkan, memakai langganan Claude yang sudah ada. Butuh akun Urus Diri dan catatan yang sudah tersinkron.

1. Di Urus Diri, buka Pengaturan → Sambungkan ke Claude, lalu ketuk **Salin alamat**. Alamatnya `https://urus-diri-sendiri.pages.dev/api/mcp`.
2. Di [claude.ai](https://claude.ai) lewat browser, buka halaman Connectors, pilih **Add**, lalu **Add custom connector**. Tempel alamatnya, simpan, lalu pilih **Connect**.
3. Halaman Urus Diri terbuka. Masuk dengan akunmu, baca izinnya, lalu ketuk **Izinkan**.
4. Coba di obrolan: "Cari catatanku tentang rendang" "Simpan ini jadi catatan di Urus Diri", atau "Ingatkan aku bayar listrik besok jam 9".

Sesudah itu Claude di HP juga bisa memakainya. Paket gratis Claude hanya boleh punya satu custom connector. Di paket Team dan Enterprise, pemilik organisasinya yang menambahkan lebih dulu. Di Claude Code:

```
claude mcp add --transport http urus-diri https://urus-diri-sendiri.pages.dev/api/mcp
```

Lalu ketik `/mcp` di dalamnya untuk masuk dan memberi izin.

- **Yang boleh:** mencari, membaca, serta menambah catatan dan tugas baru. Tidak ada alat untuk menghapus catatan atau mengubah tugas.
- **Mengubah catatan** (`ubah_catatan`) mati sampai "Catatan yang sudah ada boleh diubah" dinyalakan di layar yang sama. Sakelarnya disimpan di akun dan berlaku untuk semua sambungan. Yang diganti satu potongan, bukan seluruh isinya, dan foto tidak bisa ikut terbuang. Kalau perangkat menulis di saat yang sama, servernya membaca ulang dulu, jadi tidak ada yang tertimpa.
- **Yang tidak pernah keluar:** catatan terkunci (termasuk judul dan keberadaannya), isi Sampah, foto, serta yang ditandai "Jangan dibaca AI". Aturannya satu dengan AI di dalam aplikasi, `boleh()` di `public/js/ai-data.js`, tapi dijalankan di server.
- **Cerita harian, tugas, dan rutin** mati sampai dinyalakan di layar yang sama. Sakelarnya disimpan di akun dan berlaku untuk semua sambungan.
- **Tugas baru** bisa diberi tanggal, jam, dan pengingat, juga saat sakelar di atas mati, karena menambah tidak ikut membaca. HP mengambil tugas baru sendiri kira-kira tiap empat jam, jadi pengingat yang waktunya dekat baru pasti berbunyi kalau Urus Diri dibuka dulu di HP.
- **Isi yang dibaca terkirim ke Anthropic**, atau ke perusahaan lain yang membuat aplikasi AI-nya.
- **Yang dibaca adalah salinan di server.** Kunci atau tanda yang dipasang selagi offline baru berlaku sesudah tersinkron. Yang sudah telanjur dibaca Claude tetap ada di obrolannya.
- **Memutus** lewat tombol Putuskan di layar yang sama, langsung berlaku. Mengganti atau memulihkan kata sandi juga memutus semuanya.

Untuk yang mengurus kodenya: alamatnya server MCP (Streamable HTTP, versi 2026-07-28, 2025-11-25, dan 2025-06-18) dengan OAuth 2.1 dan PKCE. Aplikasi AI dikenali lewat dokumen klien (CIMD) atau pendaftaran otomatis. Token akses berlaku 1 jam, token segar 60 hari dan berganti tiap dipakai, dan yang disimpan hanya hash-nya. Halaman izinnya sengaja di bawah `/api/`, karena jalur lain dijawab service worker dengan halaman utama. Catatan baru dan perubahannya masuk lewat `tulisRekaman`, jalan yang sama dengan sinkron biasa.

### Tulisan tanpa akun

Saat masuk dan sudah ada tulisan di perangkat, aplikasi bertanya: bawa ke akun (digabung), atau simpan terpisah (muncul lagi setelah akun itu keluar). Membuat akun baru selalu membawa semuanya. Keluar membersihkan milik akun dari perangkat.

### Lupa kata sandi akun

Aplikasi ini tidak mengirim email. Saat membuat akun muncul kode pemulihan; hanya kode itu yang bisa memasang kata sandi baru. Kode baru bisa dibuat dari Pengaturan selama masih masuk.

| Berkas | Isi |
| --- | --- |
| `src/index.js`, `umum.js` | Server: akun, sinkron, foto, dan pembantu bersama |
| `src/izin.js`, `halaman.js` | Sambungan AI: izin (OAuth), token, dan halaman masuk serta izinnya |
| `src/mcp.js` | Sambungan AI: alat yang bisa dipakai Claude |
| `public/js/simpan.js` | Penyimpanan di perangkat |
| `public/js/sinkron.js` | Mesin sinkronisasi |
| `public/js/editor.js`, `teks.js`, `naskah.js`, `cari.js` | Editor catatan dan cari di dalamnya |
| `public/js/tag.js`, `peta.js`, `tata.js` | Tag, peta tag, dan penataan letaknya |
| `public/js/kunci.js` | Pengacakan catatan terkunci |
| `public/js/ai.js`, `ai-data.js`, `ai-kerja.js` | AI: penyedia, yang boleh dibaca dan alat cari, obrolan dan rapikan |
| `public/js/tanya.js`, `rapikan.js`, `ai-atur.js`, `sambung.js` | Layar AI dan layar Sambungkan ke Claude |
| `public/js/cerita.js`, `suara.js` | Cerita harian (`#/cerita` membukanya satu layar penuh) dan ucapan jadi tulisan. Suara hanya ada kalau aplikasi Android menyediakan `window.urusDiriSuara()` |
| `public/js/corat.js`, `gelembung.js` | Layar corat-coret (`#/corat/…`), dan data gelembungnya: mencocokkan dengan `teks`, menggabungkan |
| `public/js/catatan.js`, `hari.js`, `riwayat.js`, `masuk.js`, `atur.js`, `impor.js` | Layar: catatan, hari ini, Diary, halaman masuk, pengaturan, impor |

## Format kode

Satu perintah per baris, lebar paling banyak sekitar 120 huruf. JavaScript dan CSS memakai Prettier dengan aturan di `.prettierrc.json`:

```
npx prettier@3 --write "public/**/*.{js,css}" "src/*.js" "skrip/*.mjs" "test/*.mjs"
```

Kotlin memakai ktfmt (`--kotlinlang-style`), Python memakai `ruff format --line-length 120` dengan kutip tunggal.

## Tes

```
npm test
```

Uji layar butuh `pip install playwright` (sekali `playwright install`) dan server yang sedang jalan. Alamatnya diatur lewat `UJI_URL`, bawaannya `http://localhost:8797`.

```
python test/ui_editor.py            # atau: ui_editor.py webkit / firefox
python test/ui_sinkron.py
python test/ui_hemat.py            # kapan server dihubungi, dan kapan tidak
python test/kuota.py               # hitung kuota yang lewat, sekitar satu menit
python test/ui_lain.py
python test/ui_cerita.py
python test/ui_kolam.py             # Kolam ide
python test/ui_corat.py             # juga: webkit / firefox, lalu layar / sinkron untuk salah satu bagiannya
python test/ui_aman.py              # kode pemulihan, ganti sandi, versi sebelumnya
python test/ui_akun.py              # masuk, keluar, akun sama, akun beda
python test/ui_cari.py
python test/ui_kunci.py
python test/ui_ai.py                # penyedia AI tiruan, tanpa kunci asli; butuh openssl. Juga: webkit / firefox
python test/ui_ai_sinkron.py        # AI bertemu sinkron: dua perangkat, offline, ganti akun
python test/ui_sambung.py           # Sambungkan ke Claude: halaman izin, service worker, dua perangkat
python test/ui_mik.py               # tombol Bicara di catatan biasa
python test/ui_peta.py              # tag dan peta tag. Juga: webkit / firefox
python test/ui_foto.py              # butuh pip install pillow
python test/ui_panjang.py 2000 6    # 2.000 baris, CPU diperlambat 6 kali
python test/ui_kacau.py 11 30       # tiga perangkat menulis dan memakai AI tiruan sambil sinyal putus-putus: benih, detik.
                                    # Tambah `urut` di belakang supaya AI-nya juga memindah urutan baris
```

Pendaftaran dibatasi 10 kali per jam per alamat IP. Kalau tes ditolak karena itu, kosongkan hitungannya di database lokal:

```
npx wrangler d1 execute DB --local --command "DELETE FROM percobaan"
```

## Aplikasi Android

Folder `android/`: Kotlin biasa, satu pustaka (`androidx.webkit`), APK rilis sekitar 0,35 MB. Layarnya web yang sama di WebView bawaan HP; yang ditambahkan hanya yang tidak bisa dikerjakan browser:

- **Pengingat dan alarm.** Ajakan cerita harian saat Maghrib, serta rutin dan tugas yang ada jamnya. Pertanyaannya bisa dijawab langsung dari notifikasi; jawabannya dititipkan di HP lalu disimpan halaman web saat aplikasi dibuka. Maghrib dihitung di HP dari kota yang dipilih, tanpa internet dan tanpa izin lokasi. Hanya satu alarm terpasang pada satu waktu.
- **Bagikan** teks, tautan, atau foto dari aplikasi lain; **Bicara** dan **Catat cepat** dari panel atas HP. Ditulis ke berkas dulu, jadi aman walau aplikasinya ditutup paksa.
- **Sidik jari** untuk catatan terkunci. Sandinya disimpan terenkripsi dengan kunci di Android Keystore.
- **Sinkron di belakang layar**, paling sering tiap empat jam, atau sekali begitu ada internet kalau ada yang belum terkirim. Penggabungan tetap hanya di `public/js/`; aplikasi cuma mengantar paket dan menyimpan tarikan mentah.

Sisi webnya di `public/js/android.js`, yang hanya dimuat kalau ada jembatan `AndroidUrusDiri`. Browser biasa tidak terpengaruh.

### Membangun APK

Butuh JDK 17 ke atas dan Android SDK 36 (`ANDROID_HOME`).

```
cd android
./gradlew testDebugUnitTest assembleRelease      # app/build/outputs/apk/release/
```

APK rilis harus ditandatangani dengan kunci yang **sama selamanya**; kalau hilang, pembaruan tidak bisa dipasang di atas yang lama. Kuncinya tidak pernah masuk git. Buat sekali saja, lalu cadangkan folder `~/.urus-diri` di tempat lain:

```
mkdir ~/.urus-diri
keytool -genkeypair -keystore ~/.urus-diri/rilis.jks -alias urusdiri -keyalg RSA -keysize 3072 -validity 10000
```

Lalu buat `~/.urus-diri/kunci.properties` berisi tiga baris: `berkas=rilis.jks`, `sandi=…`, dan `alias=urusdiri`. Naikkan nomor versi tiap rilis: `./gradlew assembleRelease -Pnomor=2`. Pasang ke HP dengan `adb install -r <apk>`.

### Mengetes

```
python test/ui_android.py            # sisi web dengan jembatan tiruan, tanpa emulator
python test/ui_android.py 7 60       # kekacauan acak: benih, detik
```

Di emulator (Android 16 disarankan; WebView di image Android 14 macet kalau tanpa akselerasi):

```
npx wrangler pages dev --port 8798
cd android && ./gradlew assembleRelease -Ptiruan -Pasal=http://localhost:8798
python uji/skenario.py               # semua skenario, atau sebut namanya
```

## Memasang

Alamatnya https://urus-diri-sendiri.pages.dev. Setiap push ke `main` dibangun dan dipasang otomatis oleh Cloudflare Pages.

1. `npm run versi` sebelum commit, supaya perangkat mengambil berkas baru. Kalau lupa, pembangunannya sengaja gagal dan situs yang lama tetap jalan.
2. Kalau ada berkas baru di `migrations/`, jalankan `npm run tabel` sebelum push.

Untuk menutup pendaftaran, ubah `DAFTAR` di `wrangler.jsonc` menjadi `"tutup"`. Untuk kembali ke pemasangan sebelumnya, pakai Rollback di dashboard Cloudflare.

## Pindah dari aplikasi lama

Versi lama (React) ada di riwayat commit sebelum penggantian ini. Cadangannya (`.json`) bisa dimasukkan lewat Pengaturan → Impor file; mengimpor dua kali tidak menggandakan.

Yang tidak ikut: isi catatan terkunci, catatan pribadi terenkripsi, dan riwayat versi catatan. Rutin "tiap beberapa hari" masuk sebagai rutin harian, jaraknya ditulis di catatan "Keterangan rutin dari aplikasi lama". `skrip/lama.mjs` mengubah salinan mentah database lama menjadi berkas cadangan itu.

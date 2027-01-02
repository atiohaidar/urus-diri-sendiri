# Urus Diri untuk iPad

Cangkang Swift berisi web yang sama (https://urus-diri-sendiri.pages.dev) di WKWebView. Untuk dipakai sendiri, tanpa App Store.
`public/js/android.js` dipakai apa adanya: aplikasi ini meniru jembatan `AndroidUrusDiri`, jadi web tidak diubah.

## Yang ada

- Catatan dan sinkron akun seperti di web, juga tanpa internet sesudah pernah dibuka sekali.
- Pengingat rutin, tugas berjam, dan ajakan cerita saat Maghrib, dengan jawaban dari notifikasinya.
- Alarm (AlarmKit, iPadOS 26 ke atas). Di bawah itu jadi notifikasi biasa.
- Bicara jadi catatan, Touch ID untuk catatan terkunci, Bagikan, simpan cadangan.
- Tekan lama ikonnya: Bicara dan Tulis.

## Yang belum ada dibanding Android

- Sinkron di belakang layar. Pengingat dari perangkat lain baru terjadwal sesudah aplikasinya dibuka.
- Menerima kiriman "Bagikan" dari aplikasi lain, dan tombol di Pusat Kontrol.
- Tombol "10 menit lagi" di alarm (di notifikasi biasa ada).

Notifikasi dijadwalkan di depan, paling banyak 60. Lama tidak dibuka berarti habis.

## Membangun

Butuh Mac dengan Xcode 26: `ios/bangun.sh`, hasilnya `ios/build/UrusDiri.ipa`.
Tanpa Mac: push ke cabang `ios`, lalu unduh artefak `UrusDiri-ipa` di tab Actions.

## Memasang ke iPad

Pakai Sideloadly (Windows atau Mac) dengan Apple ID gratis:

1. Colok iPad ke komputer, ketuk **Trust**.
2. Masukkan `UrusDiri.ipa` ke Sideloadly, isi Apple ID, **Start**.
3. Di iPad: Settings > Privacy & Security > **Developer Mode**, nyalakan (iPad restart).
4. Settings > General > VPN & Device Management, ketuk Apple ID-mu, **Trust**.

Tanda tangan gratis habis tiap 7 hari. Pasang ulang di atasnya dengan Apple ID yang sama; datanya tetap.
Jangan hapus aplikasinya dulu, dan masuk ke akun Urus Diri supaya catatan juga ada di server.

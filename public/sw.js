// Menyimpan kerangka aplikasi supaya terbuka seketika, juga tanpa internet.
// VERSI dan BERKAS diisi oleh `npm run versi`; jangan diubah manual.
const VERSI = '9737d2fe3c';
// prettier-ignore
const BERKAS = ["/gaya.css","/ikon-192.png","/ikon-512.png","/","/js/ai-atur.js","/js/ai-data.js","/js/ai-kerja.js","/js/ai.js","/js/android.js","/js/atur.js","/js/cari.js","/js/catatan.js","/js/cerita.js","/js/corat.js","/js/editor.js","/js/gabung.js","/js/gelembung.js","/js/hari.js","/js/impor.js","/js/kunci.js","/js/masuk.js","/js/naskah.js","/js/peta.js","/js/rapikan.js","/js/riwayat.js","/js/sambung.js","/js/simpan.js","/js/sinkron.js","/js/suara.js","/js/tag.js","/js/tanggal.js","/js/tanya.js","/js/tata.js","/js/teks.js","/js/tema.js","/js/ui.js","/js/utama.js","/manifest.webmanifest"];
const NAMA = 'urus-diri-' + VERSI;
const HURUF = 'urus-diri-huruf';

// Alamat ini dulu dipakai aplikasi lama. Kerangkanya masih tersimpan di HP, jadi langsung gantikan dan bersihkan.
const dariLama = async () => (await caches.keys()).some(n => n.startsWith('workbox-'));

self.addEventListener('install', e =>
  e.waitUntil(
    caches
      .open(NAMA)
      .then(c => c.addAll(BERKAS.map(b => new Request(b, { cache: 'reload' }))))
      .then(dariLama)
      .then(l => l && skipWaiting()),
  ),
);
self.addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      const lama = await dariLama();
      for (const n of await caches.keys())
        if (n.startsWith('workbox-') || (n.startsWith('urus-diri-') && n !== NAMA && n !== HURUF))
          await caches.delete(n);
      await clients.claim();
      if (lama) for (const c of await clients.matchAll({ type: 'window' })) c.navigate('/').catch(() => {});
    })(),
  ),
);
self.addEventListener('message', e => {
  if (e.data === 'pakai') skipWaiting();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(
      caches.open(HURUF).then(
        async c =>
          (await c.match(e.request)) ||
          fetch(e.request).then(r => {
            if (r.ok || r.type === 'opaque') c.put(e.request, r.clone());
            return r;
          }),
      ),
    );
  } else if (u.origin === location.origin && !u.pathname.startsWith('/api/')) {
    e.respondWith(
      caches
        .open(NAMA)
        .then(
          async c =>
            (await c.match(e.request.mode === 'navigate' ? '/' : e.request, { ignoreSearch: true })) ||
            fetch(e.request),
        ),
    );
  }
});

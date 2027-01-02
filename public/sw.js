// Menyimpan kerangka aplikasi supaya terbuka seketika, juga tanpa internet.
// VERSI dan BERKAS diisi oleh `npm run versi`; jangan diubah manual.
const VERSI = '8150372f07';
// prettier-ignore
const BERKAS = {"/gaya.css":"d78a824adbf52b4d","/ikon-192.png":"2abd949235c6bf61","/ikon-512.png":"cf58181f3aa96860","/":"ad017223b0db7374","/js/ai-atur.js":"6bffdf4cb1733a4d","/js/ai-data.js":"0688ae92e92521e0","/js/ai-kerja.js":"bce7e186d0b86bed","/js/ai.js":"ea9fe2a17295cc4e","/js/android.js":"2cdb92f95993a4d8","/js/atur.js":"668306583dda266b","/js/cari.js":"4fc9bbff73874017","/js/catatan.js":"6c7126b350b887f7","/js/cerita.js":"613a639a1b7ad75a","/js/corat.js":"c30b60c2cb0e0786","/js/editor.js":"e1a563f79fa3f8e9","/js/gabung.js":"61a9b62abd874dc7","/js/gelembung.js":"738a051f8dad855e","/js/hari.js":"f47e14da42aea7f6","/js/impor.js":"80a8cda68affeebf","/js/kunci.js":"cf416d895412cfe3","/js/lama.js":"cfaedb8b6c6e30a1","/js/masuk.js":"78a7618ba1000d76","/js/naskah.js":"f3cc2f107a68767b","/js/peta.js":"4e2db9016a972249","/js/rapikan.js":"a9ab88a975c7fdf5","/js/riwayat.js":"7086926200e007a0","/js/sambung.js":"a70325ede2f6c809","/js/simpan.js":"541cdc48b09354df","/js/sinkron.js":"dfaa4fbb1222811f","/js/suara.js":"acb88c3fef2a23da","/js/tag.js":"b250ddaf297f2f98","/js/tanggal.js":"4979827de7c328e2","/js/tanya.js":"2e6f9b478dd87b98","/js/tata.js":"4bf674015f4c5f5f","/js/teks.js":"af91b8e712eb298c","/js/tema.js":"86a5a93f86d98eb4","/js/ui.js":"71e360a7d7cdecff","/js/utama.js":"6c1e8febe9e7f6bd","/manifest.webmanifest":"e6f9e5b1f01057ac"};
const NAMA = 'urus-diri-' + VERSI;
const HURUF = 'urus-diri-huruf';

// Alamat ini dulu dipakai aplikasi lama. Kerangkanya masih tersimpan di HP, jadi langsung gantikan dan bersihkan.
const dariLama = async () => (await caches.keys()).some(n => n.startsWith('workbox-'));

const sidik = async r =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))]
    .slice(0, 8)
    .map(x => x.toString(16).padStart(2, '0'))
    .join('');

/** Pasang satu berkas: disalin dari versi yang sudah ada kalau isinya persis sama, selain itu baru diunduh. */
async function pasang(baru, lama, [alamat, harap]) {
  for (const c of lama) {
    const r = await c.match(alamat);
    if (r && (await sidik(r.clone())) === harap) return baru.put(alamat, r);
  }
  // no-cache: tetap ditanyakan ke server, tapi yang barusan diunduh halamannya tidak diunduh dua kali.
  const r = await fetch(new Request(alamat, { cache: 'no-cache' }));
  if (!r.ok) throw new Error(alamat + ' ' + r.status);
  // Sesaat sesudah tayang, sebagian berkas lama masih bisa terkirim. Jangan pasang campuran dua versi: batalkan,
  // versi yang sekarang tetap dipakai, dan browser mencoba lagi nanti. (Di komputer sendiri akhir barisnya bisa beda.)
  if (location.hostname !== 'localhost' && (await sidik(r.clone())) !== harap) throw new Error(alamat + ' belum baru');
  return baru.put(alamat, r);
}

self.addEventListener('install', e =>
  e.waitUntil(
    (async () => {
      const nama = (await caches.keys()).filter(n => n.startsWith('urus-diri-') && n !== HURUF);
      const lama = await Promise.all(nama.map(n => caches.open(n)));
      const baru = await caches.open(NAMA);
      await Promise.all(Object.entries(BERKAS).map(b => pasang(baru, lama, b)));
      if (await dariLama()) skipWaiting();
    })(),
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

// Mesin sinkronisasi. Berjalan di belakang; layar tidak pernah menunggunya.
import * as simpanan from './simpan.js';

const pendengar = new Set();
/** kode: lokal | jalan | beres | offline | masuk | gagal. putaran: berapa kali sinkron sudah tuntas. */
export const status = { kode: 'lokal', belum: 0, putaran: 0, saat: 0 };
export const saatStatus = f => {
  pendengar.add(f);
  f(status);
  return () => pendengar.delete(f);
};
function atur(kode, belum = status.belum) {
  status.kode = kode;
  status.belum = belum;
  pendengar.forEach(f => f(status));
}

class PerluMasuk extends Error {}
class Ditolak extends Error {}

export async function minta(jalur, opsi = {}) {
  const akun = simpanan.meta.akun?.id;
  const r = await fetch(jalur, {
    ...opsi,
    // Kiriman besar diberi waktu lebih (4 KB per detik). Kalau diputus di tengah, semuanya terkirim ulang dari awal.
    signal: AbortSignal.timeout(30_000 + (opsi.body?.size ?? opsi.body?.byteLength ?? opsi.body?.length ?? 0) / 4),
    headers: { ...(akun && { 'x-akun': akun }), ...opsi.headers },
  });
  if (r.ok) return r;
  const pesan = (await r.json().catch(() => ({}))).galat || 'Server sedang bermasalah.';
  if (r.status === 401 && akun) throw new PerluMasuk(pesan);
  throw Object.assign(new Ditolak(pesan), { status: r.status });
}
export const kirimJson = (jalur, data) =>
  minta(jalur, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).then(
    r => r.json(),
  );

/** Kirim paket catatan dalam bentuk padat (gzip): tulisan jadi sekitar sepertiganya. */
let bisaPadat = 'CompressionStream' in self;
async function kirimPaket(data) {
  const teks = JSON.stringify(data);
  if (bisaPadat && teks.length > 1000)
    try {
      const body = await new Response(
        new Blob([teks]).stream().pipeThrough(new CompressionStream('gzip')),
      ).arrayBuffer();
      const headers = { 'content-type': 'application/json', 'x-padat': 'gzip' };
      return await (await minta('/api/sinkron', { method: 'POST', headers, body })).json();
    } catch (e) {
      if (e.status !== 400) throw e;
      bisaPadat = false; // server versi lama (sesudah rollback) belum mengenalnya
    }
  return kirimJson('/api/sinkron', data);
}

async function tarik(akun) {
  while (true) {
    const r = await (await minta('/api/sinkron?sejak=' + simpanan.meta.sampai)).json();
    if (r.ulang) {
      await simpanan.ulangDariAwal();
      continue;
    }
    if (r.data.length || r.sampai !== simpanan.meta.sampai) await simpanan.terima(r.data, akun, r.sampai);
    if (!r.lagi) return;
  }
}

const MAKS_FOTO = 600_000; // sama dengan di server
/** Foto yang tidak akan diterima server. Tetap ada di perangkat, tapi jangan dikirim berulang-ulang. */
const fotoDitolak = new Set();

/** Kirim yang belum terkirim. Mengembalikan true kalau sesudahnya perangkat ini pasti sudah tahu semua yang ada di server. */
async function dorong(akun) {
  for (let f; (f = await simpanan.fotoKotor(fotoDitolak));) {
    try {
      if (f.data.byteLength > MAKS_FOTO) throw Object.assign(new Ditolak('Foto terlalu besar.'), { status: 413 });
      await minta('/api/foto/' + f.id, { method: 'PUT', headers: { 'content-type': f.tipe }, body: f.data });
    } catch (e) {
      if (e.status !== 413 && e.status !== 415) throw e;
      console.warn('Foto tidak terkirim:', e.message);
      fotoDitolak.add(f.id);
      continue;
    }
    await simpanan.fotoTerkirim(f.id);
  }
  let tahu = false;
  // Tiap putaran mengurangi yang belum terkirim; batasnya hanya pengaman.
  for (let i = 0; i < 500; i++) {
    const paket = await simpanan.siapKirim();
    if (!paket.length) return tahu;
    const sejak = simpanan.meta.sampai;
    const r = await kirimPaket({ data: paket, sejak });
    kirimTerakhir = Date.now();
    tahu = await simpanan.sudahKirim(paket, r.terima, akun, sejak, r.sampai);
    if (r.bentrok.length) await simpanan.terima(r.bentrok, akun);
    if (!tahu) {
      await tarik(akun); // ada perubahan dari perangkat lain
      tahu = true;
    }
  }
  return tahu;
}

/** Diisi aplikasi Android (android.js): ditunggu sebelum setiap putaran. */
export const pengait = { sebelum: null };
let pewaktu;
let jeda = 0;
let berjalan = false;
let lagi = false;

// ---------- hemat kuota ----------
// Tulisan sudah aman di perangkat sejak diketik; yang diatur di sini hanya seberapa sering server dihubungi.
const JARAK_KIRIM = 15_000; // selagi terus menulis
const PANTAU = [15_000, 300_000]; // memeriksa perubahan dari perangkat lain: makin jarang selama tidak ada yang baru
let kirimTerakhir = 0;
let cobaTerakhir = 0;
let diam = PANTAU[0];
let pemantau;
const lewat = (saat, ms) => Math.abs(Date.now() - saat) > ms; // jam perangkat bisa saja dimundurkan

/** Perubahan pertama langsung dikirim, berikutnya dikumpulkan dulu. */
const kirimNanti = () => {
  if (!jeda) jadwal(lewat(kirimTerakhir, JARAK_KIRIM) ? 800 : Math.max(800, sisaJarak()));
};
const sisaJarak = () => Math.min(JARAK_KIRIM, kirimTerakhir + JARAK_KIRIM - Date.now());

function pantau(jarak = diam) {
  diam = jarak;
  clearTimeout(pemantau);
  if (document.hidden) return;
  pemantau = setTimeout(() => {
    if (!jeda && navigator.onLine) jadwal();
    pantau(Math.min(PANTAU[1], diam * 2));
  }, diam);
}

/** Minta sinkron sebentar lagi. Panggilan beruntun digabung jadi satu. */
export function jadwal(ms = 0) {
  clearTimeout(pewaktu);
  pewaktu = setTimeout(jalan, ms);
}

async function jalan() {
  if (berjalan) {
    lagi = true;
    return;
  }
  if (!simpanan.meta.akun) {
    tutupSesi();
    return atur('lokal', 0);
  }
  if (status.kode === 'masuk') return;
  berjalan = true;
  lagi = false;
  try {
    // Tidak sedang dilihat dan tidak ada yang perlu dikirim: jangan pakai internet sama sekali.
    if (document.hidden && !(await simpanan.jumlahKotor())) return;
    cobaTerakhir = Date.now();
    if (!navigator.onLine) {
      atur('offline', await simpanan.jumlahKotor());
      return;
    }
    // Hanya satu tab yang menyinkronkan pada satu waktu.
    await kunci(async () => {
      await pengait.sebelum?.();
      const akun = simpanan.meta.akun?.id;
      if (!akun) return;
      const belum = await simpanan.jumlahKotor();
      if (belum) atur('jalan', belum);
      // Baru saja sinkron: cukup kirim. Jawabannya memberi tahu kalau ada yang perlu ditarik.
      const cukupKirim = belum && status.putaran && !lewat(status.saat, 60_000);
      if (!cukupKirim) await tarik(akun);
      await simpanan.satukanFolder();
      if (!(await dorong(akun)) && cukupKirim) await tarik(akun);
      jeda = 0;
      status.putaran++;
      status.saat = Date.now();
      atur('beres', await simpanan.jumlahKotor());
    });
  } catch (e) {
    const belum = await simpanan.jumlahKotor().catch(() => status.belum);
    if (e instanceof PerluMasuk) atur('masuk', belum);
    else {
      jeda = Math.min(300_000, jeda ? jeda * 2 : 2000);
      atur(e instanceof Ditolak ? 'gagal' : 'offline', belum);
      if (e instanceof Ditolak) console.warn('Sinkron ditolak:', e.message);
      jadwal(jeda + Math.random() * 1000);
    }
  } finally {
    berjalan = false;
    if (lagi) jadwal(300);
  }
}
const kunci = f => (navigator.locks ? navigator.locks.request('urus-diri-sinkron', f) : f());

export function mulai() {
  simpanan.saatUbah((_, asal) => {
    if (asal === 'sini' && simpanan.meta.akun) {
      status.belum ||= 1;
      kirimNanti();
    } else if (asal === 'server') pantau(PANTAU[0]); // perangkat lain sedang dipakai juga
  });
  addEventListener('online', () => {
    jeda = 0;
    jadwal();
  });
  addEventListener('offline', () => jadwal());
  const kembali = () => {
    if (status.belum || lewat(status.saat, PANTAU[0])) jadwal();
    pantau(PANTAU[0]);
  };
  // Mau ditinggal: jangan menunggu, kirim yang tersisa. Kursor keluar dari halaman biasanya menuju tombol tutup tab.
  const kirimSisa = () => {
    if (status.belum) jadwal();
  };
  addEventListener('focus', kembali);
  addEventListener('blur', kirimSisa);
  addEventListener('hashchange', kirimSisa);
  document.documentElement.addEventListener('mouseleave', kirimSisa);
  document.addEventListener('visibilitychange', () => (document.hidden ? jadwal() : kembali()));
  // Mulai dipakai lagi sesudah lama didiamkan: ambil yang terbaru saat itu juga.
  for (const e of ['pointerdown', 'keydown'])
    addEventListener(
      e,
      () => {
        if (navigator.onLine && lewat(cobaTerakhir, 60_000)) jadwal();
      },
      { capture: true, passive: true },
    );
  pantau();
  jadwal();
}

// Keluar saat offline: sesinya masih hidup di server, jadi dimatikan begitu ada internet.
let menutup;
const tutupSesi = () => {
  if (!localStorage.keluarNanti || !navigator.onLine) return;
  return (menutup ||= minta('/api/keluar', { method: 'POST' })
    .then(() => {
      delete localStorage.keluarNanti;
    })
    .catch(() => {})
    .finally(() => {
      menutup = null;
    }));
};

/**
 * cara: masuk | daftar | pulih. Dua yang terakhir mengembalikan kode pemulihan.
 * `tanyaBawa(jumlah)` dipanggil kalau ada tulisan tanpa akun di sini: 'bawa', 'pisah', atau kosong untuk batal.
 */
export async function masuk(cara, email, sandi, pulih, tanyaBawa) {
  await tutupSesi(); // jangan sampai mematikan sesi yang baru
  const { akun, kode } = await kirimJson('/api/' + cara, { email, sandi, kode: pulih });
  if (simpanan.meta.akun && simpanan.meta.akun.id !== akun.id) {
    await minta('/api/keluar', { method: 'POST' }).catch(() => {});
    throw new Error(`Perangkat ini masih menyimpan catatan ${simpanan.meta.akun.email}. Keluar dulu dari akun itu.`);
  }
  const jumlah = !simpanan.meta.akun && cara !== 'daftar' && tanyaBawa ? simpanan.jumlahTulisan() : 0;
  if (jumlah) {
    const mau = await tanyaBawa(jumlah, akun.email);
    if (!mau) {
      await minta('/api/keluar', { method: 'POST' }).catch(() => {
        localStorage.keluarNanti = 1;
      });
      if (kode) return kode; // sandinya sudah terlanjur diganti, jadi kodenya harus tetap tampil
      throw new Error('Belum jadi masuk. Tulisan di sini tidak berubah.');
    }
    if (mau === 'pisah') await simpanan.titipkan();
  }
  // Catatan sambutan yang belum disentuh tidak perlu ikut masuk ke akun yang sudah ada isinya.
  const sapaan = simpanan.semua.get('c-selamat-datang');
  if (cara !== 'daftar' && !simpanan.meta.akun && sapaan && !sapaan.rev && sapaan.isi.dibuat === sapaan.isi.diubah)
    await simpanan.hapus([sapaan.id]);
  await simpanan.pasangAkun(akun);
  atur('jalan');
  jadwal();
  return kode;
}
/** Ganti kata sandi, atau (tanpa `sandi`) minta kode pemulihan baru. */
export const amankan = (lama, sandi) => kirimJson('/api/amankan', { lama, sandi }).then(r => r.kode);

/** Usahakan semua terkirim sebelum keluar. Mengembalikan jumlah yang masih tersisa. */
export async function kirimDulu() {
  const selesai = Date.now() + 6000;
  while (navigator.onLine && status.kode !== 'masuk' && Date.now() < selesai && (await simpanan.jumlahKotor())) {
    jeda = 0;
    jadwal();
    await new Promise(r => setTimeout(r, 300));
  }
  return simpanan.jumlahKotor();
}

export async function keluar() {
  await simpanan.tulisMeta('ai', undefined); // kunci AI tidak menunggu server
  // Server boleh tidak terjangkau; data di perangkat tetap harus bersih.
  await minta('/api/keluar', { method: 'POST' }).catch(() => {
    localStorage.keluarNanti = 1;
  });
  await kunci(() => simpanan.kosongkan());
  atur('lokal', 0);
}

const dimuat = new Map();
/** Alamat foto untuk ditampilkan; diambil dari server kalau belum ada di perangkat. */
export function alamatFoto(id) {
  if (!dimuat.has(id))
    dimuat.set(
      id,
      (async () => {
        let b = await simpanan.bacaFoto(id);
        if (!b && simpanan.meta.akun) {
          b = await (await minta('/api/foto/' + id)).blob();
          await simpanan.simpanFoto(id, b, false);
        }
        if (!b) throw new Error('Foto belum ada.');
        return URL.createObjectURL(b);
      })().catch(e => {
        dimuat.delete(id);
        throw e;
      }),
    );
  return dimuat.get(id);
}

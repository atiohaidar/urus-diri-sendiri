// Mesin sinkronisasi. Berjalan di belakang; layar tidak pernah menunggunya.
import * as s from './simpan.js';

const pendengar = new Set();
/** kode: lokal | jalan | beres | offline | masuk | gagal. putaran: berapa kali sinkron sudah tuntas. */
export const status = { kode: 'lokal', belum: 0, putaran: 0, saat: 0 };
export const saatStatus = f => { pendengar.add(f); f(status); return () => pendengar.delete(f); };
function atur(kode, belum = status.belum) {
  status.kode = kode; status.belum = belum;
  pendengar.forEach(f => f(status));
}

class PerluMasuk extends Error {}
class Ditolak extends Error {}

async function minta(jalur, opsi = {}) {
  const akun = s.meta.akun?.id;
  const r = await fetch(jalur, {
    ...opsi, signal: AbortSignal.timeout(30_000),
    headers: { ...(akun && { 'x-akun': akun }), ...opsi.headers },
  });
  if (r.ok) return r;
  const pesan = (await r.json().catch(() => ({}))).galat || 'Server sedang bermasalah.';
  if (r.status === 401 && akun) throw new PerluMasuk(pesan);
  throw Object.assign(new Ditolak(pesan), { status: r.status });
}
const kirimJson = (jalur, data) => minta(jalur, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).then(r => r.json());

async function tarik(akun) {
  while (true) {
    const r = await (await minta('/api/sinkron?sejak=' + s.meta.sampai)).json();
    if (r.ulang) { await s.ulangDariAwal(); continue; }
    if (r.data.length || r.sampai !== s.meta.sampai) await s.terima(r.data, akun, r.sampai);
    if (!r.lagi) return;
  }
}

async function dorong(akun) {
  for (let f; (f = await s.fotoKotor());) {
    await minta('/api/foto/' + f.id, { method: 'PUT', headers: { 'content-type': f.tipe }, body: f.data });
    await s.fotoTerkirim(f.id);
  }
  // Tiap putaran mengurangi yang belum terkirim; batasnya hanya pengaman.
  for (let i = 0; i < 500; i++) {
    const paket = await s.siapKirim();
    if (!paket.length) return;
    const r = await kirimJson('/api/sinkron', { data: paket });
    await s.sudahKirim(paket, r.terima);
    if (r.bentrok.length) await s.terima(r.bentrok, akun);
  }
}

let pewaktu, jeda = 0, berjalan = false, lagi = false;

/** Minta sinkron sebentar lagi. Panggilan beruntun digabung jadi satu. */
export function jadwal(ms = 0) {
  clearTimeout(pewaktu);
  pewaktu = setTimeout(jalan, ms);
}

async function jalan() {
  if (berjalan) { lagi = true; return; }
  if (!s.meta.akun) return atur('lokal', 0);
  if (status.kode === 'masuk') return;
  berjalan = true; lagi = false;
  try {
    if (!navigator.onLine) { atur('offline', await s.jumlahKotor()); return; }
    // Hanya satu tab yang menyinkronkan pada satu waktu.
    await kunci(async () => {
      const akun = s.meta.akun?.id;
      if (!akun) return;
      const belum = await s.jumlahKotor();
      if (belum) atur('jalan', belum);
      await tarik(akun);
      await dorong(akun);
      jeda = 0; status.putaran++; status.saat = Date.now();
      atur('beres', await s.jumlahKotor());
    });
  } catch (e) {
    const belum = await s.jumlahKotor().catch(() => status.belum);
    if (e instanceof PerluMasuk) atur('masuk', belum);
    else {
      jeda = Math.min(60_000, jeda ? jeda * 2 : 2000);
      atur(e instanceof Ditolak ? 'gagal' : 'offline', belum);
      if (e instanceof Ditolak) console.warn('Sinkron ditolak:', e.message);
      jadwal(jeda + Math.random() * 1000);
    }
  } finally {
    berjalan = false;
    if (lagi) jadwal(300);
  }
}
const kunci = f => navigator.locks ? navigator.locks.request('urus-diri-sinkron', f) : f();

export function mulai() {
  s.saatUbah((_, asal) => { if (asal === 'sini' && s.meta.akun) { status.belum ||= 1; jadwal(800); } });
  addEventListener('online', () => { jeda = 0; jadwal(); });
  addEventListener('offline', () => jadwal());
  addEventListener('focus', () => jadwal());
  document.addEventListener('visibilitychange', () => jadwal());  // juga saat ditinggal: kirim yang tersisa
  setInterval(() => { if (!document.hidden && !jeda && navigator.onLine) jadwal(); }, 15_000);
  jadwal();
}

/** cara: masuk | daftar | pulih. Dua yang terakhir mengembalikan kode pemulihan. */
export async function masuk(cara, email, sandi, pulih) {
  const { akun, kode } = await kirimJson('/api/' + cara, { email, sandi, kode: pulih });
  if (s.meta.akun && s.meta.akun.id !== akun.id) {
    await minta('/api/keluar', { method: 'POST' }).catch(() => {});
    throw new Error(`Perangkat ini masih menyimpan catatan ${s.meta.akun.email}. Keluar dulu dari akun itu.`);
  }
  // Catatan sambutan yang belum disentuh tidak perlu ikut masuk ke akun yang sudah ada isinya.
  const sapaan = s.semua.get('c-selamat-datang');
  if (cara !== 'daftar' && !s.meta.akun && sapaan && !sapaan.rev && sapaan.isi.dibuat === sapaan.isi.diubah) await s.hapus([sapaan.id]);
  await s.pasangAkun(akun);
  atur('jalan');
  jadwal();
  return kode;
}
/** Ganti kata sandi, atau (tanpa `sandi`) minta kode pemulihan baru. */
export const amankan = (lama, sandi) => kirimJson('/api/amankan', { lama, sandi }).then(r => r.kode);

export async function keluar() {
  // Server boleh tidak terjangkau; data di perangkat tetap harus bersih.
  await minta('/api/keluar', { method: 'POST' }).catch(() => {});
  await kunci(() => s.kosongkan());
  atur('lokal', 0);
}

const dimuat = new Map();
/** Alamat foto untuk ditampilkan; diambil dari server kalau belum ada di perangkat. */
export function alamatFoto(id) {
  if (!dimuat.has(id)) dimuat.set(id, (async () => {
    let b = await s.bacaFoto(id);
    if (!b && s.meta.akun) {
      b = await (await minta('/api/foto/' + id)).blob();
      await s.simpanFoto(id, b, false);
    }
    if (!b) throw new Error('Foto belum ada.');
    return URL.createObjectURL(b);
  })().catch(e => { dimuat.delete(id); throw e; }));
  return dimuat.get(id);
}

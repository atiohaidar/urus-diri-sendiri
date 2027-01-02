// Penyimpanan di perangkat (IndexedDB). Semua tulisan masuk ke sini dulu, baru dikirim ke server.
// Setiap perubahan membaca dan menulis dalam satu transaksi, jadi dua tab tidak saling menimpa.
import { kanon, gabungIsi } from './gabung.js';

let db;
/** Semua rekaman hidup, di memori: id -> { id, jenis, isi, rev, kotor } */
export const semua = new Map();
/** titip: jumlah tulisan tanpa akun yang sedang disimpan terpisah. */
export const meta = { akun: null, sampai: 0, titip: 0 };

const pendengar = new Set();
export const saatUbah = f => {
  pendengar.add(f);
  return () => pendengar.delete(f);
};
/** Setelan yang hanya ada di perangkat ini. Tidak ikut sinkron maupun cadangan, dan terhapus saat keluar akun. */
export const bacaMeta = k =>
  transaksi(['meta'], 'readonly', (m, balas) => {
    m.get(k).onsuccess = e => balas(e.target.result);
  });
export const tulisMeta = (k, v) =>
  transaksi(['meta'], 'readwrite', m => {
    if (v === undefined) m.delete(k);
    else m.put(v, k);
  });
const siarkan = (ids, asal) => pendengar.forEach(f => f(ids, asal));

const kanal = 'BroadcastChannel' in self ? new BroadcastChannel('urus-diri') : null;
if (kanal)
  kanal.onmessage = async ({ data }) => {
    if (data === 'kosong') {
      location.reload();
      return;
    }
    if (!db) return;
    await bacaUlang(data);
    siarkan(data, 'lain');
  };

export const idBaru = awalan =>
  awalan +
  Date.now().toString(36) +
  [...crypto.getRandomValues(new Uint8Array(6))].map(x => x.toString(36).padStart(2, '0')).join('');

async function buka() {
  await self.bangunkanDb?.(); // hanya di Safari lama, lihat lama.js
  return new Promise((ok, gagal) => {
    const r = indexedDB.open('urus-diri-2', 3);
    r.onupgradeneeded = e => {
      if (e.oldVersion < 3) r.result.createObjectStore('titipan');
      if (e.oldVersion < 2)
        r.result.createObjectStore('versi', { keyPath: 'no', autoIncrement: true }).createIndex('catatan', 'catatan');
      if (e.oldVersion) return;
      r.result.createObjectStore('rekaman', { keyPath: 'id' }).createIndex('kotor', 'kotor');
      r.result.createObjectStore('foto', { keyPath: 'id' }).createIndex('kotor', 'kotor');
      r.result.createObjectStore('meta');
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      r.result.onclose = () => {
        db = null;
      }; // dibuka lagi saat dibutuhkan
      ok(r.result);
    };
    r.onerror = () => gagal(r.error);
    r.onblocked = () => gagal(new Error('Tutup tab lain dulu.'));
  });
}

/** Jalankan `kerja` dalam satu transaksi; selesai hanya setelah benar-benar tersimpan. */
async function transaksi(toko, mode, kerja) {
  db ||= await buka();
  return new Promise((ok, gagal) => {
    const t = db.transaction(toko, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined);
    let hasil;
    t.oncomplete = () => ok(hasil);
    t.onerror = () => gagal(t.error);
    t.onabort = () => gagal(t.error || new Error('Penyimpanan dibatalkan.'));
    kerja(
      ...toko.map(n => t.objectStore(n)),
      v => {
        hasil = v;
      },
      t,
    );
  });
}

// ---------- versi sebelumnya ----------
// Isi lama disimpan di perangkat ini, supaya paragraf yang terhapus masih bisa diambil lagi setelah aplikasi ditutup.
const JEDA_VERSI = 600_000;
const MAKS_VERSI = 20;
const turunan = new Map();
/** Tentukan apakah isi lama perlu disimpan: sebelum bagian yang agak panjang dihapus, atau tiap sepuluh menit. */
function perluVersi(id, lama, baru) {
  if (!lama?.teks?.trim() || lama.teks === baru?.teks || lama.kunci || baru?.kunci) return null;
  const v = turunan.get(id) || { saat: 0 };
  const a = lama.teks.length;
  const b = baru?.teks?.length || 0;
  const ini = { teks: lama.teks, waktu: lama.diubah || Date.now() };
  turunan.set(id, v);
  if (b > a) v.sudah = false;
  else if (b < a && !v.sudah) v.puncak ||= ini;
  let hasil = null;
  if (v.puncak && v.puncak.teks.length - b >= 20) {
    hasil = v.puncak;
    v.sudah = true;
    v.puncak = null;
  } else {
    if (v.puncak && b >= v.puncak.teks.length) v.puncak = null;
    if (Date.now() - v.saat > JEDA_VERSI) hasil = ini;
  }
  if (hasil) v.saat = Date.now();
  return hasil;
}
function taruhVersi(toko, id, v) {
  toko.index('catatan').getAll(id).onsuccess = e => {
    const lama = e.target.result;
    if (lama.at(-1)?.teks === v.teks) return;
    toko.add({ catatan: id, teks: v.teks, waktu: v.waktu });
    lama
      .slice(0, Math.max(0, lama.length + 1 - (v.teks.length > 200_000 ? 5 : MAKS_VERSI)))
      .forEach(x => toko.delete(x.no));
  };
}
const buangVersi = (toko, id) => {
  toko.index('catatan').getAllKeys(id).onsuccess = e => e.target.result.forEach(n => toko.delete(n));
};
export const simpanVersi = (id, isi) =>
  transaksi(['versi'], 'readwrite', v => taruhVersi(v, id, { teks: isi.teks, waktu: isi.diubah }));
export const lupakanVersi = id => transaksi(['versi'], 'readwrite', v => buangVersi(v, id));
export const versi = id =>
  transaksi(['versi'], 'readonly', (v, balas) => {
    v.index('catatan').getAll(id).onsuccess = e => balas(e.target.result.reverse());
  });

const kemas = r => ({ id: r.id, jenis: r.jenis, isi: r.isi, rev: r.rev, kotor: !!r.kotor });
function pasang(r) {
  if (!r || r.hapus) return;
  semua.set(r.id, kemas(r));
}

export async function muat() {
  await transaksi(['rekaman', 'meta', 'titipan'], 'readonly', (rek, m, titip) => {
    titip.get('data').onsuccess = e => {
      meta.titip = e.target.result?.jumlah || 0;
    };
    rek.getAll().onsuccess = e => {
      semua.clear();
      e.target.result.forEach(pasang);
    };
    m.get('akun').onsuccess = e => {
      meta.akun = e.target.result || null;
    };
    m.get('sampai').onsuccess = e => {
      meta.sampai = e.target.result || 0;
    };
  });
}

const bacaUlang = ids =>
  transaksi(['rekaman'], 'readonly', rek =>
    ids.forEach(id => {
      rek.get(id).onsuccess = e => {
        if (!menunggu.has(id)) {
          semua.delete(id);
          pasang(e.target.result);
        }
      };
    }),
  );
/** Tulisan yang belum selesai masuk disk: id -> jumlah. Selama itu, isi di memori yang dipercaya. */
const menunggu = new Map();

/**
 * Simpan isi baru. `lihat` adalah isi yang terakhir dilihat penyunting; kalau di antaranya ada
 * perubahan dari tab atau perangkat lain, keduanya digabung.
 */
export async function tulis(id, jenis, isi, lihat = semua.get(id)?.isi) {
  // Memori diperbarui langsung supaya layar tidak menunggu disk.
  const lama = semua.get(id);
  semua.set(id, { id, jenis, isi, rev: lama?.rev || 0, kotor: true });
  menunggu.set(id, (menunggu.get(id) || 0) + 1);
  let r;
  try {
    r = await transaksi(['rekaman', 'versi'], 'readwrite', (rek, ver, balas) => {
      rek.get(id).onsuccess = e => {
        const r = e.target.result || { id, jenis, rev: 0 };
        const baru = r.isi && !r.hapus && kanon(r.isi) !== kanon(lihat) ? gabungIsi(lihat, isi, r.isi) : isi;
        if (!r.kotor) {
          r.dasar = r.isi || null;
          r.terkirim = null;
          delete r.lama;
        }
        const v = jenis === 'catatan' && perluVersi(id, r.isi, baru);
        if (v) taruhVersi(ver, id, v);
        if (baru.kunci) buangVersi(ver, id); // jangan tinggalkan isi lama yang terbaca
        Object.assign(r, { isi: baru, kotor: 1, hapus: 0 });
        rek.put(r);
        balas(r);
      };
    });
  } finally {
    const n = menunggu.get(id) - 1;
    if (n) menunggu.set(id, n);
    else menunggu.delete(id);
  }
  if (!menunggu.has(id)) pasang(r);
  selesai([id], 'sini');
}

export async function hapus(ids) {
  ids.forEach(id => semua.delete(id));
  await transaksi(['rekaman', 'versi'], 'readwrite', (rek, ver) =>
    ids.forEach(id => {
      buangVersi(ver, id);
      rek.get(id).onsuccess = e => {
        const r = e.target.result;
        if (!r) return;
        if (!r.rev && !r.terkirim) return rek.delete(id); // belum pernah sampai server
        if (!r.kotor) {
          r.dasar = r.isi;
          r.terkirim = null;
        }
        rek.put({ ...r, isi: null, hapus: 1, kotor: 1 });
      };
    }),
  );
  selesai(ids, 'sini');
}

function selesai(ids, asal) {
  siarkan(ids, asal);
  kanal?.postMessage(ids);
}

// ---------- dipakai mesin sinkronisasi ----------
const MAKS_ISI = 600_000;

/** Ambil sebagian rekaman yang belum terkirim, dan catat apa persisnya yang akan dikirim. */
export function siapKirim(maksJumlah = 100, maksHuruf = 500_000) {
  return transaksi(['rekaman'], 'readwrite', (rek, balas) => {
    const paket = [];
    let huruf = 0;
    balas(paket);
    rek.index('kotor').openCursor(1).onsuccess = e => {
      const c = e.target.result;
      if (!c) return;
      const r = c.value;
      const isi = r.hapus ? null : kanon(r.isi);
      if (isi && new Blob([isi]).size > MAKS_ISI) return c.continue(); // jangan sampai menahan yang lain
      huruf += isi?.length || 0;
      if (paket.length && (huruf > maksHuruf || paket.length >= maksJumlah)) return;
      // Paket sebelumnya belum ada jawabannya dan mungkin sampai (Android menitipkannya ke aplikasi): tetap diingat.
      if (r.terkirim && r.terkirim !== isi) r.lama = [...(r.lama || []), { isi: r.terkirim, kode: r.kode }].slice(-5);
      if (!isi || r.terkirim !== isi || !r.kode) r.kode = idBaru('').slice(-7); // kiriman yang sama persis tetap berkode sama
      r.terkirim = isi;
      c.update(r);
      paket.push({ id: r.id, jenis: r.jenis, isi, hapus: !!r.hapus, dasar: r.rev, kode: r.kode });
      c.continue();
    };
  });
}

/** Catatan baru ini mungkin sudah telanjur dikirim aplikasi Android dengan `kode` itu, tapi jawabannya hilang. */
export const mungkinTerkirim = (id, isi, kode) =>
  transaksi(['rekaman'], 'readwrite', rek => {
    rek.get(id).onsuccess = e => {
      const r = e.target.result;
      if (r?.kotor && !r.rev) rek.put({ ...r, lama: [{ isi: kanon(isi), kode }, ...(r.lama || [])] });
    };
  });

/**
 * Server menerima kiriman. Kalau sementara itu isinya berubah lagi, tetap ditandai belum terkirim.
 * `sampai` diisi server kalau tidak ada perubahan lain di antaranya. Mengembalikan true kalau penunjuknya maju,
 * artinya tidak ada yang perlu ditarik.
 */
export async function sudahKirim(paket, terima, akunId, sejak, sampai) {
  const rev = new Map(terima.map(t => [t.id, t.rev]));
  const maju = await transaksi(['rekaman', 'meta'], 'readwrite', (rek, m, balas) => {
    // Penunjuk ikut maju di transaksi yang sama, asal belum digeser siapa pun sejak kirimannya berangkat.
    if (sampai !== undefined)
      m.get('akun').onsuccess = e => {
        if (e.target.result?.id !== akunId) return;
        m.get('sampai').onsuccess = e => {
          if ((e.target.result || 0) !== sejak) return;
          m.put(sampai, 'sampai');
          balas(true);
        };
      };
    paket
      .filter(p => rev.has(p.id))
      .forEach(p => {
        rek.get(p.id).onsuccess = e => {
          const r = e.target.result;
          if (!r || r.rev >= rev.get(p.id)) return;
          r.rev = rev.get(p.id);
          delete r.lama;
          if ((r.hapus ? null : kanon(r.isi)) === p.isi) {
            if (r.hapus) return rek.delete(r.id);
            delete r.kotor;
            delete r.dasar;
            delete r.terkirim;
            delete r.kode;
          } else {
            r.dasar = p.isi && JSON.parse(p.isi);
            r.terkirim = null;
          }
          rek.put(r);
          const m = semua.get(r.id);
          if (m) {
            m.rev = r.rev;
            m.kotor = !!r.kotor;
          }
        };
      });
  });
  if (maju) meta.sampai = sampai;
  return !!maju;
}

/** Terapkan versi dari server. `sampai` disimpan di transaksi yang sama, jadi tidak ada yang terlewat. */
export async function terima(baris, akunId, sampai) {
  const berubah = await transaksi(['rekaman', 'meta', 'versi'], 'readwrite', (rek, m, ver, balas, t) => {
    const ids = [];
    balas(ids);
    m.get('akun').onsuccess = e => {
      if (e.target.result?.id !== akunId) return t.abort(); // akun sudah diganti di tengah jalan
      if (sampai !== undefined) m.put(sampai, 'sampai');
      for (const b of baris)
        rek.get(b.id).onsuccess = e => {
          const r = e.target.result;
          if (r && r.rev >= b.rev) return; // kiriman kita sendiri
          const isi = b.hapus ? null : JSON.parse(b.isi);
          const bersih = { id: b.id, jenis: b.jenis, isi, rev: b.rev };
          // Kiriman kita yang sampai tapi jawabannya hilang, juga kalau sesudahnya perangkat lain sudah menulis lagi di atasnya.
          const jejak = (b.jejak || '').split(',');
          const sampaiSana =
            r?.kotor &&
            [...(r.lama || []), { isi: r.terkirim, kode: r.kode }]
              .reverse()
              .find(k => k.isi && (k.isi === b.isi || (k.kode && jejak.includes(k.kode))));
          const v = b.jenis === 'catatan' && isi && perluVersi(b.id, r?.isi, isi);
          if (v) taruhVersi(ver, b.id, v);
          if (isi?.kunci) buangVersi(ver, b.id);
          if (!r || !r.kotor) {
            if (b.hapus) {
              if (!r) return;
              rek.delete(b.id);
            } else rek.put(bersih);
          } else if (b.hapus) {
            if (r.hapus) rek.delete(b.id);
            else return rek.put({ ...r, rev: b.rev, dasar: null, terkirim: null, lama: undefined }); // masih ditulis di sini: hidup lagi
          } else if (r.hapus) {
            if ((r.terkirim === null && kanon(r.dasar) === b.isi) || sampaiSana?.isi === b.isi)
              return rek.put({ ...r, rev: b.rev, dasar: isi, terkirim: null, lama: undefined });
            rek.put(bersih); // disunting di tempat lain: batal dihapus
          } else {
            const dasar = sampaiSana ? JSON.parse(sampaiSana.isi) : r.dasar;
            const jadi = gabungIsi(dasar, r.isi, isi);
            if (kanon(jadi) === b.isi) rek.put(bersih);
            else rek.put({ ...r, isi: jadi, rev: b.rev, dasar: isi, terkirim: null, lama: undefined, kotor: 1 });
          }
          ids.push(b.id);
        };
    };
  });
  if (sampai !== undefined) meta.sampai = sampai;
  if (berubah.length) {
    await bacaUlang(berubah);
    selesai(berubah, 'server');
  }
  return berubah.length;
}

export const jumlahKotor = () =>
  transaksi(['rekaman', 'foto'], 'readonly', (rek, foto, balas) => {
    let n = 0;
    const tambah = e => balas((n += e.target.result));
    rek.index('kotor').count(1).onsuccess = tambah;
    foto.index('kotor').count(1).onsuccess = tambah;
  });

export async function pasangAkun(akun) {
  await transaksi(['meta'], 'readwrite', m => {
    m.put(akun, 'akun');
    m.put(meta.sampai, 'sampai');
  });
  meta.akun = akun;
}

/** Database server diganti atau dipulihkan: tarik ulang semua, dan kirim ulang yang ada di sini. */
export async function ulangDariAwal() {
  await transaksi(['rekaman', 'foto', 'meta'], 'readwrite', (rek, foto, m) => {
    m.put(0, 'sampai');
    const kotori = lebih => e => {
      const c = e.target.result;
      if (!c) return;
      c.update({ ...c.value, kotor: 1, ...lebih });
      c.continue();
    };
    rek.openCursor().onsuccess = kotori({ rev: 0, dasar: null, terkirim: null, lama: undefined });
    foto.openCursor().onsuccess = kotori({});
  });
  meta.sampai = 0;
}

/** Keluar akun: data dan penunjuk sinkronisasinya dihapus bersama, lalu tulisan tanpa akun yang dititipkan kembali. */
export async function kosongkan() {
  await transaksi(['rekaman', 'foto', 'versi', 'meta', 'titipan'], 'readwrite', (rek, foto, ver, m, titip) => {
    [rek, foto, ver, m].forEach(s => s.clear());
    titip.get('data').onsuccess = e => {
      const d = e.target.result;
      if (!d) return;
      d.rekaman.forEach(r => rek.put(r));
      d.foto.forEach(f => foto.put(f));
      d.versi.forEach(v => ver.put(v));
      if (d.ai) m.put(d.ai, 'ai');
      titip.clear();
    };
  });
  await muat();
  kanal?.postMessage('kosong');
}

// ---------- tulisan tanpa akun ----------
/** Tulisan sungguhan di perangkat ini: folder, hari kosong, dan contoh yang belum disentuh tidak dihitung. */
export const jumlahTulisan = () =>
  [...semua.values()].filter(
    ({ id, jenis, isi }) =>
      jenis !== 'folder' &&
      !(id === 'c-selamat-datang' && isi.dibuat === isi.diubah) &&
      (jenis !== 'hari' || Object.values(isi).some(x => x && (typeof x !== 'object' || Object.keys(x).length))),
  ).length;

/** Pisahkan semua tulisan tanpa akun, supaya tidak ikut ke akun yang akan masuk. Kembali sendiri setelah akun itu keluar. */
export async function titipkan() {
  const jumlah = jumlahTulisan();
  await transaksi(['rekaman', 'foto', 'versi', 'titipan', 'meta'], 'readwrite', (rek, foto, ver, titip, m) => {
    const d = { jumlah };
    const ambil = { rekaman: rek, foto, versi: ver };
    // Kunci AI milik orang yang menulis tanpa akun, jadi ikut disisihkan. Dibaca lebih dulu daripada yang lain.
    m.get('ai').onsuccess = e => {
      if (e.target.result) d.ai = e.target.result;
      m.delete('ai');
    };
    for (const [nama, toko] of Object.entries(ambil))
      toko.getAll().onsuccess = e => {
        d[nama] = e.target.result;
        toko.clear();
        if (d.rekaman && d.foto && d.versi) titip.put(d, 'data');
      };
  });
  const ids = [...semua.keys()];
  semua.clear();
  meta.titip = jumlah;
  siarkan(ids, 'server');
  kanal?.postMessage('kosong');
}
/** Berubah pikiran: gabungkan titipan ke akun yang sedang masuk. Aman diulang kalau terputus di tengah. */
export async function bawaTitipan() {
  const d = await transaksi(['titipan'], 'readonly', (t, balas) => {
    t.get('data').onsuccess = e => balas(e.target.result);
  });
  if (!d) return;
  for (const f of d.foto)
    await transaksi(['foto'], 'readwrite', t => {
      t.put({ ...f, kotor: 1 });
    });
  for (const r of d.rekaman)
    if (r.isi && !r.hapus && !(r.id === 'c-selamat-datang' && r.isi.dibuat === r.isi.diubah))
      await tulis(r.id, r.jenis, r.isi, null);
  if (d.ai && !(await bacaMeta('ai'))) await tulisMeta('ai', d.ai);
  await transaksi(['titipan'], 'readwrite', t => {
    t.clear();
  });
  meta.titip = 0;
}
/** Folder yang baru dibuat di sini tapi namanya sudah ada di akun: pakai yang di akun, jangan jadi dua. */
export async function satukanFolder() {
  const f = [...semua.values()].filter(r => r.jenis === 'folder');
  const nama = r =>
    String(r.isi.nama || '')
      .trim()
      .toLowerCase();
  for (const baru of f.filter(r => !r.rev)) {
    const ada = f.find(r => r.rev && nama(r) === nama(baru));
    if (!ada) continue;
    for (const c of [...semua.values()])
      if (c.isi.folder === baru.id)
        await tulis(c.id, c.jenis, { ...c.isi, folder: ada.id, ...(baru.isi.tanpaAi && { tanpaAi: 1 }) });
    await hapus([baru.id]);
  }
}

// ---------- foto ----------
export const simpanFoto = (id, blob, kotor) =>
  blob.arrayBuffer().then(data =>
    transaksi(['foto'], 'readwrite', f => {
      f.put({ id, tipe: blob.type, data, ...(kotor && { kotor: 1 }) });
    }),
  );
export const bacaFoto = id =>
  transaksi(['foto'], 'readonly', (f, balas) => {
    f.get(id).onsuccess = e =>
      balas(e.target.result && new Blob([e.target.result.data], { type: e.target.result.tipe }));
  });
/** Foto berikutnya yang belum terkirim, selain yang ada di `kecuali`. */
export const fotoKotor = kecuali =>
  transaksi(['foto'], 'readonly', (f, balas) => {
    f.index('kotor').openCursor(1).onsuccess = e => {
      const c = e.target.result;
      if (c && kecuali.has(c.value.id)) c.continue();
      else balas(c?.value);
    };
  });
export const fotoKotorSemua = maks =>
  transaksi(['foto'], 'readonly', (f, balas) => {
    f.index('kotor').getAll(1, maks).onsuccess = e => balas(e.target.result);
  });
export const fotoTerkirim = id =>
  transaksi(['foto'], 'readwrite', f => {
    f.get(id).onsuccess = e => {
      const r = e.target.result;
      if (r) {
        delete r.kotor;
        f.put(r);
      }
    };
  });

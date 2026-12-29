// Pembantu server yang dipakai bersama oleh akun, sinkron, dan sambungan AI. Tanpa pustaka.

export const enc = new TextEncoder();
export const MAKS_ISI = 900_000; // satu rekaman, dalam bita
export const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const dariB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const acak = n =>
  [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha = async s => b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));

export class Galat extends Error {
  constructor(status, pesan) {
    super(pesan);
    this.status = status;
  }
}

export const json = (data, status = 200, kepala = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...kepala },
  });

/**
 * Isi permintaan sebagai teks. Perangkat boleh memadatkannya (gzip, ditandai `x-padat`) supaya hemat kuota.
 * Batasnya dihitung selagi dibuka, jadi kiriman kecil yang mengembang jadi raksasa berhenti di tengah.
 */
async function bacaTeks(req, maks) {
  if (req.headers.get('x-padat') !== 'gzip' || !req.body) return req.text();
  const potongan = [];
  let besar = 0;
  try {
    for await (const p of req.body.pipeThrough(new DecompressionStream('gzip'))) {
      besar += p.byteLength;
      if (besar > maks) break;
      potongan.push(p);
    }
  } catch {
    throw new Galat(400, 'Kiriman tidak terbaca.');
  }
  if (besar > maks) throw new Galat(413, 'Kiriman terlalu besar.');
  return new Blob(potongan).text();
}

export async function bacaJson(req, maks = 10_000) {
  const teks = await bacaTeks(req, maks);
  if (enc.encode(teks).length > maks) throw new Galat(413, 'Kiriman terlalu besar.');
  let data;
  try {
    data = JSON.parse(teks);
  } catch {
    throw new Galat(400, 'Kiriman tidak terbaca.');
  }
  if (!data || typeof data !== 'object') throw new Galat(400, 'Kiriman tidak terbaca.');
  return data;
}

// ---------- sandi ----------
const PUTARAN = 100_000; // batas PBKDF2 di Workers

async function turunkan(sandi, garam, putaran) {
  const kunci = await crypto.subtle.importKey('raw', enc.encode(sandi), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: garam, iterations: putaran }, kunci, 256),
  );
}
export async function buatSandi(sandi) {
  const garam = crypto.getRandomValues(new Uint8Array(16));
  return `${PUTARAN}$${b64(garam)}$${b64(await turunkan(sandi, garam, PUTARAN))}`;
}
export async function cocokSandi(sandi, simpanan) {
  // Akun yang tidak ada tetap dihitung, supaya lamanya jawaban tidak membocorkan email terdaftar.
  const [putaran, garam, hash] = (simpanan || `${PUTARAN}$${b64(new Uint8Array(16))}$${b64(new Uint8Array(32))}`).split(
    '$',
  );
  const a = await turunkan(sandi, dariB64(garam), +putaran);
  const b = dariB64(hash);
  let beda = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) beda |= a[i] ^ b[i];
  return beda === 0 && !!simpanan;
}

export async function batasi(env, kunci, maks, lama) {
  const kini = Date.now();
  const r = await env.DB.prepare(
    `
    INSERT INTO percobaan (kunci, jumlah, sampai) VALUES (?1, 1, ?2)
    ON CONFLICT(kunci) DO UPDATE SET
      jumlah = CASE WHEN percobaan.sampai < ?3 THEN 1 ELSE percobaan.jumlah + 1 END,
      sampai = CASE WHEN percobaan.sampai < ?3 THEN ?2 ELSE percobaan.sampai END
    RETURNING jumlah`,
  )
    .bind(await sha(kunci), kini + lama, kini)
    .first();
  if (r.jumlah > maks) throw new Galat(429, 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
}

export const ipDari = req => req.headers.get('cf-connecting-ip') || 'lokal';

/** Email dan kata sandi yang benar menghasilkan akunnya. Batas percobaannya sama untuk semua pintu masuk. */
export async function cekMasuk(req, env, email, sandi) {
  await batasi(env, `masuk|${ipDari(req)}`, 60, 900_000);
  await batasi(env, `masuk|${ipDari(req)}|${email}`, 10, 900_000);
  const akun = await env.DB.prepare('SELECT id, email, sandi FROM akun WHERE email = ?').bind(email).first();
  if (!(await cocokSandi(sandi, akun?.sandi))) throw new Galat(401, 'Email atau kata sandi salah.');
  return akun;
}
export function rapikanKredensial(email, sandi) {
  const e = String(email || '')
    .trim()
    .toLowerCase();
  if (e.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Galat(400, 'Alamat email belum benar.');
  if (typeof sandi !== 'string' || !sandi || sandi.length > 200) throw new Galat(400, 'Kata sandi belum diisi.');
  return { email: e, sandi };
}

/**
 * Tulis rekaman dengan aturan revisi: hanya diterima kalau `dasar` sama dengan revisi terakhir di server.
 * Satu transaksi, jadi nomor urut dan isinya selalu tersimpan bersama. Mengembalikan yang diterima: [{ id, rev }],
 * dan `seq`: nomor urut akun sesudah kiriman ini.
 */
export async function tulisRekaman(env, akun, data) {
  const paket = JSON.stringify(
    data.map(d => ({
      id: d.id,
      jenis: d.jenis,
      isi: d.hapus ? null : d.isi,
      hapus: d.hapus ? 1 : 0,
      dasar: d.dasar,
      kode: d.kode || '',
    })),
  );
  const [urut, tulis] = await env.DB.batch([
    env.DB.prepare('UPDATE akun SET seq = seq + ? WHERE id = ? RETURNING seq').bind(data.length, akun),
    env.DB.prepare(
      `
      INSERT INTO rekaman (akun, id, jenis, isi, hapus, rev, seq, jejak)
      SELECT ?1, value ->> 'id', value ->> 'jenis', value ->> 'isi', value ->> 'hapus', (value ->> 'dasar') + 1,
             (SELECT seq FROM akun WHERE id = ?1) - ?3 + key + 1, value ->> 'kode'
      FROM json_each(?2) WHERE true
      ON CONFLICT(akun, id) DO UPDATE SET
        jenis = excluded.jenis, isi = excluded.isi, hapus = excluded.hapus, rev = excluded.rev, seq = excluded.seq,
        jejak = substr(excluded.jejak || ',' || rekaman.jejak, 1, 160)
      WHERE rekaman.rev = excluded.rev - 1
      RETURNING id, rev`,
    ).bind(akun, paket, data.length),
  ]);
  return { terima: tulis.results.map(r => ({ id: r.id, rev: r.rev })), seq: urut.results[0]?.seq };
}

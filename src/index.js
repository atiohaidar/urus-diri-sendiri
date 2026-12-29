// Server Urus Diri: akun, sinkronisasi, dan foto. Sambungan ke aplikasi AI ada di izin.js dan mcp.js. Tanpa pustaka.
//
// Aturan sinkronisasi:
// - Urutan perubahan memakai `seq` dari server, bukan jam perangkat.
// - Perangkat mengirim `rev` terakhir yang ia kenal. Kalau server sudah lebih baru, tulisannya ditolak
//   dan versi server dikirim balik supaya digabung di perangkat. Server tidak pernah menimpa diam-diam.

import {
  enc,
  acak,
  sha,
  Galat,
  json,
  bacaJson,
  buatSandi,
  cocokSandi,
  batasi,
  ipDari,
  cekMasuk,
  rapikanKredensial,
  tulisRekaman,
} from './umum.js';
import { metadata, izin, daftarKlien, tukarToken, cabut, sambungan, putuskanSemua } from './izin.js';
import { mcp } from './mcp.js';

const HARI = 86400_000;
const UMUR_SESI = 90 * HARI;
const JENIS = new Set(['catatan', 'folder', 'tugas', 'rutin', 'hari']);
const MAKS_KIRIM = 1_800_000; // batas satu nilai di D1 adalah 2 MB
const MAKS_ISI = 900_000;
const MAKS_FOTO = 600_000;
const AMBIL = 200;

// ---------- sesi ----------
const kue = (req, nilai, umur) =>
  `sesi=${nilai}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${umur}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;
const tokenDari = req => /(?:^|;\s*)sesi=([0-9a-f]{64})/.exec(req.headers.get('cookie') || '')?.[1];

async function mulaiSesi(req, env, akun, lebih) {
  const token = acak(32);
  const kini = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sesi WHERE sampai < ?').bind(kini),
    env.DB.prepare('DELETE FROM percobaan WHERE sampai < ?').bind(kini),
    env.DB.prepare('INSERT INTO sesi (token, akun, sampai) VALUES (?, ?, ?)').bind(
      await sha(token),
      akun.id,
      kini + UMUR_SESI,
    ),
  ]);
  return json({ akun: { id: akun.id, email: akun.email }, ...lebih }, 200, {
    'set-cookie': kue(req, token, UMUR_SESI / 1000),
  });
}

async function siapa(req, env) {
  const token = tokenDari(req);
  const r =
    token &&
    (await env.DB.prepare(
      'SELECT a.id, a.email, a.seq, a.sandi FROM sesi s JOIN akun a ON a.id = s.akun WHERE s.token = ? AND s.sampai > ?',
    )
      .bind(await sha(token), Date.now())
      .first());
  // x-akun: akun pemilik data di perangkat. Kalau cookie-nya milik akun lain, jangan campur datanya.
  if (!r || req.headers.get('x-akun') !== r.id) throw new Galat(401, 'Perlu masuk lagi.');
  return r;
}

async function kredensial(req) {
  const { email, sandi, kode } = await bacaJson(req);
  return { ...rapikanKredensial(email, sandi), kode };
}
const cukupPanjang = sandi => {
  if (typeof sandi !== 'string' || sandi.length < 8 || sandi.length > 200)
    throw new Galat(400, 'Kata sandi minimal 8 huruf.');
};

// ---------- kode pemulihan ----------
const HURUF = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // tanpa huruf yang mirip angka
/** 20 huruf acak, terlalu banyak kemungkinannya untuk ditebak, jadi cukup disimpan sebagai hash biasa. */
function kodeBaru() {
  let k = '';
  while (k.length < 20)
    for (const x of crypto.getRandomValues(new Uint8Array(32))) if (x < 240 && k.length < 20) k += HURUF[x % 30];
  return k.match(/.{5}/g).join('-');
}
const hashKode = (akun, kode) =>
  sha(
    `pulih|${akun}|${String(kode)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')}`,
  );

async function daftar(req, env) {
  if (env.DAFTAR !== 'buka') throw new Galat(403, 'Pendaftaran sedang ditutup.');
  const { email, sandi } = await kredensial(req);
  cukupPanjang(sandi);
  await batasi(env, `daftar|${ipDari(req)}`, 10, 3600_000);
  const akun = { id: 'a' + acak(12), email };
  const kode = kodeBaru();
  const r = await env.DB.prepare(
    'INSERT INTO akun (id, email, sandi, dibuat, pulih) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING RETURNING id',
  )
    .bind(akun.id, email, await buatSandi(sandi), Date.now(), await hashKode(akun.id, kode))
    .first();
  if (!r) throw new Galat(409, 'Email ini sudah punya akun. Pilih Masuk.');
  return mulaiSesi(req, env, akun, { kode });
}

/** Lupa kata sandi: pasang yang baru dengan kode pemulihan. Kodenya langsung diganti, perangkat lain harus masuk lagi. */
async function pulih(req, env) {
  const { email, sandi, kode } = await kredensial(req);
  cukupPanjang(sandi);
  await batasi(env, `pulih|${ipDari(req)}`, 20, 900_000);
  await batasi(env, `pulih|${email}`, 20, 3600_000);
  const akun = await env.DB.prepare('SELECT id, email FROM akun WHERE email = ?').bind(email).first();
  const baru = kodeBaru();
  const [, , r] = await env.DB.batch([
    env.DB.prepare('DELETE FROM sambungan WHERE akun = (SELECT id FROM akun WHERE id = ?1 AND pulih = ?2)').bind(
      akun?.id || '',
      await hashKode(akun?.id, kode),
    ),
    env.DB.prepare('DELETE FROM sesi WHERE akun = (SELECT id FROM akun WHERE id = ?1 AND pulih = ?2)').bind(
      akun?.id || '',
      await hashKode(akun?.id, kode),
    ),
    env.DB.prepare('UPDATE akun SET sandi = ?3, pulih = ?4 WHERE id = ?1 AND pulih = ?2 RETURNING id').bind(
      akun?.id || '',
      await hashKode(akun?.id, kode),
      await buatSandi(sandi),
      await hashKode(akun?.id, baru),
    ),
  ]);
  if (!r.results.length) throw new Galat(400, 'Email atau kode pemulihan salah.');
  return mulaiSesi(req, env, akun, { kode: baru });
}

/** Ganti kata sandi, atau minta kode pemulihan baru. Keduanya butuh kata sandi yang sekarang. */
async function amankan(req, env, akun) {
  const { lama, sandi } = await bacaJson(req);
  if (sandi !== undefined) cukupPanjang(sandi);
  await batasi(env, `amankan|${akun.id}`, 10, 900_000);
  if (typeof lama !== 'string' || lama.length > 200 || !(await cocokSandi(lama, akun.sandi)))
    throw new Galat(400, 'Kata sandi yang sekarang salah.');
  if (sandi === undefined) {
    const kode = kodeBaru();
    await env.DB.prepare('UPDATE akun SET pulih = ? WHERE id = ?')
      .bind(await hashKode(akun.id, kode), akun.id)
      .run();
    return json({ kode });
  }
  await env.DB.batch([
    env.DB.prepare('UPDATE akun SET sandi = ? WHERE id = ?').bind(await buatSandi(sandi), akun.id),
    env.DB.prepare('DELETE FROM sesi WHERE akun = ?').bind(akun.id),
    putuskanSemua(env, akun.id),
  ]);
  return mulaiSesi(req, env, akun);
}

async function masuk(req, env) {
  const { email, sandi } = await kredensial(req);
  const akun = await cekMasuk(req, env, email, sandi);
  return mulaiSesi(req, env, akun);
}

async function keluar(req, env) {
  const token = tokenDari(req);
  if (token)
    await env.DB.prepare('DELETE FROM sesi WHERE token = ?')
      .bind(await sha(token))
      .run();
  return json({ ok: true }, 200, { 'set-cookie': kue(req, '', 0) });
}

// ---------- sinkronisasi ----------
const KOLOM = 'id, jenis, isi, hapus, rev, seq, jejak';

async function ambil(req, env, akun) {
  const sejak = Math.max(0, parseInt(new URL(req.url).searchParams.get('sejak'), 10) || 0);
  // Penunjuk perangkat lebih maju dari server hanya terjadi kalau database server diganti.
  if (sejak > akun.seq) return json({ ulang: true });
  if (sejak === akun.seq) return json({ data: [], sampai: sejak, lagi: false });
  const { results } = await env.DB.prepare(
    `SELECT ${KOLOM} FROM rekaman WHERE akun = ? AND seq > ? ORDER BY seq LIMIT ${AMBIL}`,
  )
    .bind(akun.id, sejak)
    .all();
  const lagi = results.length === AMBIL;
  return json({ data: results, sampai: results.length ? results.at(-1).seq : sejak, lagi });
}

async function kirim(req, env, akun) {
  const { data, sejak } = await bacaJson(req, MAKS_KIRIM);
  if (!Array.isArray(data) || !data.length || data.length > 200) throw new Galat(400, 'Kiriman tidak terbaca.');
  const id = new Set();
  for (const d of data) {
    const benar =
      d &&
      typeof d.id === 'string' &&
      /^[\w-]{1,64}$/.test(d.id) &&
      !id.has(d.id) &&
      JENIS.has(d.jenis) &&
      (d.kode === undefined || (typeof d.kode === 'string' && /^\w{1,12}$/.test(d.kode))) &&
      Number.isInteger(d.dasar) &&
      d.dasar >= 0 &&
      (d.hapus ? d.isi == null : typeof d.isi === 'string');
    if (!benar) throw new Galat(400, 'Ada data yang tidak dikenali.');
    if (d.isi && enc.encode(d.isi).length > MAKS_ISI) throw new Galat(413, 'Satu catatan terlalu panjang.');
    id.add(d.id);
  }
  const { terima, seq } = await tulisRekaman(env, akun.id, data);
  const ok = new Set(terima.map(r => r.id));
  const tolak = [...id].filter(x => !ok.has(x));
  let bentrok = [];
  if (tolak.length) {
    bentrok = (
      await env.DB.prepare(`SELECT ${KOLOM} FROM rekaman WHERE akun = ? AND id IN (SELECT value FROM json_each(?))`)
        .bind(akun.id, JSON.stringify(tolak))
        .all()
    ).results;
  }
  // Perangkat ini sudah tahu semuanya sampai tepat sebelum kirimannya sendiri: penunjuknya boleh langsung maju,
  // jadi ia tidak perlu mengunduh lagi tulisan yang baru saja ia kirim.
  const sampai = !tolak.length && sejak === seq - data.length ? seq : undefined;
  return json({ terima, bentrok, sampai });
}

// ---------- foto ----------
async function foto(req, env, akun, id) {
  if (req.method === 'GET') {
    const r = await env.DB.prepare('SELECT tipe, data FROM foto WHERE akun = ? AND id = ?').bind(akun.id, id).first();
    if (!r) throw new Galat(404, 'Foto belum ada di server.');
    return new Response(new Uint8Array(r.data), {
      headers: {
        'content-type': r.tipe,
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      },
    });
  }
  const tipe = req.headers.get('content-type');
  if (!/^image\/(jpeg|png|webp)$/.test(tipe || '')) throw new Galat(415, 'Jenis foto tidak didukung.');
  const data = await req.arrayBuffer();
  if (!data.byteLength || data.byteLength > MAKS_FOTO) throw new Galat(413, 'Foto terlalu besar.');
  await env.DB.prepare('INSERT INTO foto (akun, id, tipe, data) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(akun.id, id, tipe, data)
    .run();
  return json({ ok: true });
}

async function rute(req, env) {
  const url = new URL(req.url);
  const jalur = url.pathname;
  const metode = req.method;
  // Dipanggil dari server perusahaan AI, tanpa cookie. mcp() memeriksa Origin dan tokennya sendiri.
  if (jalur === '/api/mcp') return mcp(req, env);
  if (jalur.startsWith('/.well-known/') && (metode === 'GET' || metode === 'HEAD')) return metadata(url);
  if (metode !== 'GET') {
    // Cookie sudah SameSite=Strict; ini lapis kedua terhadap kiriman dari situs lain.
    const asal = req.headers.get('origin');
    if (asal && asal !== url.origin) throw new Galat(403, 'Asal permintaan tidak dikenal.');
  }
  if (jalur === '/api/oauth/izin' && (metode === 'GET' || metode === 'POST')) return izin(req, env);
  if (metode === 'POST' && jalur === '/api/oauth/daftar') return daftarKlien(req, env);
  if (metode === 'POST' && jalur === '/api/oauth/token') return tukarToken(req, env);
  if (metode === 'POST' && jalur === '/api/oauth/cabut') return cabut(req, env);
  if (jalur === '/api/sambungan' && (metode === 'GET' || metode === 'POST'))
    return sambungan(req, env, await siapa(req, env));
  const s = /^\/api\/sambungan\/(s[0-9a-f]{24})$/.exec(jalur);
  if (s && metode === 'DELETE') return sambungan(req, env, await siapa(req, env), s[1]);
  if (metode === 'POST' && jalur === '/api/daftar') return daftar(req, env);
  if (metode === 'POST' && jalur === '/api/masuk') return masuk(req, env);
  if (metode === 'POST' && jalur === '/api/pulih') return pulih(req, env);
  if (metode === 'POST' && jalur === '/api/amankan') return amankan(req, env, await siapa(req, env));
  if (metode === 'POST' && jalur === '/api/keluar') return keluar(req, env);
  if (jalur === '/api/sinkron' && (metode === 'GET' || metode === 'POST')) {
    const akun = await siapa(req, env);
    return metode === 'GET' ? ambil(req, env, akun) : kirim(req, env, akun);
  }
  const f = /^\/api\/foto\/([\w-]{1,64})$/.exec(jalur);
  if (f && (metode === 'GET' || metode === 'PUT')) return foto(req, env, await siapa(req, env), f[1]);
  throw new Galat(404, 'Tidak ditemukan.');
}

export default {
  async fetch(req, env) {
    try {
      return await rute(req, env);
    } catch (e) {
      if (e instanceof Galat) return json({ galat: e.message }, e.status);
      console.error(e);
      return json({ galat: 'Server sedang bermasalah.' }, 500);
    }
  },
};

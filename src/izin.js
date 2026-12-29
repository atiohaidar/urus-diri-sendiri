// Izin untuk aplikasi AI: OAuth 2.1 dengan PKCE, sesuai aturan otorisasi MCP.
//
// Alurnya: aplikasi AI membuka /api/oauth/izin di browser, pengguna masuk dan menyetujui, aplikasi AI menerima kode,
// lalu menukarnya dengan token. Semua token acak 256 bit dan hanya hash-nya yang disimpan.
// Semua halamannya di bawah /api/, karena jalur lain dijawab service worker dengan halaman utama aplikasi.

import { acak, sha, Galat, json, bacaJson, batasi, ipDari, cekMasuk, rapikanKredensial } from './umum.js';
import { halamanIzin, halamanMasuk, halamanPindah, halamanGalat } from './halaman.js';

const MENIT = 60_000;
const HARI = 86400_000;
const UMUR_KODE = 5 * MENIT;
const UMUR_AKSES = 60 * MENIT;
const UMUR_SEGAR = 60 * HARI; // diperpanjang setiap kali dipakai
const UMUR_TERPAKAI = 7 * HARI; // token segar lama diingat sekian lama, supaya pencurian ketahuan
const JEDA_ULANG = MENIT; // jawaban yang hilang di jalan boleh diminta lagi selama ini
const UMUR_MASUK = 10 * MENIT;
const UMUR_KLIEN = 365 * HARI;
const MAKS_FORM = 20_000;
export const LINGKUP = 'catatan';

export const alamatMcp = asal => asal + '/api/mcp';
export const alamatMetadata = asal => asal + '/.well-known/oauth-protected-resource/api/mcp';

class GalatOAuth extends Galat {
  constructor(kode, pesan, status = 400) {
    super(status, pesan);
    this.kode = kode;
  }
}

// ---------- metadata ----------
export function metadata(url) {
  const asal = url.origin;
  if (
    ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/api/mcp'].includes(url.pathname)
  ) {
    return json({
      resource: alamatMcp(asal),
      resource_name: 'Urus Diri',
      authorization_servers: [asal],
      scopes_supported: [LINGKUP],
      bearer_methods_supported: ['header'],
    });
  }
  if (url.pathname === '/.well-known/oauth-authorization-server') {
    return json({
      issuer: asal,
      authorization_endpoint: asal + '/api/oauth/izin',
      token_endpoint: asal + '/api/oauth/token',
      registration_endpoint: asal + '/api/oauth/daftar',
      revocation_endpoint: asal + '/api/oauth/cabut',
      scopes_supported: [LINGKUP],
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    });
  }
  throw new Galat(404, 'Tidak ditemukan.');
}

// ---------- aplikasi yang meminta ----------
const LOKAL = new Set(['localhost', '127.0.0.1', '[::1]']);

function urai(teks) {
  try {
    return new URL(teks);
  } catch {
    return null;
  }
}
/** Alamat kembali harus https, atau http ke perangkat itu sendiri (dipakai Claude Code). */
function alamatSah(teks) {
  const u = typeof teks === 'string' && teks.length <= 1000 && !teks.includes('#') ? urai(teks) : null;
  return (
    !!u && !u.username && !u.password && (u.protocol === 'https:' || (u.protocol === 'http:' && LOKAL.has(u.hostname)))
  );
}
/** Harus persis sama. Satu-satunya kelonggaran: nomor port di perangkat sendiri boleh berbeda (RFC 8252 bagian 7.3). */
export function alamatCocok(terdaftar, diminta) {
  if (!alamatSah(diminta)) return false;
  if (terdaftar.includes(diminta)) return true;
  const tanpaPort = teks => {
    const u = urai(teks);
    if (u?.protocol !== 'http:' || !LOKAL.has(u.hostname)) return null;
    u.port = '';
    return u.href;
  };
  const d = tanpaPort(diminta);
  return d !== null && terdaftar.some(t => tanpaPort(t) === d);
}

/** Nama yang dikirim aplikasi lain: tanpa huruf kendali dan pembalik arah tulisan, supaya tidak bisa menyamar. */
const rapikanNama = s =>
  String(s || '')
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

function bacaKlien(d) {
  const alamat = d?.redirect_uris;
  if (!Array.isArray(alamat) || !alamat.length || alamat.length > 10 || !alamat.every(alamatSah)) {
    throw new GalatOAuth('invalid_redirect_uri', 'Alamat kembali aplikasinya tidak sah.');
  }
  return { nama: rapikanNama(d.client_name) || 'Aplikasi tanpa nama', alamat };
}

const simpanKlien = (env, id, k, sampai) =>
  env.DB.prepare(
    `
  INSERT INTO klien (id, nama, alamat, sampai) VALUES (?1, ?2, ?3, ?4)
  ON CONFLICT(id) DO UPDATE SET nama = excluded.nama, alamat = excluded.alamat, sampai = excluded.sampai`,
  )
    .bind(id, k.nama, JSON.stringify(k.alamat), sampai)
    .run();

/** client_id berupa alamat https yang menunjuk ke dokumen klien. Alamat dalam jaringan sendiri tidak pernah dihubungi. */
function dokumenSah(id, asal) {
  const u = id.length <= 500 ? urai(id) : null;
  return (
    !!u &&
    u.href === id &&
    u.protocol === 'https:' &&
    !u.username &&
    !u.password &&
    !u.port &&
    !u.hash &&
    u.pathname !== '/' &&
    u.origin !== asal &&
    /\.[a-z][a-z0-9-]*$/.test(u.hostname) &&
    !/\.(local|localhost|internal|arpa|test)$/.test(u.hostname)
  );
}
async function bacaTerbatas(r, maks) {
  const pembaca = r.body?.getReader();
  const dekode = new TextDecoder();
  let teks = '';
  let ukuran = 0;
  while (pembaca) {
    const { done, value } = await pembaca.read();
    if (done) break;
    ukuran += value.byteLength;
    if (ukuran > maks) {
      await pembaca.cancel();
      throw new Error('terlalu besar');
    }
    teks += dekode.decode(value, { stream: true });
  }
  return teks + dekode.decode();
}
async function ambilDokumen(id) {
  let d;
  try {
    const r = await fetch(id, {
      redirect: 'manual',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (r.status !== 200) throw new Error('status ' + r.status);
    d = JSON.parse(await bacaTerbatas(r, 20_000));
  } catch (e) {
    console.warn('Dokumen klien tidak terbaca:', e.message);
    throw new GalatOAuth('invalid_client', 'Keterangan aplikasinya tidak bisa dibaca. Coba lagi sebentar lagi.');
  }
  if (d?.client_id !== id) throw new GalatOAuth('invalid_client', 'Keterangan aplikasinya tidak cocok.');
  return bacaKlien(d);
}

async function cariKlien(req, env, id) {
  const tidakDikenal = () =>
    new GalatOAuth(
      'invalid_client',
      'Aplikasi yang meminta tidak dikenal. Hapus sambungannya di aplikasi itu, lalu sambungkan lagi.',
    );
  if (typeof id !== 'string' || !id) throw tidakDikenal();
  const r = await env.DB.prepare('SELECT nama, alamat FROM klien WHERE id = ? AND sampai > ?')
    .bind(id, Date.now())
    .first();
  if (r) return { id, nama: r.nama, alamat: JSON.parse(r.alamat) };
  if (!dokumenSah(id, new URL(req.url).origin)) throw tidakDikenal();
  await batasi(env, `klien|${ipDari(req)}`, 30, 15 * MENIT);
  const k = await ambilDokumen(id);
  await simpanKlien(env, id, k, Date.now() + 10 * MENIT);
  return { id, ...k };
}

/** Pendaftaran klien otomatis (RFC 7591), untuk aplikasi yang belum memakai dokumen klien. */
export const daftarKlien = (req, env) =>
  jawabOAuth(async () => {
    await batasi(env, `klien-baru|${ipDari(req)}`, 60, 60 * MENIT);
    const k = bacaKlien(await bacaJson(req));
    const id = 'k' + acak(16);
    const kini = Date.now();
    await env.DB.prepare('DELETE FROM klien WHERE sampai < ?').bind(kini).run();
    await simpanKlien(env, id, k, kini + UMUR_KLIEN);
    return json(
      {
        client_id: id,
        client_id_issued_at: Math.floor(kini / 1000),
        client_name: k.nama,
        redirect_uris: k.alamat,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        scope: LINGKUP,
      },
      201,
    );
  });

// ---------- halaman izin ----------
const ISIAN = [
  'response_type',
  'client_id',
  'redirect_uri',
  'state',
  'code_challenge',
  'code_challenge_method',
  'scope',
  'resource',
];

async function bacaForm(req) {
  const jenis = req.headers.get('content-type') || '';
  if (!/^application\/x-www-form-urlencoded\b/i.test(jenis))
    throw new GalatOAuth('invalid_request', 'Kiriman tidak terbaca.');
  const teks = await req.text();
  if (teks.length > MAKS_FORM) throw new GalatOAuth('invalid_request', 'Kiriman terlalu besar.', 413);
  return bacaIsian(new URLSearchParams(teks));
}
/** Satu nilai per nama. Nama yang dobel ditolak, supaya tidak ada dua tafsir. */
function bacaIsian(p) {
  const hasil = Object.create(null);
  for (const [k, v] of p) {
    if (k in hasil) throw new GalatOAuth('invalid_request', 'Permintaannya tidak lengkap atau dobel.');
    hasil[k] = v;
  }
  return hasil;
}
const sumberCocok = (r, asal) => r === undefined || r.replace(/\/$/, '') === alamatMcp(asal);

/** Periksa permintaan izin. Kalau ada yang salah, pengguna tidak dilempar ke mana-mana; cukup diberi tahu di sini. */
async function periksaMinta(req, env, p) {
  const asal = new URL(req.url).origin;
  const klien = await cariKlien(req, env, p.client_id);
  if (!alamatCocok(klien.alamat, p.redirect_uri))
    throw new GalatOAuth('invalid_request', 'Alamat kembalinya tidak cocok dengan yang didaftarkan aplikasi itu.');
  if (p.response_type !== 'code')
    throw new GalatOAuth('unsupported_response_type', 'Cara meminta izinnya tidak didukung.');
  if (p.code_challenge_method !== 'S256' || !/^[\w-]{43}$/.test(p.code_challenge || ''))
    throw new GalatOAuth('invalid_request', 'Pengaman permintaannya (PKCE) tidak ada atau salah.');
  if (!sumberCocok(p.resource, asal))
    throw new GalatOAuth('invalid_target', 'Izin yang diminta bukan untuk Urus Diri di alamat ini.');
  if ((p.state || '').length > 4000) throw new GalatOAuth('invalid_request', 'Permintaannya terlalu panjang.');
  const isian = Object.fromEntries(ISIAN.filter(k => p[k] !== undefined).map(k => [k, p[k]]));
  return { klien, isian, situs: new URL(p.redirect_uri).hostname };
}

const kueDari = (req, nama) =>
  new RegExp(`(?:^|;\\s*)${nama}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.get('cookie') || '')?.[1];
/** Masuk dari halaman izin memakai kue sendiri yang singkat, supaya akun yang sedang dipakai di aplikasinya tidak terganggu. */
const kueIzin = (req, nilai, umur) =>
  `izin=${nilai}; Path=/api/oauth; HttpOnly; SameSite=Strict; Max-Age=${umur}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;

async function siapaDiSini(req, env) {
  for (const token of [kueDari(req, 'izin'), kueDari(req, 'sesi')]) {
    const r =
      token &&
      (await env.DB.prepare(
        'SELECT a.id, a.email, a.ai_hari AS hari, a.ai_ubah AS ubah FROM sesi s JOIN akun a ON a.id = s.akun WHERE s.token = ? AND s.sampai > ?',
      )
        .bind(await sha(token), Date.now())
        .first());
    if (r) return { ...r, token };
  }
  return null;
}
/** Tanda di formulir yang hanya bisa dibuat server ini untuk sesi dan permintaan ini (anti-CSRF). */
const tandaForm = (isian, token) => sha(`izin|${JSON.stringify(ISIAN.map(k => isian[k] ?? null))}|${token}`);

const jalurIzin = (isian, lebih) => '/api/oauth/izin?' + new URLSearchParams({ ...isian, ...lebih });
function alamatKembali(isian, asal, jawaban) {
  const u = new URL(isian.redirect_uri);
  for (const [k, v] of Object.entries({ ...jawaban, state: isian.state, iss: asal }))
    if (v !== undefined) u.searchParams.append(k, v);
  return u.href;
}

export async function izin(req, env) {
  try {
    return req.method === 'GET' ? await bukaIzin(req, env) : await jawabIzin(req, env);
  } catch (e) {
    if (e instanceof Galat) return halamanGalat(e.status, e.message);
    throw e;
  }
}

async function bukaIzin(req, env) {
  const { searchParams } = new URL(req.url);
  const p = bacaIsian(searchParams);
  const minta = await periksaMinta(req, env, p);
  const akun = p.akun === 'lain' ? null : await siapaDiSini(req, env);
  if (akun)
    return halamanIzin({
      ...minta,
      akun,
      tanda: await tandaForm(minta.isian, akun.token),
      ganti: jalurIzin(minta.isian, { akun: 'lain' }),
    });
  // Kue masuk tidak dikirim browser kalau halamannya dibuka dari situs lain (SameSite=Strict).
  // Pindah sekali lagi dari halaman kita sendiri membuat kuenya ikut, jadi yang sudah masuk tidak perlu mengetik sandi.
  if (!p.lanjut && !p.akun && !kueDari(req, 'sesi'))
    return halamanPindah(jalurIzin(minta.isian, { lanjut: '1' }), 'Membuka Urus Diri…', 'Lanjutkan');
  return halamanMasuk(minta);
}

async function jawabIzin(req, env) {
  const asal = new URL(req.url).origin;
  // Formulirnya hanya boleh dikirim dari halaman ini sendiri; tanpa Origin pun ditolak.
  if (req.headers.get('origin') !== asal) throw new Galat(403, 'Asal permintaan tidak dikenal.');
  const form = await bacaForm(req);
  const minta = await periksaMinta(req, env, form);
  const { klien, isian, situs } = minta;
  const nama = klien.nama;

  if (form.aksi === 'masuk') {
    let akun;
    try {
      const { email, sandi } = rapikanKredensial(form.email, form.sandi);
      akun = await cekMasuk(req, env, email, sandi);
    } catch (e) {
      if (!(e instanceof Galat)) throw e;
      return halamanMasuk({
        ...minta,
        galat: e.message,
        email: String(form.email || '').slice(0, 200),
        status: e.status,
      });
    }
    const token = acak(32);
    const kini = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sesi WHERE sampai < ?').bind(kini),
      env.DB.prepare('INSERT INTO sesi (token, akun, sampai) VALUES (?, ?, ?)').bind(
        await sha(token),
        akun.id,
        kini + UMUR_MASUK,
      ),
    ]);
    return new Response(null, {
      status: 303,
      headers: {
        location: jalurIzin(isian, { lanjut: '1' }),
        'cache-control': 'no-store',
        'set-cookie': kueIzin(req, token, UMUR_MASUK / 1000),
      },
    });
  }

  if (form.aksi === 'tolak') {
    await tutupMasuk(req, env);
    return halamanPindah(
      alamatKembali(isian, asal, { error: 'access_denied' }),
      'Tidak jadi disambungkan.',
      'Kembali ke ' + nama,
      kueIzin(req, '', 0),
    );
  }

  const akun = form.aksi === 'izinkan' ? await siapaDiSini(req, env) : null;
  if (!akun || form.tanda !== (await tandaForm(isian, akun.token)))
    throw new Galat(403, 'Halaman ini sudah terlalu lama terbuka. Ulangi menyambungkan dari aplikasi AI-nya.');
  const id = 's' + acak(12);
  const kode = acak(32);
  const kini = Date.now();
  await bersihkan(env, kini);
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO sambungan (id, akun, klien, nama, situs, dibuat, dipakai) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(id, akun.id, klien.id, nama, situs, kini, kini),
    env.DB.prepare(
      "INSERT INTO sambungan_token (token, sambungan, jenis, sampai, alamat, tantangan) VALUES (?, ?, 'kode', ?, ?, ?)",
    ).bind(await sha(kode), id, kini + UMUR_KODE, isian.redirect_uri, isian.code_challenge),
  ]);
  await tutupMasuk(req, env);
  return halamanPindah(
    alamatKembali(isian, asal, { code: kode }),
    'Diizinkan.',
    'Kembali ke ' + nama,
    kueIzin(req, '', 0),
  );
}

async function tutupMasuk(req, env) {
  const token = kueDari(req, 'izin');
  if (token)
    await env.DB.prepare('DELETE FROM sesi WHERE token = ?')
      .bind(await sha(token))
      .run();
}
const bersihkan = (env, kini) =>
  env.DB.batch([
    env.DB.prepare('DELETE FROM percobaan WHERE sampai < ?').bind(kini),
    env.DB.prepare('DELETE FROM sambungan_token WHERE sampai < ?').bind(kini),
    env.DB.prepare('DELETE FROM sambungan WHERE id NOT IN (SELECT sambungan FROM sambungan_token)'),
  ]);

// ---------- token ----------
async function jawabOAuth(kerja) {
  try {
    return await kerja();
  } catch (e) {
    if (!(e instanceof Galat)) throw e;
    const kode = e.kode || (e.status === 429 ? 'temporarily_unavailable' : 'invalid_request');
    return json({ error: kode, error_description: e.message }, e.status);
  }
}

const dariTantangan = async bukti => (await sha(bukti)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const batal = pesan => new GalatOAuth('invalid_grant', pesan);

/** Buat pasangan token baru. Kalau sambungannya baru saja diputus, tidak ada yang tersimpan dan izinnya batal. */
async function tokenBaru(env, sambungan) {
  const akses = acak(32);
  const segar = acak(32);
  const kini = Date.now();
  const taruh = (hash, jenis, sampai) =>
    env.DB.prepare(
      'INSERT INTO sambungan_token (token, sambungan, jenis, sampai) SELECT ?1, id, ?2, ?3 FROM sambungan WHERE id = ?4 RETURNING token',
    ).bind(hash, jenis, sampai, sambungan);
  const [, a] = await env.DB.batch([
    env.DB.prepare('DELETE FROM sambungan_token WHERE sambungan = ? AND sampai < ?').bind(sambungan, kini),
    taruh(await sha(akses), 'akses', kini + UMUR_AKSES),
    taruh(await sha(segar), 'segar', kini + UMUR_SEGAR),
  ]);
  if (!a.results.length) throw batal('Sambungannya sudah diputus.');
  return json(
    { access_token: akses, token_type: 'Bearer', expires_in: UMUR_AKSES / 1000, refresh_token: segar, scope: LINGKUP },
    200,
    { pragma: 'no-cache' },
  );
}

const cariToken = async (env, token, jenis) =>
  env.DB.prepare(
    `
  SELECT t.*, s.klien FROM sambungan_token t JOIN sambungan s ON s.id = t.sambungan
  WHERE t.token = ? AND t.jenis = ? AND t.sampai > ?`,
  )
    .bind(await sha(String(token || '')), jenis, Date.now())
    .first();
const putus = (env, id) => env.DB.prepare('DELETE FROM sambungan WHERE id = ?').bind(id).run();

async function tukarKode(env, p) {
  const t = await cariToken(env, p.code, 'kode');
  if (!t || t.klien !== p.client_id) throw batal('Kodenya salah atau sudah kedaluwarsa.');
  if (p.redirect_uri !== undefined && p.redirect_uri !== t.alamat)
    throw batal('Alamat kembalinya tidak sama dengan saat meminta izin.');
  if (!/^[\w.~-]{43,128}$/.test(p.code_verifier || '') || (await dariTantangan(p.code_verifier)) !== t.tantangan)
    throw batal('Bukti PKCE-nya salah.');
  const r = await env.DB.prepare(
    'UPDATE sambungan_token SET terpakai = ? WHERE token = ? AND terpakai = 0 RETURNING token',
  )
    .bind(Date.now(), t.token)
    .first();
  if (!r) {
    await putus(env, t.sambungan); // satu kode dipakai dua kali: mungkin dicuri
    throw batal('Kodenya sudah pernah dipakai.');
  }
  return tokenBaru(env, t.sambungan);
}

async function perbaruiToken(env, p) {
  const t = await cariToken(env, p.refresh_token, 'segar');
  const kini = Date.now();
  if (!t || t.klien !== p.client_id) throw batal('Izinnya sudah habis atau diputus. Sambungkan lagi.');
  if (t.terpakai && t.terpakai < kini - JEDA_ULANG) {
    await putus(env, t.sambungan); // token lama muncul lagi: ada salinan di tempat lain
    throw batal('Izinnya diputus demi keamanan. Sambungkan lagi.');
  }
  const jawab = await tokenBaru(env, t.sambungan);
  await env.DB.prepare(
    'UPDATE sambungan_token SET terpakai = ?1, sampai = min(sampai, ?2) WHERE token = ?3 AND terpakai = 0',
  )
    .bind(kini, kini + UMUR_TERPAKAI, t.token)
    .run();
  return jawab;
}

export const tukarToken = (req, env) =>
  jawabOAuth(async () => {
    try {
      const p = await bacaForm(req);
      if (!sumberCocok(p.resource, new URL(req.url).origin))
        throw new GalatOAuth('invalid_target', 'Token yang diminta bukan untuk Urus Diri di alamat ini.');
      if (p.grant_type === 'authorization_code') return await tukarKode(env, p);
      if (p.grant_type === 'refresh_token') return await perbaruiToken(env, p);
      throw new GalatOAuth('unsupported_grant_type', 'Cara menukar tokennya tidak didukung.');
    } catch (e) {
      if (e instanceof Galat) await batasi(env, `token|${ipDari(req)}`, 200, 15 * MENIT);
      throw e;
    }
  });

/** Aplikasi AI memutus sambungannya sendiri (RFC 7009). Jawabannya selalu sama, dikenal atau tidak. */
export const cabut = (req, env) =>
  jawabOAuth(async () => {
    const p = await bacaForm(req);
    await env.DB.prepare(
      `DELETE FROM sambungan WHERE klien = ?2 AND id IN
    (SELECT sambungan FROM sambungan_token WHERE token = ?1 AND jenis IN ('akses', 'segar'))`,
    )
      .bind(await sha(String(p.token || '')), String(p.client_id || ''))
      .run();
    return json({});
  });

/** Pemilik token akses, atau null. Dicek ke database setiap kali, jadi sambungan yang diputus langsung mati. */
export async function pemilikToken(req, env) {
  const token = /^Bearer ([0-9a-f]{64})$/i.exec(req.headers.get('authorization') || '')?.[1];
  const kini = Date.now();
  if (!token) return null;
  const r = await env.DB.prepare(
    `
    SELECT s.id, s.akun, s.dipakai, a.ai_hari AS hari, a.ai_ubah AS ubah FROM sambungan_token t
    JOIN sambungan s ON s.id = t.sambungan JOIN akun a ON a.id = s.akun
    WHERE t.token = ? AND t.jenis = 'akses' AND t.sampai > ?`,
  )
    .bind(await sha(token), kini)
    .first();
  if (r && kini - r.dipakai > 5 * MENIT)
    await env.DB.prepare('UPDATE sambungan SET dipakai = ? WHERE id = ?').bind(kini, r.id).run();
  return r;
}

// ---------- pengaturan ----------
export const putuskanSemua = (env, akun) => env.DB.prepare('DELETE FROM sambungan WHERE akun = ?').bind(akun);

/** Untuk layar Pengaturan. `akun` sudah diperiksa pemanggilnya; `id` hanya ada saat memutus satu sambungan. */
export async function sambungan(req, env, akun, id) {
  if (req.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM sambungan WHERE id = ? AND akun = ?').bind(id, akun.id).run();
  } else if (req.method === 'POST') {
    // Boleh salah satu saja; yang tidak dikirim tidak berubah.
    const { hari, ubah } = await bacaJson(req);
    const sah = v => v === undefined || typeof v === 'boolean';
    if (!sah(hari) || !sah(ubah) || (hari === undefined && ubah === undefined))
      throw new Galat(400, 'Kiriman tidak terbaca.');
    const angka = v => (v === undefined ? null : +v);
    await env.DB.prepare('UPDATE akun SET ai_hari = coalesce(?, ai_hari), ai_ubah = coalesce(?, ai_ubah) WHERE id = ?')
      .bind(angka(hari), angka(ubah), akun.id)
      .run();
  }
  const [a, s] = await env.DB.batch([
    env.DB.prepare('SELECT ai_hari AS hari, ai_ubah AS ubah FROM akun WHERE id = ?').bind(akun.id),
    // Yang izinnya diberikan tapi tidak pernah jadi dipakai aplikasinya tidak ikut ditampilkan.
    env.DB.prepare(
      `SELECT id, nama, situs, dibuat, dipakai FROM sambungan s WHERE akun = ?
      AND EXISTS (SELECT 1 FROM sambungan_token t WHERE t.sambungan = s.id AND t.jenis = 'segar' AND t.sampai > ?) ORDER BY dibuat DESC`,
    ).bind(akun.id, Date.now()),
  ]);
  const { hari, ubah } = a.results[0];
  return json({ alamat: alamatMcp(new URL(req.url).origin), hari: !!hari, ubah: !!ubah, daftar: s.results });
}

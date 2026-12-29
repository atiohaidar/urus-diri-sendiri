// Kunci catatan. Isinya diacak di perangkat dengan sandi pemiliknya (PBKDF2 + AES-GCM); server hanya menerima acakannya.
// Kuncinya hanya ada di memori selama catatannya terbuka. Sandi tidak disimpan di mana pun.
import { gabungTeks } from './gabung.js';

const PUTARAN = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();
const dariB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function b64(u) {
  let s = '';
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
}

/** garam + putaran -> CryptoKey */
const pegang = new Map();
const nama = k => k.g + '|' + k.p;
async function turunkan(sandi, k) {
  const bahan = await crypto.subtle.importKey('raw', enc.encode(sandi.normalize('NFC')), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: dariB64(k.g), iterations: k.p },
    bahan,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
const ikat = id => enc.encode('urus-diri|' + id); // acakan satu catatan tidak bisa dipindah ke catatan lain
async function urai(id, k, kunci) {
  if (!kunci) throw new Error('terkunci');
  return dec.decode(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: dariB64(k.v), additionalData: ikat(id) }, kunci, dariB64(k.d)),
  );
}

/** Salinan kunci untuk catatan yang sedang terbuka, supaya simpanan terakhirnya selesai walau kuncinya sudah dilupakan. */
export const salin = () => new Map(pegang);
export const terbuka = isi => pegang.has(nama(isi.kunci));
export const lupakan = () => pegang.clear();

/** Acak teks dengan kunci yang sedang dipegang. `pakai` = { g, p } */
export async function acak(id, teks, pakai, dari = pegang) {
  const v = crypto.getRandomValues(new Uint8Array(12));
  const d = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: v, additionalData: ikat(id) },
    dari.get(nama(pakai)),
    enc.encode(teks),
  );
  return { g: pakai.g, p: pakai.p, v: b64(v), d: b64(new Uint8Array(d)) };
}
/** Siapkan sandi yang belum pernah dipakai. */
export async function sandiBaru(sandi) {
  const k = { g: b64(crypto.getRandomValues(new Uint8Array(16))), p: PUTARAN };
  pegang.set(nama(k), await turunkan(sandi, k));
  return k;
}
/** Coba sandi pada satu catatan terkunci. true kalau cocok; kuncinya lalu dipegang. */
export async function coba(id, isi, sandi) {
  const semua = [isi.kunci, ...(isi.kunciLain || []).flatMap(x => [x.kunci, x.dasar?.kunci])].filter(Boolean);
  let cocok = false;
  const sudah = new Set();
  for (const k of semua) {
    if (sudah.has(nama(k))) continue;
    sudah.add(nama(k));
    try {
      const kunci = await turunkan(sandi, k);
      await urai(id, k, kunci);
      pegang.set(nama(k), kunci);
      cocok ||= k === isi.kunci;
    } catch {
      /* bukan sandinya */
    }
  }
  return cocok;
}
/** Buka isi catatan, sekalian gabungkan versi dari perangkat lain yang tadinya tidak bisa digabung karena teracak. */
export async function bukaIsi(id, isi, dari = pegang) {
  const { kunci, kunciLain, ...lain } = isi;
  let teks = await urai(id, kunci, dari.get(nama(kunci)));
  let sisa = [];
  for (const x of kunciLain || []) {
    try {
      const baca = y => (y.kunci ? urai(id, y.kunci, dari.get(nama(y.kunci))) : y.polos || '');
      teks = gabungTeks(await baca(x.dasar || {}), teks, await baca(x));
    } catch {
      sisa.push(x);
    } // dikunci dengan sandi lain: tetap disimpan, jangan dibuang
  }
  return { isi: { ...lain, teks }, sisa, digabung: (kunciLain?.length || 0) > sisa.length };
}

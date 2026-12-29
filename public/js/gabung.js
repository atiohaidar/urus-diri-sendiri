// Penggabungan tiga arah: versi dasar + versi perangkat ini + versi perangkat lain.
// Prinsipnya: kalau ragu, simpan keduanya. Tulisan tidak pernah dibuang diam-diam.
import { gabungCorat, perluCorat } from './gelembung.js';

/** JSON dengan urutan kunci tetap, supaya dua isi yang sama selalu jadi teks yang sama. */
export const kanon = v =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map(k => [k, x[k]]),
        )
      : x,
  );
const sama = (a, b) => kanon(a) === kanon(b);

/** Untuk tiap unsur `a`, posisi pasangannya di `b` (atau -1). */
export function pasangan(a, b) {
  const hasil = new Array(a.length).fill(-1);
  let awal = 0;
  let x = a.length;
  let y = b.length;
  while (awal < x && awal < y && a[awal] === b[awal]) {
    hasil[awal] = awal;
    awal++;
  }
  while (x > awal && y > awal && a[x - 1] === b[y - 1]) hasil[--x] = --y;
  const n = x - awal;
  const m = y - awal;
  if (!n || !m || n * m > 4_000_000) return hasil;
  const L = m + 1;
  const t = new Uint32Array((n + 1) * L);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) {
      t[i * L + j] =
        a[awal + i] === b[awal + j] ? t[(i + 1) * L + j + 1] + 1 : Math.max(t[(i + 1) * L + j], t[i * L + j + 1]);
    }
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[awal + i] === b[awal + j]) hasil[awal + i++] = awal + j++;
    else if (t[(i + 1) * L + j] >= t[i * L + j + 1]) i++;
    else j++;
  }
  return hasil;
}

const samaDeret = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

function gabungDeret(dasar, kita, sana, bentrok) {
  const mk = pasangan(dasar, kita);
  const ms = pasangan(dasar, sana);
  const hasil = [];
  let i = 0;
  let j = 0;
  let k = 0;
  while (true) {
    let s = i;
    while (s < dasar.length && (mk[s] < 0 || ms[s] < 0)) s++;
    const habis = s >= dasar.length;
    const d = dasar.slice(i, s);
    const a = kita.slice(j, habis ? undefined : mk[s]);
    const b = sana.slice(k, habis ? undefined : ms[s]);
    if (samaDeret(a, d) || samaDeret(a, b)) hasil.push(...b);
    else if (samaDeret(b, d)) hasil.push(...a);
    else {
      const r = bentrok(d, a, b);
      if (!r) return null;
      hasil.push(...r);
    }
    if (habis) return hasil;
    hasil.push(dasar[s]);
    i = s + 1;
    j = mk[s] + 1;
    k = ms[s] + 1;
  }
}

/** Satu baris yang diubah di dua tempat, digabung per kata. null kalau kata yang sama diganti berbeda. */
function gabungBaris(d, a, b) {
  if (a === d || a === b) return b;
  if (b === d) return a;
  const kata = s => s.match(/\s+|\S+/g) || [];
  const r = gabungDeret(kata(d), kata(a), kata(b), (kd, ka, kb) => {
    const x = ka.join('');
    const y = kb.join('');
    if (x && y && x.startsWith(y)) return ka;
    if (x && y && y.startsWith(x)) return kb;
    return kd.length ? null : [...ka, ...kb];
  });
  return r && r.join('');
}

/** Apakah `panjang` hanya kelanjutan ketikan dari `pendek`? */
const lanjutan = (pendek, panjang) =>
  pendek.length <= panjang.length &&
  pendek.every((x, i) => (i === pendek.length - 1 ? panjang[i].startsWith(x) : panjang[i] === x));

export function gabungTeks(dasar, kita, sana) {
  if (kita === dasar || kita === sana) return sana;
  if (sana === dasar) return kita;
  const baris = s => (s ? s.split('\n') : []);
  let d = baris(dasar);
  let a = baris(kita);
  let b = baris(sana);
  let u;
  // Baris yang dipindah terlihat seperti dihapus lalu ditulis baru, dan bisa jadi dobel. Samakan dulu urutannya.
  if ((u = ikutUrutan(d, a, b))) [d, b] = u;
  else if ((u = ikutUrutan(d, b, a))) [d, a] = u;
  return gabungDeret(d, a, b, gabungPotongan).join('\n');
}

/** Pasangkan baris lama dengan bentuk barunya walau urutannya berubah: indeks lama -> indeks baru. */
function pasanganBebas(d, x) {
  const hasil = new Array(d.length).fill(-1);
  const ada = new Map();
  const dipakai = new Set();
  const kunci = s => kataBaris(s).join(' ');
  x.forEach((s, j) => {
    const k = kunci(s);
    if (k) ada.has(k) ? ada.get(k).push(j) : ada.set(k, [j]);
  });
  d.forEach((s, i) => {
    const j = ada.get(kunci(s))?.shift();
    if (j !== undefined) {
      hasil[i] = j;
      dipakai.add(j);
    }
  });
  const sisaD = d.flatMap((s, i) => (hasil[i] < 0 && s.trim() ? [i] : []));
  const sisaX = x.flatMap((s, j) => (!dipakai.has(j) && s.trim() ? [j] : []));
  if (sisaD.length * sisaX.length > 40_000) return hasil;
  for (const [, i, j] of sisaD
    .flatMap(i => sisaX.map(j => [mirip(d[i], x[j]), i, j]))
    .filter(([n]) => n)
    .sort((p, q) => q[0] - p[0]))
    if (hasil[i] < 0 && !dipakai.has(j)) {
      hasil[i] = j;
      dipakai.add(j);
    }
  return hasil;
}
/** Kalau `a` memindahkan baris, kembalikan [d, b] dengan urutan yang sama seperti `a`. Baris tanpa pasangan ikut baris di atasnya. */
function ikutUrutan(d, a, b) {
  const pa = pasanganBebas(d, a);
  const ada = pa.filter(j => j >= 0);
  if (ada.every((j, i) => !i || j > ada[i - 1])) return null;
  const kelompok = [{ j: -1, i: [] }];
  pa.forEach((j, i) => {
    if (j >= 0) kelompok.push({ j, i: [i] });
    else kelompok.at(-1).i.push(i);
  });
  const urut = kelompok.sort((p, q) => p.j - q.j).flatMap(k => k.i);
  const milik = new Map();
  pasanganBebas(d, b).forEach((j, i) => {
    if (j >= 0) milik.set(j, i);
  });
  const depan = [];
  const ekor = new Map();
  let kini = depan;
  b.forEach((s, j) => {
    if (milik.has(j)) ekor.set(milik.get(j), (kini = [s]));
    else kini.push(s);
  });
  return [urut.map(i => d[i]), [...depan, ...urut.flatMap(i => ekor.get(i) || [])]];
}

const kataBaris = s => s.replace(/^\s*(?:- \[[ xX]?\]|-|\d+\.|#)\s/, '').match(/\S+/g) || [];
/** Seberapa mungkin dua baris adalah baris yang sama sebelum dan sesudah disunting: 0 sampai 1. */
function mirip(x, y) {
  if (x === y) return 1;
  const a = kataBaris(x);
  const b = kataBaris(y);
  if (!a.length || !b.length) return 0;
  const sisa = [...b];
  let n = 0;
  for (const k of a) {
    const i = sisa.indexOf(k);
    if (i >= 0) {
      sisa.splice(i, 1);
      n++;
    }
  }
  if (n / Math.min(a.length, b.length) >= 0.5) return 0.5 + (n / (a.length + b.length)) * 0.98;
  return x.startsWith(y) || y.startsWith(x) ? 0.5 : 0; // kata terakhir masih diketik
}
/** Pasangkan baris lama dengan bentuk barunya, urutannya tetap. */
export function pasanganMirip(d, x) {
  const n = d.length;
  const m = x.length;
  const L = m + 1;
  const t = new Float64Array((n + 1) * L);
  const nilai = new Float64Array(n * m);
  const hasil = new Array(n).fill(-1);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) {
      const s = (nilai[i * m + j] = mirip(d[i], x[j]));
      t[i * L + j] = Math.max(t[(i + 1) * L + j], t[i * L + j + 1], s ? s + t[(i + 1) * L + j + 1] : 0);
    }
  for (let i = 0, j = 0; i < n && j < m;) {
    const s = nilai[i * m + j];
    if (s && t[i * L + j] === s + t[(i + 1) * L + j + 1]) hasil[i++] = j++;
    else if (t[i * L + j] === t[(i + 1) * L + j]) i++;
    else j++;
  }
  return hasil;
}
/** Baris yang baru di kedua sisi. */
function gabungBaru(a, b) {
  if (!a.length || !b.length) return a.length ? a : b;
  if (lanjutan(a, b)) return b;
  if (lanjutan(b, a)) return a;
  return [...a, ...b.filter(x => !a.includes(x))];
}
/** Bagian yang diubah di kedua sisi: cocokkan tiap baris dengan asalnya, baru gabungkan satu per satu. */
function gabungPotongan(d, a, b) {
  if (d.length * Math.max(a.length, b.length) > 40_000) return gabungBaru(a, b);
  const ma = pasanganMirip(d, a);
  const mb = pasanganMirip(d, b);
  const hasil = [];
  let j = 0;
  let k = 0;
  let sa = [];
  let sb = []; // baris baru yang menunggu ditulis
  const tulis = () => {
    hasil.push(...gabungBaru(sa, sb));
    sa = [];
    sb = [];
  };
  d.forEach((x, i) => {
    const ada = ma[i] >= 0;
    const adb = mb[i] >= 0;
    if (ada) {
      sa.push(...a.slice(j, ma[i]));
      j = ma[i] + 1;
    }
    if (adb) {
      sb.push(...b.slice(k, mb[i]));
      k = mb[i] + 1;
    }
    if (ada && adb) {
      const p = a[ma[i]];
      const q = b[mb[i]];
      const r = gabungBaris(x, p, q);
      tulis();
      hasil.push(...(r === null ? [p, q] : [r]));
    } else if (ada && a[ma[i]] !== x) {
      tulis();
      hasil.push(a[ma[i]]);
    } // dihapus di sana, disunting di sini: suntingan menang
    else if (adb && b[mb[i]] !== x) {
      tulis();
      hasil.push(b[mb[i]]);
    }
  });
  sa.push(...a.slice(j));
  sb.push(...b.slice(k));
  tulis();
  return hasil;
}

const objek = v => v && typeof v === 'object' && !Array.isArray(v);

// Catatan terkunci: isinya teracak, jadi tidak bisa digabung di sini. Kalau dua sisi berubah, keduanya dibawa
// (beserta dasarnya) di `kunciLain`, dan baru digabung saat kuncinya dibuka.
const isiSegel = v => kanon(v.kunci ? [v.kunci, v.kunciLain] : [v.teks || '']);
const segel = v => (v.kunci ? { kunci: v.kunci } : { polos: v.teks || '' });
const bagianSegel = v => ({ teks: v.teks, kunci: v.kunci, kunciLain: v.kunciLain, ikut: v.ikut });
function gabungSegel(d, kita, sana) {
  const k = isiSegel(kita);
  const s = isiSegel(sana);
  const a = isiSegel(d);
  if (k === s || k === a) return bagianSegel(sana);
  if (s === a) return bagianSegel(kita);
  const [utama, lain] = kita.kunci ? [kita, sana] : [sana, kita];
  const semua = [...(utama.kunciLain || []), ...(lain.kunciLain || []), { ...segel(lain), dasar: segel(d) }];
  return { ...bagianSegel(utama), kunciLain: [...new Map(semua.map(x => [kanon(x), x])).values()] };
}

/** Gabungkan isi rekaman per bagian. `dasar` boleh kosong (dibuat di dua perangkat sekaligus). */
export function gabungIsi(dasar, kita, sana) {
  const d = dasar || {};
  const hasil = {};
  for (const k of new Set([...Object.keys(sana), ...Object.keys(kita)])) {
    let v;
    if (sama(kita[k], d[k])) v = sana[k];
    else if (sama(sana[k], d[k]) || sama(kita[k], sana[k])) v = kita[k];
    else if (k === 'diubah') v = Math.max(kita[k] || 0, sana[k] || 0);
    else if (objek(kita[k]) && objek(sana[k])) v = gabungIsi(d[k], kita[k], sana[k]);
    else if (TEKS.has(k) && typeof kita[k] === 'string' && typeof sana[k] === 'string')
      v = gabungTeks(d[k] || '', kita[k], sana[k]);
    else v = kita[k];
    if (v !== undefined) hasil[k] = v;
  }
  if (kita.kunci || sana.kunci) {
    Object.assign(hasil, gabungSegel(d, kita, sana));
    for (const k in hasil) if (hasil[k] === undefined) delete hasil[k];
    if (hasil.kunci) delete hasil.corat; // yang terkunci tidak membawa jejak isinya
  } else if (perluCorat(d, kita, sana)) Object.assign(hasil, gabungCorat(d, kita, sana));
  // Dibuang di satu perangkat tapi masih ditulis di perangkat lain: catatannya tetap hidup.
  if (hasil.buang && 'teks' in d) {
    const [buang, lain] = kita.buang ? [kita, sana] : [sana, kita];
    if (buang.buang && !lain.buang && isiSegel(lain) !== isiSegel(d)) delete hasil.buang;
  }
  return hasil;
}
const TEKS = new Set(['teks', 'berhasil', 'hambatan', 'besok', 'rencana', 'kerja', 'momen']);

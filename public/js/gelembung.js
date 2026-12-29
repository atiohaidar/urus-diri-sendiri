// Data corat-coret. Tanpa DOM, supaya bisa diuji di Node.
//
// Isi gelembung hanya ada di `teks` (satu baris atau lebih per gelembung), jadi editor, pencarian, ekspor, kunci, AI, dan
// versi lama aplikasi tetap membaca catatan biasa. `corat` hanya mencatat baris mana milik gelembung mana:
//   corat: { [id]: { w: waktu, s: sidik tiap baris, 4 huruf per baris, ke: catatan yang dibuat darinya } }
// Kalau `teks` diubah tanpa `corat` ikut diubah, baris dan gelembungnya dicocokkan lagi di sini.
import { pasangan, pasanganMirip, gabungTeks, gabungIsi, kanon } from './gabung.js';

/** Penanda pendek isi satu baris. Sengaja pendek: cukup untuk mencocokkan, tidak cukup untuk membaca isinya. */
export function sidik(baris) {
  let h = 2166136261;
  for (const c of baris.trimEnd()) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return (((h ^ (h >>> 15)) >>> 0) % 1679616).toString(36).padStart(4, '0');
}
const urutWaktu = (a, b) => a.w - b.w || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Baris baru -> indeks baris lama yang jadi asalnya, atau -1. lama: [{ h, t? }]; t hanya ada kalau isi lamanya diketahui. */
function asalBaris(lama, baris) {
  const h = baris.map(sidik);
  const asal = new Array(baris.length).fill(-1);
  const jangkar = pasangan(
    lama.map(x => x.h),
    h,
  );
  const ketemu = jangkar.map(j => j >= 0);
  jangkar.forEach((j, i) => {
    if (j >= 0) asal[j] = i;
  });
  // Dipindah: isinya sama, tempatnya lain.
  const bebas = new Map();
  baris.forEach((b, j) => {
    if (asal[j] < 0 && b.trim()) bebas.set(h[j], [...(bebas.get(h[j]) || []), j]);
  });
  const kosong = sidik('');
  lama.forEach((x, i) => {
    const j = ketemu[i] || x.h === kosong ? undefined : bebas.get(x.h)?.shift();
    if (j !== undefined) {
      asal[j] = i;
      ketemu[i] = true;
    }
  });
  // Disunting di tempat: cari di antara dua jangkar yang sama.
  for (let i = 0, j = 0; i <= lama.length; i++) {
    let a = i;
    while (a < lama.length && jangkar[a] < 0) a++;
    const batas = a < lama.length ? jangkar[a] : baris.length;
    const l = [];
    const x = [];
    for (let n = i; n < a; n++) if (!ketemu[n] && lama[n].h !== kosong) l.push(n);
    for (let n = j; n < batas; n++) if (asal[n] < 0 && baris[n].trim()) x.push(n);
    const kenal = l.every(n => lama[n].t !== undefined);
    const pasang = (n, m) => {
      asal[m] = n;
    };
    if (l.length && x.length) {
      if (kenal && l.length * x.length <= 40_000)
        pasanganMirip(
          l.map(n => lama[n].t),
          x.map(m => baris[m]),
        ).forEach((m, n) => {
          if (m >= 0) {
            pasang(l[n], x[m]);
            ketemu[l[n]] = true;
          }
        });
      const sisaL = l.filter(n => !ketemu[n]);
      const sisaX = x.filter(m => asal[m] < 0);
      if (!kenal || sisaL.length === sisaX.length) sisaL.slice(0, sisaX.length).forEach((n, k) => pasang(n, sisaX[k]));
    }
    i = a;
    j = batas + 1;
  }
  return asal;
}

/**
 * Bagi teks menjadi gelembung, urut menurut tempatnya di teks: [{ id, w, ke, baris: [nomor baris] }].
 * Baris yang belum punya gelembung (ditulis di editor) jadi gelembung sendiri. ID-nya dihitung dari waktu dan isinya,
 * jadi semua perangkat memberi ID yang sama tanpa harus menyimpannya dulu.
 */
function bagi(corat, teks, kini, kenal) {
  const baris = teks.split('\n');
  const meta = Object.entries(corat || {})
    .map(([id, m]) => ({ id, ...m }))
    .sort(urutWaktu);
  const lama = [];
  for (const m of meta) (m.s || '').match(/.{4}/g)?.forEach((h, k) => lama.push({ m, h, t: kenal?.get(m.id)?.[k] }));
  const asal = asalBaris(lama, baris);
  const milik = asal.map(i => (i < 0 ? null : lama[i].m));
  const hasil = new Map();
  // Baris kosong atau sisipan di tengah gelembung ikut gelembung itu.
  let lalu = -1;
  milik.forEach((m, j) => {
    if (!m) return;
    if (lalu >= 0 && milik[lalu] === m) for (let n = lalu + 1; n < j; n++) milik[n] = m;
    lalu = j;
  });
  let n = 0;
  baris.forEach((b, j) => {
    let m = milik[j];
    if (!m) {
      if (!b.trim()) return;
      m = { w: kini + n++ };
      m.id = 'x' + m.w.toString(36) + sidik(b);
      while (hasil.has(m.id)) m.id += '0';
    }
    if (!hasil.has(m.id)) {
      const { s, ...x } = m;
      hasil.set(m.id, { ...x, baris: [] });
    }
    hasil.get(m.id).baris.push(j);
  });
  return [...hasil.values()];
}
const waktuIsi = isi => isi.diubah || isi.dibuat || 0;
const catat = (daftar, baris) =>
  Object.fromEntries(daftar.map(({ id, baris: b, ...m }) => [id, { ...m, s: b.map(j => sidik(baris[j])).join('') }]));

const ingat = new WeakMap();
function baca(isi) {
  let r = ingat.get(isi);
  if (!r) ingat.set(isi, (r = bagi(isi.corat, isi.teks || '', waktuIsi(isi))));
  return r;
}
/** Gelembung untuk ditampilkan, urut waktu: [{ id, w, ke, teks }]. */
export function gelembung(isi) {
  const baris = (isi?.teks || '').split('\n');
  return !isi?.corat
    ? []
    : baca(isi)
        .map(({ baris: b, ...g }) => ({ ...g, teks: b.map(j => baris[j]).join('\n') }))
        .sort((a, b) => a.w - b.w);
}
export const iniCorat = isi => !!isi?.corat && !isi.kunci && !isi.buang;
/** Kolam ide: corat-coret umum dengan ID tetap, jadi semua perangkat mengisi kolam yang sama. */
export const iniKolam = id => /^c-kolam(-\d+)?$/.test(id || '');
const LAPANG = 300_000; // satu catatan paling banyak 600 ribu huruf
/** Kolam yang dipakai sekarang. Yang dikunci, dibuang, atau sudah penuh dilewati, dan kolam berikutnya dimulai. */
export function kolamKini(semua) {
  for (let n = 1; ; n++) {
    const id = n > 1 ? 'c-kolam-' + n : 'c-kolam';
    const isi = semua.get(id)?.isi;
    if (!isi || (iniCorat(isi) && (isi.teks || '').length + Object.keys(isi.corat).length * 40 < LAPANG)) return id;
  }
}

/** Dipakai editor: isi baru untuk `teks`, dengan `corat` yang ikut menyesuaikan. */
export function selaras(dulu, teks, kini = Date.now()) {
  if (!dulu?.corat || dulu.kunci) return { teks };
  if (teks === dulu.teks) return { teks, corat: dulu.corat };
  const lama = baca(dulu);
  const bl = (dulu.teks || '').split('\n');
  const baru = teks.split('\n');
  return {
    teks,
    corat: catat(bagi(catat(lama, bl), teks, kini, new Map(lama.map(g => [g.id, g.baris.map(j => bl[j])]))), baru),
  };
}

/** Sisipkan gelembung menurut waktunya; yang terbaru jatuh di akhir. g: { id, w, teks, ... } */
export function sisip(isi, { teks, id, ...m }) {
  const baru = teks.split('\n');
  if (!isi.teks?.trim()) return { ...isi, teks, corat: catat([{ ...m, id, baris: baru.map((_, j) => j) }], baru) };
  const baris = isi.teks.replace(/\n+$/, '').split('\n');
  const lama = baca(isi);
  while (lama.some(g => g.w === m.w)) m.w++; // dua kiriman dalam sekejap tetap berurutan
  const di = Math.min(baris.length, ...lama.filter(g => g.w > m.w).map(g => g.baris[0]));
  const jadi = [...baris.slice(0, di), ...baru, ...baris.slice(di)];
  return {
    ...isi,
    teks: jadi.join('\n'),
    corat: catat(
      [
        ...lama.map(g => ({ ...g, baris: g.baris.map(j => (j < di ? j : j + baru.length)) })),
        { ...m, id, baris: baru.map((_, j) => di + j) },
      ],
      jadi,
    ),
  };
}
export function cabut(isi, id) {
  const buang = new Set(baca(isi).find(g => g.id === id)?.baris);
  const baris = (isi.teks || '').split('\n');
  const { [id]: _, ...corat } = catat(baca(isi), baris);
  return { ...isi, teks: baris.filter((_, j) => !buang.has(j)).join('\n'), corat };
}
/** Ganti tulisan satu gelembung di tempatnya; waktunya tetap. */
export function ganti(isi, id, teks) {
  const lama = baca(isi);
  const g = lama.find(x => x.id === id);
  const baru = teks.split('\n');
  const jadi = [];
  const ke = new Map();
  if (!g) return isi;
  let di;
  (isi.teks || '').split('\n').forEach((b, j) => {
    if (j === g.baris[0]) {
      di = jadi.length;
      jadi.push(...baru);
    }
    if (!g.baris.includes(j)) {
      ke.set(j, jadi.length);
      jadi.push(b);
    }
  });
  return {
    ...isi,
    teks: jadi.join('\n'),
    corat: catat(
      lama.map(x => ({ ...x, baris: x === g ? baru.map((_, k) => di + k) : x.baris.map(j => ke.get(j)) })),
      jadi,
    ),
  };
}
export function tandai(isi, id, ke) {
  const corat = catat(baca(isi), (isi.teks || '').split('\n'));
  return corat[id] ? { ...isi, corat: { ...corat, [id]: { ...corat[id], ke } } } : isi;
}

// ---------- penggabungan ----------
/** Satu versi sebagai deret gelembung beserta tulisannya. Baris kosong di antaranya ikut gelembung di atasnya. */
function uraikan(isi, dasar) {
  if (!isi) return { urut: [], blok: new Map() };
  const teks = isi.teks || '';
  const baris = teks.split('\n');
  // Yang ditulis di versi lama aplikasi belum tercatat di `corat`. Kenali dari versi dasarnya, supaya ID-nya tidak berganti.
  const corat = dasar
    ? {
        ...(isi.corat
          ? Object.fromEntries([...dasar.blok].filter(([k, b]) => b.liar && !isi.corat[k]).map(([k, b]) => [k, b.meta]))
          : Object.fromEntries([...dasar.blok].map(([k, b]) => [k, b.meta]))),
        ...isi.corat,
      }
    : isi.corat;
  const kenal = new Map(
    [...(dasar?.blok || [])].filter(([k, b]) => corat[k]?.s === b.meta.s).map(([k, b]) => [k, b.isi]),
  );
  const daftar = bagi(corat, teks, waktuIsi(isi), kenal);
  const meta = catat(daftar, baris);
  const milik = new Array(baris.length);
  for (const g of daftar) for (const j of g.baris) milik[j] = g.id;
  const blok = new Map(
    daftar.map(g => [g.id, { meta: meta[g.id], isi: g.baris.map(j => baris[j]), ekor: 0, liar: !isi.corat?.[g.id] }]),
  );
  let lalu;
  baris.forEach((_, j) => {
    if (milik[j]) lalu = milik[j];
    else if (lalu) blok.get(lalu).ekor++;
  });
  return { urut: daftar.map(g => g.id), blok };
}
/** Gabungkan dua corat-coret per gelembung, bukan per baris, supaya ide yang sama atau mirip dari dua perangkat tetap dua. */
export function gabungCorat(dasar, kita, sana) {
  const D = uraikan(dasar?.teks !== undefined && !dasar.kunci ? dasar : null);
  const K = uraikan(kita, D);
  const S = uraikan(sana, D);
  const jadi = new Map();
  const hidup = new Set();
  const teksB = b => (b ? b.isi.join('\n') : '');
  for (const id of new Set([...S.urut, ...K.urut])) {
    const d = D.blok.get(id);
    const k = K.blok.get(id);
    const s = S.blok.get(id);
    if (!(k && s) && d) {
      // dihapus di satu sisi: tetap hidup hanya kalau sisi lain menyuntingnya
      if (teksB(k || s) === teksB(d)) continue;
      hidup.add(id);
    }
    const teks = k && s ? gabungTeks(teksB(d), teksB(k), teksB(s)) : teksB(k || s);
    if (!teks.trim()) continue;
    const ekor = k && s ? (k.ekor === (d?.ekor || 0) ? s.ekor : k.ekor) : (k || s).ekor;
    jadi.set(id, { meta: k && s ? gabungIsi(d?.meta, k.meta, s.meta) : (k || s).meta, isi: teks.split('\n'), ekor });
  }
  // Urutannya digabung sebagai deret ID, jadi tidak ada baris yang tertukar karena tulisannya mirip.
  const deret = x => x.urut.map(id => (hidup.has(id) && x !== D ? '<+' : '<') + id + '>').join('\n');
  let urut = gabungTeks(deret(D), deret(K), deret(S))
    .split('\n')
    .map(t => t.slice(t[1] === '+' ? 2 : 1, -1))
    .filter(id => jadi.has(id));
  urut = [...new Set([...urut, ...jadi.keys()])];
  for (let i = 0; i < urut.length; i++) {
    // yang sama-sama baru diurutkan menurut waktunya
    let j = i;
    while (j < urut.length && !D.blok.has(urut[j])) j++;
    if (j > i + 1)
      urut.splice(
        i,
        j - i,
        ...urut.slice(i, j).sort((a, b) => urutWaktu({ id: a, ...jadi.get(a).meta }, { id: b, ...jadi.get(b).meta })),
      );
    i = j;
  }
  const baris = [];
  const corat = {};
  urut.forEach((id, i) => {
    const b = jadi.get(id);
    baris.push(...b.isi, ...new Array(i < urut.length - 1 ? b.ekor : 0).fill(''));
    corat[id] = { ...b.meta, s: b.isi.map(sidik).join('') };
  });
  return { teks: baris.join('\n'), corat };
}
/** Perlu digabung per gelembung? Hanya kalau dua-duanya berubah dan tidak ada yang terkunci. */
export function perluCorat(d, kita, sana) {
  const s = x => kanon([x?.teks || '', x?.corat]);
  return (kita.corat || sana.corat) && s(kita) !== s(d) && s(sana) !== s(d) && s(kita) !== s(sana);
}

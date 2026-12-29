import test from 'node:test';
import assert from 'node:assert/strict';
import { gabungIsi, kanon } from '../public/js/gabung.js';
import {
  gelembung,
  sisip,
  cabut,
  ganti,
  tandai,
  selaras,
  iniCorat,
  iniKolam,
  kolamKini,
} from '../public/js/gelembung.js';

const buat = (...g) =>
  g.reduce((isi, [w, teks, id = 'k' + w]) => sisip(isi, { id, w, teks }), { dibuat: 1, diubah: 1 });
const lihat = isi => gelembung(isi).map(g => [g.w, g.teks]);
const tambah = (isi, w, teks, id = 'k' + w) => ({ ...sisip(isi, { id, w, teks }), diubah: w });
/** Dua arah penggabungan harus sama hasilnya bagi yang membaca gelembungnya. */
function gabung(d, a, b) {
  const x = gabungIsi(d, a, b);
  const y = gabungIsi(d, b, a);
  assert.deepEqual(lihat(x), lihat(y));
  return x;
}

test('teks tetap catatan biasa, waktunya di corat', () => {
  const i = buat([10, 'beli susu'], [20, 'telepon ibu\nsoal lebaran']);
  assert.equal(i.teks, 'beli susu\ntelepon ibu\nsoal lebaran');
  assert.deepEqual(lihat(i), [
    [10, 'beli susu'],
    [20, 'telepon ibu\nsoal lebaran'],
  ]);
  assert.ok(!JSON.stringify(i.corat).includes('susu'));
});
test('dua kiriman di milidetik yang sama tetap berurutan', () =>
  assert.deepEqual(
    lihat(buat([10, 'z', 'b'], [10, 'a', 'a'])).map(x => x[1]),
    ['z', 'a'],
  ));
test('offline bersamaan: ide yang sama atau awalannya sama tidak hilang', () => {
  const d = buat([10, 'awal']);
  const x = gabung(d, tambah(tambah(d, 20, 'beli'), 40, 'oke'), tambah(tambah(d, 30, 'beli susu'), 50, 'oke'));
  assert.deepEqual(lihat(x), [
    [10, 'awal'],
    [20, 'beli'],
    [30, 'beli susu'],
    [40, 'oke'],
    [50, 'oke'],
  ]);
  assert.equal(x.teks, 'awal\nbeli\nbeli susu\noke\noke');
});
test('editor: sunting, tambah, pindah, hapus', () => {
  const d = buat([10, 'beli susu'], [20, 'ide dua\nbaris kedua'], [30, 'tiga'], [40, 'tiga']);
  const s = teks => lihat({ ...d, ...selaras(d, teks, 99), diubah: 99 });
  assert.deepEqual(s('beli susu dua liter\nide dua\nbaris kedua\ntiga\ntiga'), [
    [10, 'beli susu dua liter'],
    [20, 'ide dua\nbaris kedua'],
    [30, 'tiga'],
    [40, 'tiga'],
  ]);
  assert.deepEqual(s('beli susu\nbaru\nide dua\nbaris kedua\ntiga\ntiga'), [
    [10, 'beli susu'],
    [20, 'ide dua\nbaris kedua'],
    [30, 'tiga'],
    [40, 'tiga'],
    [99, 'baru'],
  ]);
  assert.deepEqual(s('tiga\ntiga\nide dua\nbaris kedua\n\nbeli susu'), [
    [10, 'beli susu'],
    [20, 'ide dua\nbaris kedua'],
    [30, 'tiga'],
    [40, 'tiga'],
  ]);
  assert.deepEqual(s('ide dua\nbaris 2\ntiga\ntiga'), [
    [20, 'ide dua\nbaris 2'],
    [30, 'tiga'],
    [40, 'tiga'],
  ]);
  assert.deepEqual(s('beli\nsusu\nide dua\nbaris kedua\ntiga\ntiga').slice(0, 1), [[10, 'beli']]);
});
test('versi lama aplikasi hanya mengubah teks', () => {
  const d = buat([10, 'satu'], [20, 'dua dua'], [30, 'tiga']);
  const lama = { ...d, teks: 'satu\ndua dua ya\ntiga\ndari lama', diubah: 70 };
  assert.deepEqual(lihat(lama), [
    [10, 'satu'],
    [20, 'dua dua ya'],
    [30, 'tiga'],
    [70, 'dari lama'],
  ]);
  assert.deepEqual(gelembung(lama), gelembung(JSON.parse(JSON.stringify(lama)))); // semua perangkat memberi ID yang sama
  assert.deepEqual(lihat(gabung(d, tambah(d, 60, 'dari baru'), lama)), [
    [10, 'satu'],
    [20, 'dua dua ya'],
    [30, 'tiga'],
    [60, 'dari baru'],
    [70, 'dari lama'],
  ]);
  // Baris dari versi lama sudah dicatat di sini, lalu versi lama menyunting lagi: tidak jadi dobel.
  const kini = tambah(lama, 80, 'baru');
  const lagi = { ...lama, teks: lama.teks + '\nlagi', diubah: 90 };
  assert.deepEqual(
    lihat(gabung(lama, kini, lagi)).map(x => x[1]),
    ['satu', 'dua dua ya', 'tiga', 'dari lama', 'baru', 'lagi'],
  );
});
test('hapus lawan tambah, hapus lawan sunting, tanda catatan', () => {
  const d = buat([10, 'satu'], [20, 'dua']);
  assert.deepEqual(lihat(gabung(d, cabut(d, 'k10'), tambah(d, 30, 'tiga'))), [
    [20, 'dua'],
    [30, 'tiga'],
  ]);
  assert.deepEqual(lihat(gabung(d, cabut(d, 'k20'), { ...d, ...selaras(d, 'satu\ndua lagi', 50) })), [
    [10, 'satu'],
    [20, 'dua lagi'],
  ]);
  const x = gabung(d, tandai(d, 'k10', 'c1'), { ...d, ...selaras(d, 'satu jadi\ndua', 50) });
  assert.deepEqual(
    gelembung(x).map(g => [g.teks, g.ke]),
    [
      ['satu jadi', 'c1'],
      ['dua', undefined],
    ],
  );
});
test('dikunci: jejaknya dibuang, tulisan dari perangkat lain tetap dibawa', () => {
  const d = buat([10, 'pin 1234']);
  const { corat: _, ...polos } = d;
  const k = { ...polos, teks: 'Rahasia', kunci: { g: 'g', p: 1, v: 'v', d: 'd' } };
  for (const x of [gabungIsi(d, tambah(d, 20, 'baru'), k), gabungIsi(d, k, tambah(d, 20, 'baru'))]) {
    assert.equal(x.corat, undefined);
    assert.equal(x.kunciLain[0].polos, 'pin 1234\nbaru');
    assert.ok(!iniCorat(x));
  }
  const t = gabungIsi(d, { ...d, ...selaras(d, 'pin 12345', 5) }, { ...d, teks: 'Rahasia', kunci: k.kunci });
  assert.equal(t.corat, undefined);
});
test('acak: tidak ada yang hilang, dobel, atau tertukar waktunya', () => {
  let s = 11;
  const r = n => (s = (s * 48271) % 2147483647) % n;
  const KATA = [
    'beli',
    'beli susu',
    'oke',
    'beli susu dan roti',
    'telepon ibu',
    'a',
    'a\n\nb',
    '![](foto:g1)\nfoto kucing',
  ];
  for (let i = 0; i < 3000; i++) {
    let w = 100;
    const pakai = new Map();
    const kirim = isi => {
      const id = 'k' + ++w;
      const teks = KATA[r(KATA.length)];
      pakai.set(id, [w, teks]);
      return { ...sisip(isi, { id, w, teks }), diubah: w };
    };
    let d = { dibuat: 1 };
    for (let n = r(6); n--;) d = kirim(d);
    const hapus = new Set();
    const sisi = () => {
      let x = d;
      for (let n = r(5); n--;) {
        if (r(4) || !gelembung(x).length) x = kirim(x);
        else {
          const g = gelembung(x)[r(gelembung(x).length)];
          hapus.add(g.id);
          x = cabut(x, g.id);
        }
      }
      return x;
    };
    const a = sisi();
    const b = sisi();
    const x = gabung(d, a, b);
    const harap = [...pakai]
      .filter(([id]) => !hapus.has(id))
      .map(([id, [w, t]]) => [id, w, t])
      .sort((p, q) => p[1] - q[1]);
    assert.deepEqual(
      gelembung(x).map(g => [g.id, g.w, g.teks]),
      harap,
    );
    // Perangkat ketiga yang menggabung belakangan, dan penggabungan ulang, tidak mengubah apa-apa lagi.
    assert.equal(kanon(gabungIsi(d, x, a).corat), kanon(gabungIsi(a, x, a).corat));
    assert.deepEqual(gelembung(gabungIsi(b, x, b)).length, harap.length);
    const c = sisi();
    const y = gabung(d, c, x);
    assert.deepEqual(
      gelembung(y).map(g => [g.id, g.w, g.teks]),
      [...pakai]
        .filter(([id]) => !hapus.has(id))
        .map(([id, [w, t]]) => [id, w, t])
        .sort((p, q) => p[1] - q[1]),
    );
  }
});
test('membetulkan satu gelembung: tempat, waktu, dan yang lain tetap', () => {
  const d = buat([10, 'satu'], [20, 'dua\nbaris'], [30, 'tiga']);
  const a = ganti(d, 'k20', 'dua betul');
  assert.equal(a.teks, 'satu\ndua betul\ntiga');
  assert.deepEqual(lihat(a), [
    [10, 'satu'],
    [20, 'dua betul'],
    [30, 'tiga'],
  ]);
  assert.deepEqual(lihat(gabung(d, a, tambah(ganti(d, 'k30', 'tiga juga'), 40, 'empat'))), [
    [10, 'satu'],
    [20, 'dua betul'],
    [30, 'tiga juga'],
    [40, 'empat'],
  ]);
});

test('kolam ide: ID tetap, yang dikunci, dibuang, atau penuh dilewati', () => {
  const isi = buat([1, 'a']);
  const peta = o => new Map(Object.entries(o).map(([id, isi]) => [id, { id, isi }]));
  assert.equal(kolamKini(peta({})), 'c-kolam');
  assert.equal(kolamKini(peta({ 'c-kolam': isi })), 'c-kolam');
  for (const x of [{ ...isi, buang: 1 }, { teks: 'Terkunci', kunci: {} }, buat([1, 'x'.repeat(300_000)])])
    assert.equal(kolamKini(peta({ 'c-kolam': x })), 'c-kolam-2');
  assert.equal(kolamKini(peta({ 'c-kolam': { ...isi, buang: 1 }, 'c-kolam-2': { ...isi, buang: 1 } })), 'c-kolam-3');
  assert.ok(iniKolam('c-kolam') && iniKolam('c-kolam-2') && !iniKolam('c-kolamku') && !iniKolam(undefined));
});

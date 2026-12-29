import test from 'node:test';
import assert from 'node:assert/strict';
import { gabungTeks as g, gabungIsi, kanon } from '../public/js/gabung.js';

test('baris berbeda digabung', () => {
  assert.equal(g('a\nb\nc', 'A\nb\nc', 'a\nb\nC'), 'A\nb\nC');
  assert.equal(g('a\nb', 'A\nb', 'a\nB'), 'A\nB');
});
test('kata berbeda di baris yang sama digabung', () => {
  assert.equal(
    g('beli susu dan roti', 'beli susu cokelat dan roti', 'beli susu dan roti tawar'),
    'beli susu cokelat dan roti tawar',
  );
});
test('kata yang sama diganti berbeda: dua-duanya disimpan', () => {
  assert.equal(g('rapat senin', 'rapat selasa', 'rapat rabu'), 'rapat selasa\nrapat rabu');
});
test('sama-sama menambah di akhir', () => {
  const r = g('daftar', 'daftar\nsatu', 'daftar\ndua');
  assert.ok(r.includes('satu') && r.includes('dua'));
});
test('hapus lawan sunting: suntingan menang', () => assert.equal(g('a\nb\nc', 'a\nc', 'a\nb!\nc'), 'a\nb!\nc'));
test('ketikan yang masih berlanjut tidak dobel', () => {
  assert.equal(g('halo dun', 'halo dunia baru', 'halo dunia'), 'halo dunia baru');
  assert.equal(g('', 'satu\ndua tiga', 'satu\ndua'), 'satu\ndua tiga');
});
test('acak: kata baru dari kedua sisi tidak pernah hilang', () => {
  let s = 7;
  const r = n => (s = (s * 48271) % 2147483647) % n;
  for (let i = 0; i < 4000; i++) {
    const d = Array.from({ length: r(7) }, () => Array.from({ length: 1 + r(4) }, () => 'k' + r(9)).join(' '));
    const ubah = tanda => {
      const x = [...d];
      const baru = [];
      for (let n = 0; n <= r(3); n++) {
        const w = tanda + i + '_' + n;
        baru.push(w);
        const p = r(x.length + 1);
        if (r(3) === 0 && x.length) x.splice(r(x.length), 1);
        if (r(2) && x[p] !== undefined) x[p] += ' ' + w;
        else x.splice(p, 0, w);
      }
      const t = x.join('\n');
      return [t, baru.filter(w => t.split(/\s/).includes(w))];
    };
    const [a, na] = ubah('a');
    const [b, nb] = ubah('b');
    const h = g(d.join('\n'), a, b).split(/\s/);
    for (const w of [...na, ...nb]) assert.ok(h.includes(w), JSON.stringify({ d, a, b, h, w }));
  }
});
test('menyunting baris di sebelah baris baru tidak menggandakan', () => {
  assert.equal(
    g('- [ ] susu\n- [ ] telur', '- [ ] susu 2 liter\n- [ ] roti\n- [ ] telur', '- [ ] susu cokelat\n- [ ] telur ayam'),
    '- [ ] susu 2 liter cokelat\n- [ ] roti\n- [ ] telur ayam',
  );
  assert.equal(
    g('- [ ] susu\n- [ ] telur', '- [ ] telur', '- [x] susu\n- [ ] telur\n- [ ] gula'),
    '- [x] susu\n- [ ] telur\n- [ ] gula',
  );
});
test('acak: tiga perangkat menambah kata dan baris, tidak ada yang hilang atau dobel', () => {
  let s = 11;
  const r = n => (s = (s * 48271) % 2147483647) % n;
  for (let i = 0; i < 1500; i++) {
    let server = Array.from({ length: 1 + r(6) }, (_, n) => `awal${n} isi${n}`).join('\n');
    let no = 0;
    const alat = [0, 1, 2].map(() => ({ dasar: server, isi: server }));
    for (let n = 0; n < 25; n++) {
      const p = alat[r(3)];
      const x = p.isi.split('\n');
      const w = `T${no++}x`;
      if (r(2)) x[r(x.length)] += ' ' + w;
      else x.splice(r(x.length + 1), 0, w);
      p.isi = x.join('\n');
      if (r(3) === 0) {
        p.isi = g(p.dasar, p.isi, server);
        p.dasar = server = p.isi;
      }
    }
    for (const p of alat) {
      p.isi = g(p.dasar, p.isi, server);
      p.dasar = server = p.isi;
    }
    const kata = server.split(/\s+/);
    for (let n = 0; n < no; n++)
      assert.equal(kata.filter(k => k === `T${n}x`).length, 1, `putaran ${i} T${n}: ${server}`);
  }
});
test('isi digabung per bagian', () => {
  const d = { teks: 'x', folder: 'f1' };
  assert.deepEqual(gabungIsi(d, { teks: 'x y', folder: 'f1' }, { teks: 'x', folder: 'f2' }), {
    teks: 'x y',
    folder: 'f2',
  });
  assert.deepEqual(gabungIsi(null, { cek: { a: 1 } }, { cek: { b: 1 } }), { cek: { a: 1, b: 1 } });
});
test('centang yang dilepas tetap lepas', () => {
  assert.deepEqual(gabungIsi({ cek: { a: 1 } }, { cek: {} }, { cek: { a: 1, b: 1 } }).cek, { b: 1 });
});
test('dibuang di sini, ditulis di sana: tetap hidup', () => {
  assert.equal(gabungIsi({ teks: 'a' }, { teks: 'a', buang: 5 }, { teks: 'a b' }).buang, undefined);
  assert.equal(gabungIsi({ teks: 'a' }, { teks: 'a', buang: 5 }, { teks: 'a', sematkan: 1 }).buang, 5);
});
test('kanon tidak peduli urutan kunci', () =>
  assert.equal(kanon({ b: 1, a: { d: 1, c: 2 } }), kanon({ a: { c: 2, d: 1 }, b: 1 })));

test('catatan terkunci: dua sisi berubah, keduanya tetap dibawa', () => {
  const K = d => ({ g: 'g', p: 1, v: 'v' + d, d });
  const dasar = { teks: 'Rahasia', kunci: K('0'), diubah: 1 };
  const a = { ...dasar, kunci: K('a'), diubah: 2 };
  const b = { ...dasar, kunci: K('b'), diubah: 3 };
  assert.deepEqual(gabungIsi(dasar, a, dasar).kunci, K('a'));
  assert.deepEqual(gabungIsi(dasar, dasar, b).kunci, K('b'));
  const j = gabungIsi(dasar, a, b);
  assert.deepEqual(j.kunci, K('a'));
  assert.deepEqual(j.kunciLain, [{ kunci: K('b'), dasar: { kunci: K('0') } }]);
  // digabung dua kali tidak menggandakan
  assert.deepEqual(gabungIsi(dasar, j, b).kunciLain.length, 1);
});
test('dikunci di satu perangkat selagi ditulis di perangkat lain: tetap terkunci, tulisannya ikut', () => {
  const dasar = { teks: 'A\nb', diubah: 1 };
  const k = { g: 'g', p: 1, v: 'v', d: 'x' };
  const kunci = { teks: 'A', kunci: k, diubah: 2 };
  const tulis = { teks: 'A\nb\nc', diubah: 3 };
  for (const j of [gabungIsi(dasar, kunci, tulis), gabungIsi(dasar, tulis, kunci)]) {
    assert.deepEqual(j.kunci, k);
    assert.equal(j.teks, 'A');
    assert.deepEqual(j.kunciLain, [{ polos: 'A\nb\nc', dasar: { polos: 'A\nb' } }]);
  }
  const lepas = gabungIsi({ teks: 'A', kunci: k }, { teks: 'A\nb' }, { teks: 'A', kunci: k });
  assert.deepEqual(lepas, { teks: 'A\nb' });
});

test('baris dipindah di sini, disunting atau ditambah di sana: tidak dobel, tidak hilang', () => {
  assert.equal(
    g('J\na satu\nb dua\nc tiga', 'J\nc tiga\nb dua\na satu', 'J\na satu X\nb dua\nY\nc tiga'),
    'J\nc tiga\nb dua\nY\na satu X',
  );
  let s = 5;
  const r = n => (s = (s * 48271) % 2147483647) % n;
  for (let i = 0; i < 4000; i++) {
    let k = 0;
    const baru = () => 'k' + i + '_' + k++;
    const d = ['Judul', ...Array.from({ length: 2 + r(8) }, () => (r(9) ? baru() + ' ' + baru() : ''))];
    const sunting = x => {
      const y = [...x];
      for (let n = r(4); n--;)
        if (r(2)) y.splice(1 + r(y.length), 0, baru());
        else {
          const j = r(y.length);
          if (y[j]) y[j] += ' ' + baru();
        }
      return y;
    };
    let a = sunting(d);
    const b = sunting(d);
    const isi = a
      .slice(1)
      .filter(Boolean)
      .map(x => '- ' + x);
    for (let n = isi.length; n > 1;) {
      const j = r(n--);
      [isi[j], isi[n]] = [isi[n], isi[j]];
    }
    a = [a[0], ...isi];
    const [p, q] = r(2) ? [a, b] : [b, a];
    const h = g(d.join('\n'), p.join('\n'), q.join('\n'));
    const n = new Map();
    for (const w of h.match(/k\d+_\d+/g) || []) n.set(w, (n.get(w) || 0) + 1);
    for (let j = 0; j < k; j++)
      assert.equal(n.get(`k${i}_${j}`), 1, JSON.stringify({ kata: `k${i}_${j}`, d, p, q, h: h.split('\n') }));
  }
});

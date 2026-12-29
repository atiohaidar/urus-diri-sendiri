import test from 'node:test';
import assert from 'node:assert/strict';
import { gabungIsi } from '../public/js/gabung.js';
import { tata } from '../public/js/tata.js';

const isi = (...tag) => ({ teks: 'a', tag: Object.fromEntries(tag.map(t => ['#' + t, 1])) });
const tag = i => Object.keys(i.tag).sort();

test('tag dari dua perangkat digabung satu per satu', () => {
  assert.deepEqual(tag(gabungIsi({ teks: 'a' }, isi('kerja'), isi('resep'))), ['#kerja', '#resep']);
  assert.deepEqual(tag(gabungIsi(isi('kerja'), isi('kerja', 'resep'), isi())), ['#resep']);
  assert.deepEqual(tag(gabungIsi(isi('kerja'), isi(), isi('kerja', 'resep'))), ['#resep']);
});
test('nama tag yang mirip bawaan JavaScript tetap aman', () => {
  assert.deepEqual(tag(gabungIsi(isi(), isi('constructor', '__proto__'), isi('12'))), [
    '#12',
    '#__proto__',
    '#constructor',
  ]);
});
test('memasang tag tidak mengganggu tulisan yang sedang diubah di tempat lain', () => {
  const r = gabungIsi({ teks: 'a' }, isi('kerja'), { teks: 'a baru' });
  assert.equal(r.teks, 'a baru');
  assert.deepEqual(tag(r), ['#kerja']);
});

const buat = () => {
  const simpul = [];
  const garis = [];
  for (let t = 0; t < 8; t++) simpul.push({ id: '#' + t, w: 80, h: 34 });
  for (let c = 0; c < 220; c++) {
    simpul.push({ id: 'c' + c, w: 90 + (c % 90), h: 34 });
    if (c < 190) garis.push(['c' + c, '#' + (c % 8)]);
  }
  return [simpul, garis];
};
test('peta besar tertata tanpa bertumpuk, selalu sama, dan cukup cepat', () => {
  const [a, g] = buat();
  const [b] = buat();
  const mulai = performance.now();
  tata(a, g, 0.6);
  assert.ok(performance.now() - mulai < 3000);
  tata(b, g, 0.6);
  assert.deepEqual(a, b);
  assert.ok(a.every(s => Number.isFinite(s.x) && Number.isFinite(s.y)));
  let tumpuk = 0;
  for (let i = 0; i < a.length; i++)
    for (let j = i + 1; j < a.length; j++)
      if (Math.abs(a[i].x - a[j].x) < (a[i].w + a[j].w) / 2 - 1 && Math.abs(a[i].y - a[j].y) < 33) tumpuk++;
  assert.equal(tumpuk, 0);
});
test('peta kosong dan satu simpul tidak bermasalah', () => {
  tata([], []);
  const s = [{ id: 'a', w: 10, h: 10 }];
  tata(s, []);
  assert.ok(Number.isFinite(s[0].x));
});

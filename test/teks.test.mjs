import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaBaris, tulisBaris, bacaGaya, tulisGaya, dariPolos, keluarkan } from '../public/js/teks.js';

test('tulis lalu baca kembali sama persis', () => {
  const huruf = ['a', '*', '\\', ' ', '- ', '# ', '1. ', '[ ]', '![](foto:x)', '- [ ] ', 'é', '**'];
  let s = 3;
  const r = n => (s = (s * 48271) % 2147483647) % n;
  for (let i = 0; i < 20000; i++) {
    const g = Array.from({ length: r(4) }, () => ({
      s: Array.from({ length: 1 + r(4) }, () => huruf[r(huruf.length)]).join(''),
      b: !!r(2),
      i: !!r(2),
    }));
    const padat = g.reduce((h, x) => {
      const z = h.at(-1);
      if (z && z.b === x.b && z.i === x.i) z.s += x.s;
      else h.push({ ...x });
      return h;
    }, []);
    const t = 'pjcln'[r(5)];
    const b = { t, lv: 'cln'.includes(t) ? r(4) : 0, on: t === 'c' && !!r(2), isi: tulisGaya(padat) };
    const k = bacaBaris(tulisBaris(b));
    assert.deepEqual([k.t, k.lv, k.on, bacaGaya(k.isi)], [b.t, b.lv, b.on, padat], tulisBaris(b));
  }
});
test('teks luar dikenali', () => {
  assert.equal(
    dariPolos('• susu\n[x] roti\n☐ telur\n2) dua\n## Bab\n5 * 3\n**penting** ya\n[ ] beli **tiket**'),
    '- susu\n- [x] roti\n- [ ] telur\n1. dua\n# Bab\n5 \\* 3\n**penting** ya\n- [ ] beli **tiket**',
  );
});
test('disalin sebagai teks biasa', () => assert.equal(keluarkan('Judul\n- [x] a\n- **b**'), 'Judul\n[x] a\n• b'));

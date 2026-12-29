// Sinkron dari sisi server: penunjuk yang boleh langsung maju, dan kiriman yang dipadatkan.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPlatformProxy } from 'wrangler';
import server from '../src/index.js';

const ASAL = 'https://catatan.contoh.id';
const MIGRASI = new URL('../migrations/', import.meta.url);
let proksi;
let env;
let map;
let kepala;

before(async () => {
  map = mkdtempSync(join(tmpdir(), 'urus-diri-'));
  writeFileSync(
    join(map, 'wrangler.json'),
    JSON.stringify({
      name: 'uji',
      compatibility_date: '2026-12-01',
      d1_databases: [{ binding: 'DB', database_name: 'uji', database_id: 'uji' }],
    }),
  );
  proksi = await getPlatformProxy({ configPath: join(map, 'wrangler.json'), persist: false });
  env = { DB: proksi.env.DB, DAFTAR: 'buka' };
  for (const f of readdirSync(MIGRASI).sort())
    for (const s of readFileSync(new URL(f, MIGRASI), 'utf8')
      .replace(/--.*$/gm, '')
      .split(';')
      .map(x => x.trim())
      .filter(Boolean))
      await env.DB.prepare(s).run();
  const r = await minta('/api/daftar', JSON.stringify({ email: 'a@uji.test', sandi: 'sandi-uji-123' }));
  kepala = { cookie: r.headers.getSetCookie()[0].split(';')[0], 'x-akun': (await r.json()).akun.id };
});
after(async () => {
  await proksi?.dispose();
  rmSync(map, { recursive: true, force: true });
});

const minta = (jalur, body, headers = {}) =>
  server.fetch(new Request(ASAL + jalur, { method: body ? 'POST' : 'GET', body, headers }), env);
const butir = (id, teks, dasar = 0) => ({ id, jenis: 'catatan', isi: JSON.stringify({ teks }), dasar });
const kirim = async (data, sejak) => (await minta('/api/sinkron', JSON.stringify({ data, sejak }), kepala)).json();
const tarik = async sejak => (await minta('/api/sinkron?sejak=' + sejak, null, kepala)).json();

test('penunjuk maju hanya kalau tidak ada perubahan lain di antaranya', async () => {
  const awal = (await tarik(0)).sampai;
  const a = await kirim([butir('c1', 'satu'), butir('c2', 'dua')], awal);
  assert.equal(a.sampai, awal + 2);
  assert.deepEqual((await tarik(a.sampai)).data, []);

  const lain = await kirim([butir('c3', 'dari perangkat lain')]); // versi lama: tanpa `sejak`
  assert.equal(lain.sampai, undefined);
  const b = await kirim([butir('c1', 'satu lagi', 1)], a.sampai); // belum tahu c3
  assert.equal(b.terima.length, 1);
  assert.equal(b.sampai, undefined);
  assert.deepEqual((await tarik(a.sampai)).data.map(d => d.id).sort(), ['c1', 'c3']);

  const kini = (await tarik(0)).sampai;
  const c = await kirim([butir('c1', 'dasar salah', 1)], kini);
  assert.equal(c.bentrok.length, 1);
  assert.equal(c.sampai, undefined);
});

test('dua kiriman bersamaan: penunjuk tidak pernah melompati tulisan perangkat lain', async () => {
  const awal = (await tarik(0)).sampai;
  const jawab = await Promise.all([...'abcdefgh'].map(x => kirim([butir('b' + x, x)], awal)));
  assert.ok(jawab.filter(j => j.sampai !== undefined).length <= 1);
  for (const j of jawab) if (j.sampai !== undefined) assert.equal(j.sampai, awal + 1);
  assert.equal((await tarik(awal)).data.length, 8);
});

test('kiriman gzip dibaca sama persis; yang rusak atau mengembang ditolak', async () => {
  const gz = b => minta('/api/sinkron', gzipSync(b), { ...kepala, 'x-padat': 'gzip' });
  const teks = 'Catatan — “kutip” 😀\n'.repeat(500);
  assert.equal((await gz(JSON.stringify({ data: [butir('cgz', teks)] }))).status, 200);
  assert.equal(JSON.parse((await tarik(0)).data.find(d => d.id === 'cgz').isi).teks, teks);

  assert.equal((await gz(Buffer.alloc(50_000_000, 32))).status, 413);
  const rusak = gzipSync(JSON.stringify({ data: [butir('crusak', teks)] })).subarray(0, 60);
  assert.equal((await minta('/api/sinkron', rusak, { ...kepala, 'x-padat': 'gzip' })).status, 400);
  assert.equal((await minta('/api/sinkron', 'bukan gzip', { ...kepala, 'x-padat': 'gzip' })).status, 400);
  assert.ok(!(await tarik(0)).data.some(d => d.id === 'crusak'));
});

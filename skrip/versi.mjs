// Isi daftar berkas dan versi di public/sw.js dari isi folder public/. `--cek` hanya memeriksa.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const akar = new URL('../public/', import.meta.url);
const berkas = readdirSync(akar, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile())
  .map(f => (f.parentPath + '/' + f.name).replaceAll('\\', '/').split('/public/').at(-1).replace(/^\/+/, ''))
  .filter(f => !['sw.js', '_headers'].includes(f))
  .sort();
const sidik = createHash('sha256');
for (const f of berkas) sidik.update(f).update(readFileSync(new URL(f, akar), 'latin1').replace(/\r\n/g, '\n'));
const tujuan = new URL('sw.js', akar);
const lama = readFileSync(tujuan, 'utf8');
const baru = lama
  .replace(/const VERSI = .*;/, `const VERSI = '${sidik.digest('hex').slice(0, 10)}';`)
  .replace(
    /const BERKAS = .*;/,
    `const BERKAS = ${JSON.stringify(berkas.map(f => (f === 'index.html' ? '/' : '/' + f)))};`,
  );
if (process.argv.includes('--cek')) {
  if (baru !== lama) {
    console.error('sw.js belum diperbarui: jalankan npm run versi');
    process.exit(1);
  }
} else {
  writeFileSync(tujuan, baru);
  console.log(baru.match(/VERSI = '(.*)'/)[1], berkas.length, 'berkas');
}

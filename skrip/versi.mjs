// Isi daftar berkas dan versi di public/sw.js dari isi folder public/. `--cek` hanya memeriksa.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const akar = new URL('../public/', import.meta.url);
const berkas = readdirSync(akar, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile())
  .map(f => (f.parentPath + '/' + f.name).replaceAll('\\', '/').split('/public/').at(-1).replace(/^\/+/, ''))
  .filter(f => !['sw.js', '_headers', 'robots.txt', 'sitemap.xml', 'llms.txt'].includes(f))
  .sort();
// Sidik tiap berkas, supaya versi baru hanya mengunduh yang isinya berubah. Akhir baris Windows disamakan dulu.
const isi = f => {
  const b = readFileSync(new URL(f, akar));
  return /\.(png|webp|ico)$/.test(f) ? b : Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
};
const daftar = Object.fromEntries(
  berkas.map(f => [f === 'index.html' ? '/' : '/' + f, createHash('sha256').update(isi(f)).digest('hex').slice(0, 16)]),
);
const versi = createHash('sha256').update(JSON.stringify(daftar)).digest('hex').slice(0, 10);
const tujuan = new URL('sw.js', akar);
const lama = readFileSync(tujuan, 'utf8');
const baru = lama
  .replace(/const VERSI = .*;/, `const VERSI = '${versi}';`)
  .replace(/const BERKAS = .*;/, `const BERKAS = ${JSON.stringify(daftar)};`);
if (process.argv.includes('--cek')) {
  if (baru !== lama) {
    console.error('sw.js belum diperbarui: jalankan npm run versi');
    process.exit(1);
  }
} else {
  writeFileSync(tujuan, baru);
  console.log(baru.match(/VERSI = '(.*)'/)[1], berkas.length, 'berkas');
}

// Susun dist: berkas public/ ditambah server sebagai folder _worker.js, yang hanya dipanggil untuk /api/* dan /.well-known/*.
// Server memakai beberapa berkas public/js yang tanpa DOM, jadi keduanya disalin dengan susunan folder yang sama.
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { transformSync } from 'esbuild';
const akar = new URL('../', import.meta.url);
const isi = new URL('dist/', akar);
rmSync(isi, { recursive: true, force: true });
cpSync(new URL('public/', akar), isi, { recursive: true });

// Turunkan sintaks baru supaya Safari 14 (iPad lama) bisa membacanya, lalu samakan sidiknya di sw.js.
const sw = new URL('sw.js', isi);
let isiSw = readFileSync(sw, 'utf8');
const daftar = JSON.parse(isiSw.match(/const BERKAS = (.*);/)[1]);
for (const b of ['gaya.css', ...readdirSync(new URL('js/', isi)).map(f => 'js/' + f)]) {
  const u = new URL(b, isi);
  const css = b.endsWith('.css');
  let { code } = transformSync(readFileSync(u, 'utf8'), {
    loader: css ? 'css' : 'js',
    target: 'safari14',
    supported: { destructuring: true }, // sudah jalan di Safari 14; esbuild menolaknya karena kasus tepi
    charset: 'utf8',
  });
  if (css) code = code.replace(/^(\s*[\w-]+: )(\d+)dvh;/gm, '$1$2vh;\n$&');
  writeFileSync(u, code);
  daftar['/' + b] = createHash('sha256').update(code).digest('hex').slice(0, 16);
}
const versi = createHash('sha256').update(JSON.stringify(daftar)).digest('hex').slice(0, 10);
isiSw = isiSw
  .replace(/const VERSI = .*;/, `const VERSI = '${versi}';`)
  .replace(/const BERKAS = .*;/, `const BERKAS = ${JSON.stringify(daftar)};`);
writeFileSync(sw, isiSw);

cpSync(new URL('src/', akar), new URL('_worker.js/src/', isi), { recursive: true });
for (const b of ['ai-data', 'gabung', 'gelembung', 'tanggal', 'teks'])
  cpSync(new URL(`public/js/${b}.js`, akar), new URL(`_worker.js/public/js/${b}.js`, isi));
writeFileSync(new URL('_worker.js/index.js', isi), "export { default } from './src/index.js';\n");
writeFileSync(
  new URL('_routes.json', isi),
  JSON.stringify({ version: 1, include: ['/api/*', '/.well-known/*'], exclude: [] }),
);
console.log('dist siap');

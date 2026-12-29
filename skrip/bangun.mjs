// Susun dist: berkas public/ ditambah server sebagai folder _worker.js, yang hanya dipanggil untuk /api/* dan /.well-known/*.
// Server memakai beberapa berkas public/js yang tanpa DOM, jadi keduanya disalin dengan susunan folder yang sama.
import { cpSync, rmSync, writeFileSync } from 'node:fs';
const akar = new URL('../', import.meta.url);
const isi = new URL('dist/', akar);
rmSync(isi, { recursive: true, force: true });
cpSync(new URL('public/', akar), isi, { recursive: true });
cpSync(new URL('src/', akar), new URL('_worker.js/src/', isi), { recursive: true });
for (const b of ['ai-data', 'gabung', 'gelembung', 'tanggal', 'teks'])
  cpSync(new URL(`public/js/${b}.js`, akar), new URL(`_worker.js/public/js/${b}.js`, isi));
writeFileSync(new URL('_worker.js/index.js', isi), "export { default } from './src/index.js';\n");
writeFileSync(
  new URL('_routes.json', isi),
  JSON.stringify({ version: 1, include: ['/api/*', '/.well-known/*'], exclude: [] }),
);
console.log('dist siap');

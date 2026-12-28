// Susun dist: berkas public/ ditambah server sebagai _worker.js, yang hanya dipanggil untuk /api/*.
import { cpSync, rmSync, writeFileSync } from 'node:fs';
const akar = new URL('../', import.meta.url), isi = new URL('dist/', akar);
rmSync(isi, { recursive: true, force: true });
cpSync(new URL('public/', akar), isi, { recursive: true });
cpSync(new URL('src/index.js', akar), new URL('_worker.js', isi));
writeFileSync(new URL('_routes.json', isi), JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }));
console.log('dist siap');

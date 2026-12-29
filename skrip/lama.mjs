// Ubah salinan database lama (cadangan-lama/mentah/*.json) menjadi berkas cadangan yang bisa diimpor dari Pengaturan.
import { readFileSync, writeFileSync } from 'node:fs';
const akar = new URL('../../cadangan-lama/', import.meta.url);
const camel = k => k.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const LARIK = new Set(['priorities', 'todayRoutines', 'todayPriorities', 'images', 'specificDays']);
const PENANDA = new Set(['isEncrypted', 'completed', 'isArchived']);
// Sebagian isinya di-JSON-kan dua kali oleh aplikasi lama.
const urai = v => {
  try {
    for (let i = 0; i < 3 && typeof v === 'string'; i++) v = JSON.parse(v);
  } catch {
    return [];
  }
  return Array.isArray(v) ? v : [];
};
const baca = t =>
  JSON.parse(readFileSync(new URL(`mentah/${t}.json`, akar), 'utf8'))[0].results.map(r =>
    Object.fromEntries(
      Object.entries(r)
        .filter(([k]) => !['user_id', 'password_hash'].includes(k))
        .map(([k, v]) => {
          k = camel(k);
          return [k, LARIK.has(k) ? (typeof v === 'string' ? urai(v) : []) : PENANDA.has(k) ? !!v : v];
        }),
    ),
  );
const hasil = {
  notes: baca('notes'),
  priorities: baca('priorities'),
  routines: baca('routines'),
  reflections: baca('reflections'),
  logs: baca('logs'),
  habits: baca('habits'),
  habitLogs: baca('habit_logs'),
};
writeFileSync(new URL('urus-diri-lama.json', akar), JSON.stringify(hasil));
console.log(
  Object.entries(hasil)
    .map(([k, v]) => `${k} ${v.length}`)
    .join(', '),
);

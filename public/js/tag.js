// Tag catatan. Disimpan di catatannya sendiri sebagai { '#kerja': 1 }, bukan daftar berurutan, jadi tag yang ditambah
// di dua perangkat sekaligus digabung satu per satu oleh gabungIsi. Tag tanpa catatan tidak disimpan di mana pun.
import { semua, tulis } from './simpan.js';
import { el, dialog } from './ui.js';

const MAKS_TAG = 40;

/** 'Resep  Ibu' dan '#resep ibu' adalah tag yang sama. Mengembalikan '' kalau tidak ada isinya. */
export const rapikanTag = s =>
  s
    .replace(/[\p{C}\s]+/gu, ' ')
    .replace(/^[#\s]+/, '')
    .toLowerCase()
    .slice(0, MAKS_TAG)
    .trim();
export const tagDari = isi =>
  Object.keys(isi?.tag || {})
    .map(k => k.slice(1))
    .sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
export const punyaTag = (isi, tag) => !!isi?.tag?.['#' + tag];

/** Semua tag yang dipakai, di luar Sampah: nama -> ID catatannya. */
export function semuaTag() {
  const hasil = new Map();
  for (const r of semua.values()) {
    if (r.jenis !== 'catatan' || r.isi.buang) continue;
    for (const t of tagDari(r.isi)) hasil.set(t, [...(hasil.get(t) || []), r.id]);
  }
  return new Map([...hasil].sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true })));
}

/** Pasang atau lepas satu tag. Peta yang kosong tetap ditulis, supaya tag dari perangkat lain tidak ikut hilang saat digabung. */
export async function pasangTag(id, tag, pasang = true) {
  const isi = semua.get(id)?.isi;
  if (!isi || punyaTag(isi, tag) === pasang) return;
  const peta = { ...isi.tag };
  if (pasang) peta['#' + tag] = 1;
  else delete peta['#' + tag];
  await tulis(id, 'catatan', { ...isi, tag: peta });
}

/** Ganti nama tag di semua catatan, juga yang di Sampah. Tanpa `baru`, tagnya dilepas. Mengembalikan ID yang berubah. */
export async function gantiTag(lama, baru) {
  const kena = [...semua.values()].filter(r => r.jenis === 'catatan' && punyaTag(r.isi, lama)).map(r => r.id);
  for (const id of kena) {
    const { ['#' + lama]: _, ...sisa } = semua.get(id).isi.tag;
    await tulis(id, 'catatan', { ...semua.get(id).isi, tag: baru ? { ...sisa, ['#' + baru]: 1 } : sisa });
  }
  return kena;
}

/** Lembar kecil untuk memasang tag di satu catatan. `lain` adalah tag yang belum dipakai catatan mana pun. */
export function pilihTag(id, judul, lain = []) {
  const wadah = el('div', { class: 'tag-pilihan' });
  const isianTag = el('input', {
    type: 'text',
    maxlength: String(MAKS_TAG),
    autocomplete: 'off',
    autocapitalize: 'none',
    placeholder: 'Tag baru',
    'aria-label': 'Tag baru',
  });
  const gambar = () => {
    const isi = semua.get(id)?.isi;
    const nama = [...new Set([...semuaTag().keys(), ...lain, ...tagDari(isi)])];
    wadah.replaceChildren(
      ...nama.map(t =>
        el(
          'button',
          {
            type: 'button',
            class: 'tag-chip',
            'aria-pressed': String(punyaTag(isi, t)),
            onclick: async () => {
              await pasangTag(id, t, !punyaTag(semua.get(id)?.isi, t));
              gambar();
            },
          },
          '#' + t,
        ),
      ),
    );
  };
  const kirim = async e => {
    e.preventDefault();
    const t = rapikanTag(isianTag.value);
    if (!t) return;
    isianTag.value = '';
    await pasangTag(id, t);
    gambar();
  };
  const d = dialog(
    'lembaran',
    el(
      'div',
      { class: 'aturan' },
      el(
        'header',
        {},
        el('h1', {}, 'Tag'),
        el('button', { type: 'button', class: 'polos', onclick: () => d.close() }, 'Selesai'),
      ),
      el('p', {}, `Untuk “${judul}”. Satu catatan boleh punya banyak tag.`),
      wadah,
      el('form', { class: 'tag-baru', onsubmit: kirim }, isianTag, el('button', { class: 'garis' }, 'Tambah')),
    ),
  );
  gambar();
}

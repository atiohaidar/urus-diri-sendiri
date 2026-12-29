// Pengaturan AI. Kuncinya hanya ada di perangkat ini (toko `meta`), tidak ikut sinkron, cadangan, atau catatan.
import { bacaMeta, tulisMeta, semua, tulis } from './simpan.js';
import { lihat } from './ai-data.js';
import { PENYEDIA, cekKunci, kunciWajar, saranModel } from './ai.js';
import { bidangSandi } from './atur.js';
import { el, dialog, tanya, kabar } from './ui.js';

/** { aktif: id penyedia, per: { id: { kunci, model, daftar } }, hari: boleh baca check-in, tugas, rutin } */
let isi = { aktif: null, per: {}, hari: true };
export const aiNyala = () => !!isi.per[isi.aktif]?.kunci;
export const bacaHari = () => isi.hari;
export const namaAi = () => (aiNyala() ? PENYEDIA[isi.aktif].nama : '');
export const olehAi = (id = isi.aktif) =>
  PENYEDIA[id] && (id === 'openrouter' ? 'OpenRouter' : PENYEDIA[id].oleh || PENYEDIA[id].nama);
/** { id, kunci, model, hari }, atau null kalau AI mati. Selalu dibaca ulang, karena tab lain bisa saja sudah mematikannya. */
export async function pakaiAi() {
  await muatAi();
  return aiNyala()
    ? { id: isi.aktif, kunci: isi.per[isi.aktif].kunci, model: isi.per[isi.aktif].model, hari: isi.hari }
    : null;
}
export async function muatAi() {
  const x = await bacaMeta('ai');
  isi = { aktif: null, per: {}, hari: true, ...x };
  if (!PENYEDIA[isi.aktif]) isi.aktif = null;
  tampilkan();
}
async function simpan() {
  await tulisMeta('ai', isi);
  tampilkan();
  dispatchEvent(new Event('ubah-ai'));
}
/** Menu "Tanya" hanya ada kalau AI menyala. */
const tampilkan = () =>
  document.querySelectorAll('[data-ke=tanya]').forEach(a => {
    a.hidden = !aiNyala();
  });

const namaModel = (id, m) => PENYEDIA[id].saran.find(([x]) => x === m)?.[1] || m;
export const ringkasAi = () =>
  aiNyala() ? `${namaAi()}, model ${namaModel(isi.aktif, isi.per[isi.aktif].model).split(',')[0]}` : '';

/** Satu daftar untuk menandai banyak catatan sekaligus, tanpa membukanya satu-satu. */
export function pilihRahasia() {
  const daftar = el('div', { class: 'daftar-rahasia' });
  const kosong = el('p', { class: 'redup', hidden: true }, 'Tidak ada yang cocok.');
  const r = [...semua.values()];
  const folder = r.filter(x => x.jenis === 'folder').sort((a, b) => a.isi.nama.localeCompare(b.isi.nama));
  const catatan = r
    .filter(x => x.jenis === 'catatan' && !x.isi.buang && !x.isi.kunci)
    .sort((a, b) => b.isi.diubah - a.isi.diubah);
  const ikut = id => semua.get(semua.get(id)?.isi.folder)?.isi.tanpaAi;
  const baris = (id, jenis, nama) => {
    const kotak = el('input', {
      type: 'checkbox',
      onchange: async () => {
        const kini = semua.get(id);
        if (!kini) return;
        const { tanpaAi: _, ...isi } = kini.isi;
        await tulis(id, jenis, kotak.checked ? { ...isi, tanpaAi: 1 } : isi);
        segarkan();
      },
    });
    const ket = el('small', {}, '');
    const b = el('label', { class: 'pilih' }, kotak, el('span', {}, nama, ' ', ket));
    b.segar = () => {
      const f = jenis === 'catatan' && ikut(id);
      kotak.checked = !!(f || semua.get(id)?.isi.tanpaAi);
      kotak.disabled = !!f;
      ket.textContent = f ? 'ikut foldernya' : jenis === 'folder' ? 'folder, semua isinya' : '';
    };
    b.nama = nama.toLowerCase();
    return b;
  };
  const semuaBaris = [
    ...folder.map(x => baris(x.id, 'folder', x.isi.nama)),
    ...catatan.map(x => baris(x.id, 'catatan', lihat(x).judul)),
  ];
  const segarkan = () => semuaBaris.forEach(b => b.segar());
  segarkan();
  daftar.append(...semuaBaris);
  const cari = el('input', {
    type: 'search',
    placeholder: 'Cari judul',
    'aria-label': 'Cari judul catatan',
    oninput: () => {
      const k = cari.value.trim().toLowerCase();
      let n = 0;
      for (const b of semuaBaris) if (!(b.hidden = !b.nama.includes(k))) n++;
      kosong.hidden = !!n;
    },
  });
  const d = dialog(
    'lembaran',
    el(
      'div',
      { class: 'aturan' },
      el(
        'header',
        {},
        el('h1', {}, 'Catatan yang rahasia'),
        el('button', { type: 'button', class: 'polos', onclick: () => d.close() }, 'Selesai'),
      ),
      el(
        'section',
        { class: 'ai-isian' },
        el('p', {}, 'Centang yang tidak boleh dibaca AI. Catatan terkunci sudah otomatis tidak dibaca.'),
        semuaBaris.length > 8 && el('label', { class: 'isian' }, cari),
        semuaBaris.length ? daftar : el('p', { class: 'redup' }, 'Belum ada catatan.'),
        kosong,
      ),
    ),
  );
}

export async function bukaAturAi(saatTutup) {
  await muatAi();
  const wadah = el('div', { class: 'aturan' });
  let id = isi.aktif || 'anthropic';
  let ganti = false;
  gambar(); // sebelum dialognya dibuka, supaya fokusnya jatuh ke tombol
  const lembar = dialog('lembaran', wadah);
  if (saatTutup) lembar.addEventListener('close', saatTutup);

  async function gantiPenyedia(k) {
    id = k;
    ganti = false;
    if (aiNyala() && isi.per[id]?.kunci) {
      isi.aktif = id;
      await simpan();
      kabar(`Sekarang memakai ${PENYEDIA[id].nama}.`);
    }
    gambar();
  }
  function gambar() {
    const penyedia = PENYEDIA[id];
    const ini = isi.per[id];
    const ada = !!ini?.kunci;
    const dipakai = ada && isi.aktif === id;
    const pilihPenyedia = el(
      'select',
      { id: 'ai-penyedia', onchange: e => gantiPenyedia(e.target.value) },
      Object.entries(PENYEDIA).map(([k, x]) => el('option', { value: k }, x.oleh ? `${x.nama} (${x.oleh})` : x.nama)),
    );
    pilihPenyedia.value = id;

    const saran = saranModel(id, ini?.daftar);
    const lain = (ini?.daftar || []).filter(m => !saran.some(([x]) => x === m));
    const pilihModel = el(
      'select',
      {
        id: 'ai-model',
        onchange: async e => {
          if (isi.per[id]) {
            isi.per[id].model = e.target.value;
            await simpan();
          }
        },
      },
      saran.length > 0 &&
        el(
          'optgroup',
          { label: 'Disarankan' },
          saran.map(([m, n]) => el('option', { value: m }, n)),
        ),
      lain.length > 0 &&
        el(
          'optgroup',
          { label: 'Lainnya' },
          lain.map(m => el('option', { value: m }, m)),
        ),
    );
    if (ini?.model) {
      if (![...pilihModel.options].some(o => o.value === ini.model))
        pilihModel.append(el('option', { value: ini.model }, ini.model));
      pilihModel.value = ini.model;
    }

    const bidang = bidangSandi(penyedia.contoh || 'Tempel kuncinya di sini', 'off');
    const galat = el('p', { class: 'galat', role: 'alert', hidden: true });
    const kirim = el('button', { class: 'utama' }, 'Cek dan nyalakan');
    bidang.i.id = 'ai-kunci';
    bidang.i.setAttribute('aria-label', 'Kunci API ' + penyedia.nama);
    bidang.i.spellcheck = false;
    bidang.i.setAttribute('autocapitalize', 'off');
    const nyalakan = async e => {
      e.preventDefault();
      galat.hidden = true;
      const kunci = bidang.i.value.trim();
      const untuk = id;
      if (!kunciWajar(kunci)) {
        galat.textContent = 'Itu belum seperti kunci API. Salin lagi seluruhnya, tanpa spasi.';
        galat.hidden = false;
        return;
      }
      kirim.disabled = true;
      kirim.textContent = 'Mengecek…';
      try {
        const daftar = await cekKunci(untuk, kunci);
        if (!lembar.open) return;
        const mau = pilihModel.value;
        const model = !daftar.length || daftar.includes(mau) ? mau : saranModel(untuk, daftar)[0]?.[0] || daftar[0];
        isi.per[untuk] = { kunci, model, daftar };
        isi.aktif = untuk;
        ganti = false;
        await simpan();
        gambar();
        wadah.parentElement.scrollTop = 0;
      } catch (x) {
        galat.textContent = x.message;
        galat.hidden = false;
      } finally {
        kirim.disabled = false;
        kirim.textContent = 'Cek dan nyalakan';
      }
    };

    const situs = olehAi(id);
    const hargaKet = el('p', { class: 'kecil', id: 'ai-biaya' });
    const isiHarga = () => {
      const m = pilihModel.value;
      const b = penyedia.biaya?.[m];
      const murah = penyedia.saran.at(-1);
      hargaKet.textContent = b
        ? `Kira-kira ${b} sekali tanya.${m === murah[0] ? '' : ` Mau lebih hemat? Pilih model ${murah[1].split(',')[0]}, sekitar ${penyedia.biaya[murah[0]]}.`} Kalau tidak bertanya, tidak ada biaya.`
        : penyedia.harga || `Biayanya ditagih ${situs} sesuai pemakaian. Harganya ada di situs mereka.`;
    };
    isiHarga();
    pilihModel.addEventListener('change', isiHarga);
    const luar = (href, teks, kelas = 'garis') =>
      el('a', { class: kelas, href, target: '_blank', rel: 'noopener noreferrer' }, teks);
    const pilihan = [
      el('label', { class: 'isian' }, 'Penyedia AI', pilihPenyedia),
      el('label', { class: 'isian' }, 'Model', pilihModel),
    ];

    wadah.replaceChildren(
      ...[
        el(
          'header',
          {},
          el('h1', {}, dipakai ? 'AI menyala' : 'Siapkan AI'),
          el('button', { type: 'button', class: 'polos', onclick: () => lembar.close() }, 'Tutup'),
        ),
        dipakai && !ganti
          ? el(
              'section',
              {},
              el(
                'p',
                {},
                'Tanya apa saja tentang isi catatanmu. Untuk merapikan tulisan, buka catatannya lalu ketuk ⋯.',
              ),
              el(
                'a',
                {
                  class: 'utama',
                  id: 'tanya-mulai',
                  href: '#/tanya',
                  onclick: () => {
                    document.querySelectorAll('dialog[open]').forEach(x => x.close());
                  },
                },
                'Mulai bertanya',
              ),
            )
          : el(
              'section',
              {},
              el(
                'p',
                {},
                'Tanya apa saja tentang isi catatanmu, dan minta tulisanmu dirapikan. Disiapkan sekali saja, sekitar 5 menit.',
              ),
            ),
        (!ada || ganti) &&
          el(
            'section',
            {},
            el('h2', {}, 'Pilih AI-nya'),
            el(
              'div',
              { class: 'pilih-ai' },
              Object.entries(PENYEDIA)
                .filter(([, x]) => x.pilih)
                .map(([k, x]) =>
                  el(
                    'button',
                    {
                      type: 'button',
                      'aria-pressed': String(k === id),
                      'data-ai': k,
                      onclick: async () => {
                        await gantiPenyedia(k);
                        wadah.querySelector(`[data-ai=${k}]`)?.focus();
                      },
                    },
                    el('b', {}, `${x.nama} dari ${x.oleh}`, el('i', {}, x.pilih[0])),
                    el('span', {}, x.pilih[1]),
                  ),
                ),
            ),
            hargaKet,
            penyedia.ingat && el('p', { class: 'awas' }, penyedia.ingat),
            id === 'gemini' &&
              el('button', { type: 'button', class: 'garis', onclick: pilihRahasia }, 'Pilih catatan yang rahasia'),
            el(
              'details',
              { open: !penyedia.pilih || !!wadah.querySelector('details')?.open },
              el('summary', {}, 'AI lain dan pilihan model'),
              el('div', { class: 'ai-isian' }, ...pilihan),
            ),
          ),
        ada && !ganti
          ? el(
              'section',
              { class: 'ai-isian' },
              ...pilihan,
              hargaKet,
              penyedia.ingat && el('p', { class: 'awas' }, penyedia.ingat),
              el(
                'div',
                { class: 'tombol kiri' },
                !dipakai &&
                  el(
                    'button',
                    {
                      type: 'button',
                      class: 'utama',
                      onclick: async () => {
                        isi.aktif = id;
                        await simpan();
                        gambar();
                      },
                    },
                    'Nyalakan',
                  ),
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'garis',
                    onclick: () => {
                      ganti = true;
                      gambar();
                      wadah.querySelector('#ai-kunci').focus();
                    },
                  },
                  'Ganti kunci',
                ),
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'polos bahaya',
                    onclick: async () => {
                      if (
                        !(await tanya(
                          dipakai ? 'Matikan AI?' : 'Hapus kunci ini?',
                          `Kuncinya dihapus dari perangkat ini. Kalau tidak dipakai lagi, hapus juga di situs ${situs}.`,
                          dipakai ? 'Matikan' : 'Hapus',
                          true,
                        ))
                      )
                        return;
                      delete isi.per[id];
                      if (isi.aktif === id) isi.aktif = null;
                      await simpan();
                      gambar();
                      kabar(dipakai ? 'AI dimatikan.' : 'Kunci dihapus.');
                    },
                  },
                  dipakai ? 'Matikan AI' : 'Hapus kunci',
                ),
              ),
            )
          : el(
              'section',
              { class: 'ai-isian' },
              el(
                'form',
                { onsubmit: nyalakan },
                el(
                  'ol',
                  { class: 'langkah' },
                  el(
                    'li',
                    {},
                    el('b', {}, `Daftar di situs ${situs}`),
                    el('p', {}, penyedia.siap || 'Daftar atau masuk dulu di sana.'),
                    el('div', { class: 'tombol kiri' }, luar(penyedia.saldo || penyedia.ambil, `Buka situs ${situs}`)),
                  ),
                  el(
                    'li',
                    {},
                    el('b', {}, 'Buat “kunci”, lalu salin'),
                    el(
                      'p',
                      {},
                      'Kunci adalah kode panjang yang menghubungkan aplikasi ini dengan akunmu di sana. ' +
                        (penyedia.tombol || 'Cari tombol untuk membuat kunci API baru, lalu salin kuncinya.'),
                    ),
                    penyedia.saldo && el('div', { class: 'tombol kiri' }, luar(penyedia.ambil, 'Buka halaman kunci')),
                  ),
                  el(
                    'li',
                    {},
                    el('b', {}, 'Tempel kuncinya di sini'),
                    bidang.wadah,
                    galat,
                    el(
                      'div',
                      { class: 'tombol kiri' },
                      kirim,
                      ada &&
                        el(
                          'button',
                          {
                            type: 'button',
                            class: 'garis',
                            onclick: () => {
                              ganti = false;
                              gambar();
                            },
                          },
                          'Batal',
                        ),
                    ),
                  ),
                ),
              ),
              el(
                'p',
                { class: 'kecil' },
                'Jangan bagikan kuncinya ke siapa pun. Disimpan hanya di perangkat ini, dan terhapus saat kamu keluar akun.',
              ),
            ),
        el(
          'section',
          {},
          el('h2', {}, 'Catatanmu'),
          el(
            'ul',
            { class: 'poin' },
            el(
              'li',
              {},
              'Saat kamu bertanya atau merapikan, bagian yang dibutuhkan ',
              el('b', {}, `dikirim ke ${situs}`),
              '. Menyalakan AI saja belum mengirim apa pun.',
            ),
            el(
              'li',
              {},
              el('b', {}, 'Tidak pernah dikirim:'),
              ' catatan terkunci, isi Sampah, foto, dan yang kamu tandai “Jangan dibaca AI”.',
            ),
            el('li', {}, 'Obrolan tidak disimpan, dan AI tidak bisa mengubah catatanmu sendiri.'),
          ),
          el(
            'button',
            { type: 'button', class: 'garis', id: 'ai-rahasia', onclick: pilihRahasia },
            'Pilih catatan yang rahasia',
          ),
          el(
            'label',
            { class: 'pilih' },
            el('input', {
              type: 'checkbox',
              id: 'ai-hari',
              checked: isi.hari,
              onchange: async e => {
                isi.hari = e.target.checked;
                await simpan();
              },
            }),
            'Check-in, tugas, dan rutin boleh dibaca AI',
          ),
        ),
      ].filter(Boolean),
    );
  }
}

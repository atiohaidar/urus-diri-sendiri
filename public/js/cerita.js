// Cerita harian: satu ketukan "Overall hari ini gimana?", lalu satu momen yang boleh dilewati.
// Tiap langkah langsung tersimpan, jadi boleh berhenti kapan saja.
import { semua, tulis } from './simpan.js';
import { simpanGambar } from './catatan.js';
import { bukaRiwayat, gambarFoto, idFoto, isianLama, adaLama } from './riwayat.js';
import { Naskah } from './naskah.js';
import { bisaSuara, dengarkan } from './suara.js';
import { $, el, ikon, tgl, geser, dialog, kabar } from './ui.js';

const AWAL = ['Berkesan', 'Produktif', 'Biasa', 'Capek'];
const MAKS_FOTO = 3;
const JAM_MALAM = 17;
const idHari = h => 'hari-' + h;
const isiHari = h => semua.get(idHari(h))?.isi || {};

// `buka`: langkah yang sengaja dibuka. Kosong berarti ikut isi yang sudah tersimpan.
let hari = tgl();
let penuh = false;
let buka = null;
let naskah = null;
let ucapan = 0;
let tahapLalu = null;
let kotak;
const unsur = {};

/** Cara munculnya di malam hari: 'atas' halaman Hari ini, 'penuh' satu layar, atau 'sembunyi'. */
export const caraCerita = () => localStorage.cerita || (localStorage.cekin === 'sembunyi' ? 'sembunyi' : 'atas');
const malam = h => h === tgl() && new Date().getHours() >= JAM_MALAM;
export const bermomen = isi => !!isi.momen?.trim() || idFoto(isi).length > 0;
export const terjawab = isi => !!isi.overall || bermomen(isi) || adaLama(isi);

/** Pilihan buatan sendiri dibaca dari hari-hari yang memakainya, jadi ikut tersinkron. Yang dibuang muncul lagi kalau dipakai lagi. */
function pilihanSendiri() {
  const pakai = new Map();
  const buang = new Map();
  const catat = (m, k, id) => {
    if (!(m.get(k) >= id)) m.set(k, id);
  };
  for (const { id, jenis, isi } of semua.values())
    if (jenis === 'hari') {
      if (isi.overall && !AWAL.includes(isi.overall)) catat(pakai, isi.overall, id);
      for (const k of Object.keys(isi.buangPilihan || {})) catat(buang, k, id);
    }
  return [...pakai]
    .filter(([k, id]) => !(buang.get(k) >= id))
    .sort((a, b) => (a[1] < b[1] ? 1 : -1))
    .map(x => x[0]);
}
export const semuaPilihan = () => [...AWAL, ...pilihanSendiri()];

function ubah(h, f) {
  const isi = { ...isiHari(h), diubah: Date.now() };
  f(isi);
  return tulis(idHari(h), 'hari', isi);
}
const ubahFoto = (h, f) =>
  ubah(h, isi => {
    isi.foto = { ...isi.foto };
    f(isi.foto);
  });

function pilihOverall(o) {
  const v = o.replace(/\s+/g, ' ').trim();
  if (!v) return;
  buka = null;
  ubah(hari, isi => pasangOverall(isi, v));
}
function pasangOverall(isi, v) {
  const nama = (isi.overall = semuaPilihan().find(x => x.toLowerCase() === v.toLowerCase()) || v);
  if (isi.buangPilihan?.[nama]) {
    isi.buangPilihan = { ...isi.buangPilihan };
    delete isi.buangPilihan[nama];
  }
}
/** Jawaban dari notifikasi Android. Boleh datang dua kali; tulisan yang sudah ada tidak pernah ditimpa. */
export async function jawabDariKabar({ tanggal, waktu, overall, momen }) {
  if (!/^\d{4}-\d\d-\d\d$/.test(tanggal)) return;
  await naskah?.simpan();
  const lama = isiHari(tanggal);
  const tulisan = (lama.momen || '').trimEnd();
  // Overall yang diisi sesudah notifikasinya dijawab lebih baru, jadi dibiarkan.
  if (overall && lama.overall !== overall && !(lama.overall && lama.diubah > waktu))
    await ubah(tanggal, isi => pasangOverall(isi, overall));
  if (momen && !`\n${tulisan}\n`.includes(`\n${momen}\n`))
    await ubah(tanggal, isi => {
      isi.momen = tulisan ? tulisan + '\n' + momen : momen;
    });
}
const buangPilihan = nama =>
  ubah(tgl(), isi => {
    isi.buangPilihan = { ...isi.buangPilihan, [nama]: 1 };
  });

function lihatFoto(id) {
  const h = hari;
  const d = dialog('lihat-foto', [
    gambarFoto(id),
    el(
      'div',
      { class: 'tombol' },
      el(
        'button',
        {
          type: 'button',
          class: 'polos bahaya',
          onclick: () => {
            d.close();
            ubahFoto(h, f => {
              delete f[id];
            });
            kabar('Foto dilepas.', 'Urungkan', () =>
              ubahFoto(h, f => {
                f[id] = 1;
              }),
            );
          },
        },
        'Buang',
      ),
      el('span', { class: 'sela' }),
      el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Tutup'),
    ),
  ]);
}
async function tambahFoto(files) {
  const h = hari;
  const sisa = MAKS_FOTO - idFoto(isiHari(h)).length;
  if (files.length > sisa) kabar(`Paling banyak ${MAKS_FOTO} foto per hari.`);
  const id = await simpanGambar(files.slice(0, sisa));
  if (id.length)
    await ubahFoto(h, f =>
      id.forEach(i => {
        f[i] = 1;
      }),
    );
}

const tinggi = () => {
  const t = unsur.momen;
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 2 + 'px';
};
const pindahTahap = t => {
  buka = t;
  gambarCerita();
};
function tulisMomen() {
  pindahTahap('tulis');
  tinggi();
  unsur.momen.focus();
  unsur.momen.setSelectionRange(unsur.momen.value.length, unsur.momen.value.length);
}
async function selesaiTulis() {
  await naskah.simpan();
  pindahTahap(null);
}

async function bicara() {
  const n = naskah;
  const u = ++ucapan;
  pindahTahap('dengar');
  let teks = '';
  try {
    teks = await dengarkan();
    if (!teks && u === ucapan) kabar('Belum kedengaran. Coba lagi, atau tulis saja.');
  } catch (e) {
    console.error(e);
    if (u === ucapan) kabar('Suara belum bisa dipakai. Tulis saja dulu, ya.');
  }
  if (u !== ucapan || n !== naskah) return; // dibatalkan, atau sudah pindah halaman
  if (teks) {
    unsur.momen.value = [unsur.momen.value.trimEnd(), teks].filter(Boolean).join('\n');
    n.kotor = true;
    await n.simpan();
  }
  pindahTahap(null);
}

function tahap(isi) {
  if (buka) return buka;
  if (!terjawab(isi)) return 'overall';
  return isi.overall && !bermomen(isi) && !isi.lewat && !adaLama(isi) ? 'momen' : 'selesai';
}
const sebut = () => (hari === tgl() ? 'hari ini' : hari === geser(tgl(), -1) ? 'kemarin' : 'hari itu');

export function gambarCerita() {
  if (!naskah) return;
  const isi = isiHari(hari);
  const tahapKini = tahap(isi);
  const foto = idFoto(isi);
  const ada = !!isi.momen?.trim();
  const pilih = tahapKini === 'overall' || tahapKini === 'lain';
  const sendiri = pilihanSendiri();
  const didalam = kotak.contains(document.activeElement);
  kotak.hidden = hari > tgl() || (caraCerita() === 'sembunyi' && !penuh && !buka && !terjawab(isi)); // yang sudah ditulis selalu bisa dilihat
  kotak.dataset.tahap = tahapKini;
  for (const [k, n] of Object.entries(unsur.layar)) n.hidden = k !== tahapKini;
  unsur.judul.textContent = pilih
    ? `Overall ${sebut()} gimana?`
    : tahapKini === 'selesai'
      ? 'Cerita ' + sebut()
      : tahapKini === 'dengar'
        ? 'Mendengarkan…'
        : 'Momen apa yang paling layak diingat?';
  unsur.cap.hidden = !isi.overall || pilih;
  unsur.cap.textContent = isi.overall || '';
  unsur.cap.setAttribute('aria-label', `Overall: ${isi.overall}. Ganti`);
  const tombol = [...AWAL, ...sendiri];
  if (isi.overall && !tombol.includes(isi.overall)) tombol.push(isi.overall);
  const kunci = JSON.stringify([tombol, isi.overall]);
  if (unsur.pilihan.dataset.isi !== kunci) {
    unsur.pilihan.dataset.isi = kunci;
    unsur.pilihan.replaceChildren(
      ...tombol.map(p =>
        el('button', { type: 'button', 'aria-pressed': String(p === isi.overall), onclick: () => pilihOverall(p) }, p),
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'lain',
          onclick: () => {
            unsur.lain.value = '';
            pindahTahap('lain');
            unsur.lain.focus();
          },
        },
        '+ Lainnya',
      ),
    );
    unsur.milik.replaceChildren(
      ...sendiri.map(p =>
        el(
          'li',
          {},
          el('span', {}, p),
          el(
            'button',
            {
              type: 'button',
              class: 'polos',
              'aria-label': 'Hapus pilihan ' + p,
              onclick: () => {
                buangPilihan(p);
                kabar(`Pilihan “${p}” dihapus. Cerita lama tetap ada.`);
              },
            },
            'Hapus',
          ),
        ),
      ),
    );
  }
  unsur.wadahMilik.hidden = !sendiri.length;
  unsur.bicara.hidden = !bisaSuara();
  unsur.tulis.className = bisaSuara() ? 'garis' : 'utama';
  unsur.isi.textContent = isi.momen?.trim() || '';
  unsur.isi.hidden = !ada || tahapKini !== 'selesai';
  unsur.tambah.textContent = ada ? 'Ubah tulisan' : 'Tambah momen';
  unsur.kurang.hidden = !!isi.overall;
  unsur.fotoLagi.hidden = foto.length >= MAKS_FOTO;
  unsur.foto.hidden = !foto.length || (tahapKini !== 'selesai' && tahapKini !== 'tulis');
  unsur.fotoTulis.hidden = foto.length >= MAKS_FOTO;
  if (unsur.foto.dataset.isi !== hari + foto) {
    unsur.foto.dataset.isi = hari + foto;
    unsur.foto.replaceChildren(
      ...foto.map(id =>
        el('button', { type: 'button', 'aria-label': 'Lihat foto', onclick: () => lihatFoto(id) }, gambarFoto(id)),
      ),
    );
  }
  const l = isianLama(isi);
  unsur.lama.replaceChildren(...l);
  unsur.lama.hidden = !l.length;
  unsur.tutup.hidden = !penuh || ['lain', 'tulis', 'dengar'].includes(tahapKini);
  unsur.tutup.className = tahapKini === 'selesai' ? 'utama' : 'polos';
  unsur.tutup.textContent = tahapKini === 'selesai' ? 'Selesai' : 'Nanti saja';
  // Malam hari pertanyaannya paling atas; siang hari di tempat biasa supaya tidak menagih.
  const rumah = $(penuh || malam(hari) ? '#h-cerita-atas' : '#h-cerita-bawah');
  if (kotak.parentNode !== rumah && !didalam) rumah.append(kotak);
  if (didalam && tahapLalu !== tahapKini && tahapKini !== 'tulis' && tahapKini !== 'lain')
    unsur.judul.focus({ preventScroll: true });
  tahapLalu = tahapKini;
}

const tombol = (teks, kelas, saat, i) =>
  el('button', { type: 'button', class: kelas, onclick: saat }, i && ikon(i), teks);
export function siapkanCerita() {
  const pilih = el('input', {
    type: 'file',
    id: 'h-foto-pilih',
    accept: 'image/*',
    multiple: true,
    hidden: true,
    onchange: e => {
      tambahFoto([...e.target.files]);
      e.target.value = '';
    },
  });
  const ambilFoto = () => pilih.click();
  Object.assign(unsur, {
    judul: el('h2', { tabindex: '-1' }),
    cap: tombol('', 'cap', () => pindahTahap('overall')),
    pilihan: el('div', { class: 'overall', role: 'group', 'aria-label': 'Overall' }),
    lain: el('input', {
      type: 'text',
      maxlength: '24',
      placeholder: 'Misalnya: Deg-degan',
      autocomplete: 'off',
      enterkeyhint: 'done',
      'aria-label': 'Pilihan sendiri',
    }),
    milik: el('ul'),
    momen: el('textarea', {
      id: 'h-momen',
      rows: '3',
      maxlength: '20000',
      placeholder: 'Satu kalimat juga cukup',
      'aria-label': 'Momen yang paling layak diingat',
    }),
    bicara: tombol('Cerita', 'utama', bicara, 'mik'),
    tulis: tombol('Tulis', 'garis', tulisMomen, 'tulis'),
    isi: el('p', { class: 'momen' }),
    foto: el('div', { class: 'foto-hari', id: 'h-foto' }),
    lama: el('dl'),
    tambah: tombol('Tambah momen', 'polos', tulisMomen),
    fotoLagi: tombol('Tambah foto', 'polos', ambilFoto),
    kurang: tombol('Isi overall', 'polos', () => pindahTahap('overall')),
    fotoTulis: tombol('Foto', 'garis', ambilFoto, 'foto'),
    tutup: tombol('', '', () => {
      naskah.simpan();
      location.replace('#/hari');
    }),
  });
  unsur.wadahMilik = el('div', { class: 'milik' }, el('p', { class: 'redup' }, 'Pilihan buatanmu'), unsur.milik);
  unsur.momen.addEventListener('input', () => {
    tinggi();
    naskah.ketik();
  });
  unsur.momen.addEventListener('compositionstart', () => {
    unsur.momen.susun = true;
  });
  unsur.momen.addEventListener('compositionend', () => {
    unsur.momen.susun = false;
    naskah.samakan();
  });
  unsur.layar = {
    overall: el('div', {}, unsur.pilihan),
    lain: el(
      'form',
      {
        onsubmit: e => {
          e.preventDefault();
          pilihOverall(unsur.lain.value);
        },
      },
      unsur.lain,
      el(
        'div',
        { class: 'tombol' },
        tombol('Kembali', 'polos', () => pindahTahap('overall')),
        el('button', { class: 'utama' }, 'Pakai'),
      ),
      unsur.wadahMilik,
    ),
    momen: el(
      'div',
      { class: 'cara' },
      unsur.bicara,
      unsur.tulis,
      tombol('Foto', 'garis', ambilFoto, 'foto'),
      tombol('Lewati', 'polos', () =>
        ubah(hari, isi => {
          isi.lewat = 1;
        }),
      ),
    ),
    tulis: el(
      'div',
      {},
      unsur.momen,
      el('div', { class: 'tombol' }, unsur.fotoTulis, tombol('Selesai', 'utama', selesaiTulis)),
    ),
    dengar: el(
      'div',
      {},
      el('p', { class: 'redup' }, 'Bicara saja seperti biasa. Hasilnya langsung tersimpan.'),
      el(
        'div',
        { class: 'tombol' },
        tombol('Batal', 'polos', () => {
          ucapan++;
          pindahTahap(null);
        }),
      ),
    ),
    selesai: el('div', {}, unsur.lama, el('div', { class: 'tombol kiri' }, unsur.tambah, unsur.fotoLagi, unsur.kurang)),
  };
  kotak = el(
    'section',
    { class: 'cerita', id: 'h-cerita' },
    el('div', { class: 'judul-baris' }, unsur.judul, unsur.cap),
    ...Object.values(unsur.layar).slice(0, -1),
    unsur.isi,
    unsur.foto,
    unsur.layar.selesai,
    unsur.tutup,
    tombol('Buka Diary', 'polos diary', () => {
      naskah.simpan();
      bukaRiwayat();
    }),
    pilih,
  );
}

export function bukaCerita(h, layarPenuh) {
  hari = h;
  penuh = layarPenuh;
  buka = null;
  tahapLalu = null;
  ucapan++;
  document.body.toggleAttribute('data-penuh', penuh);
  const pasang = isi => {
    const t = unsur.momen;
    const p = t.selectionStart;
    const v = isi.momen || '';
    if (t.value === v) return;
    t.value = v;
    if (document.activeElement === t) t.setSelectionRange(p, p);
    tinggi();
  };
  naskah = new Naskah({
    id: idHari(h),
    jenis: 'hari',
    baca: () => (unsur.momen.value || naskah?.lihat.momen ? { momen: unsur.momen.value } : {}),
    pasang,
    sibuk: () => unsur.momen.susun,
  });
  pasang(naskah.lihat);
  if (penuh) localStorage.ceritaMuncul = tgl();
}
export function tutupCerita() {
  naskah.simpan();
  naskah.tutup = true;
  naskah = null;
  ucapan++;
  document.body.removeAttribute('data-penuh');
}
export const simpanCerita = () => naskah?.simpan();
export const samakanCerita = () => naskah?.samakan();
export const ukurCerita = () => {
  if (buka === 'tulis') tinggi();
};
/** Sedang diisi: jangan pindahkan halamannya. */
export const sedangCerita = () => !!naskah && (penuh || !!buka);

/** Layar penuh hanya sekali semalam, dan hanya kalau aplikasinya dibuka biasa, bukan untuk mencatat cepat. */
export const perluPenuh = () =>
  caraCerita() === 'penuh' &&
  malam(tgl()) &&
  localStorage.ceritaMuncul !== tgl() &&
  /^#?(\/|\/hari)?$/.test(location.hash) &&
  !terjawab(isiHari(tgl())) &&
  !document.querySelector('dialog[open]');

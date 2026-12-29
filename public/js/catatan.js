// Daftar catatan, folder, dan penyuntingnya.
import { semua, tulis, hapus, idBaru, saatUbah, simpanFoto, versi, simpanVersi } from './simpan.js';
import { alamatFoto } from './sinkron.js';
import { Editor } from './editor.js';
import { Naskah, NaskahKunci } from './naskah.js';
import * as gembok from './kunci.js';
import { siapkanCari, bukaCari, tutupCari, segarkanCari } from './cari.js';
import { polosBaris, keluarkan, tulisBaris, tulisGaya } from './teks.js';
import { iniCorat, iniKolam, gelembung, selaras } from './gelembung.js';
import { bidangSandi } from './atur.js';
import { boleh } from './ai-data.js';
import { aiNyala } from './ai-atur.js';
import { bukaRapikan } from './rapikan.js';
import { tagDari, pilihTag } from './tag.js';
import { bukaRiwayat, hariDiary } from './riwayat.js';
import { bisaSuara, dengarkan } from './suara.js';
import { $, el, ikon, kabar, menu, dialog, tanya, isian, tgl, geser, fmt } from './ui.js';

export const SEMUA = 'semua';
export const SAMPAH = 'sampah';
const jam = fmt({ hour: '2-digit', minute: '2-digit' });
const hariBulan = fmt({ day: 'numeric', month: 'short' });
const lengkap = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
const lebar = matchMedia('(min-width: 860px)');

/** Pindah halaman tanpa menambah riwayat, juga kalau alamatnya kebetulan sama. */
const pergi = h => {
  if (location.hash === h) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.replace(h);
};

let map = SEMUA;
let kata = '';
let naskah = null;
let dibuka = null;
let editor;
const posisi = new Map(); // id -> { kursor, gulir }, supaya pindah catatan lalu kembali tetap di tempatnya

// ---------- ringkasan untuk daftar ----------
const ingat = new WeakMap();
function ringkas(isi) {
  let r = ingat.get(isi);
  if (!r) {
    const baris = (isi.teks || '').split('\n');
    const polosSemua = () => baris.map(polosBaris);
    const polos = baris.slice(0, 40).map(polosBaris);
    const i = polos.findIndex(b => b.trim());
    r = {
      judul: i < 0 ? '' : polos[i].trim().slice(0, 120),
      kunci: !!isi.kunci,
      cuplik: i < 0 ? '' : cuplikan(baris.slice(i + 1, 40), isi.corat).slice(0, 140),
      foto: /^!\[\]\(foto:([\w-]+)\)$/m.exec(isi.teks || '')?.[1],
      get cari() {
        const v = polosSemua().join('\n').toLowerCase();
        Object.defineProperty(this, 'cari', { value: v });
        return v;
      },
      ceklis: baris.filter(b => /^ *- \[[ xX]\]/.test(b)).length,
      beres: baris.filter(b => /^ *- \[[xX]\]/.test(b)).length,
    };
    ingat.set(isi, r);
  }
  return r;
}
/** Butir daftar dipisah koma, supaya daftar belanja terbaca dari luar. */
const cuplikan = (baris, corat) =>
  baris
    .map(b => [polosBaris(b).trim(), corat || /^ *(-|\d+\.) /.test(b)])
    .filter(([s]) => s)
    .map(([s, butir], i, a) => s + (i < a.length - 1 ? (butir && a[i + 1][1] ? ', ' : ' ') : ''))
    .join('');
const kolam = r => iniKolam(r.id) && iniCorat(r.isi);
/** Judul untuk ditampilkan di luar daftar ini. */
export const namaCatatan = r => (kolam(r) ? 'Kolam ide' : judul(r.isi));
const judul = isi => ringkas(isi).judul || (ringkas(isi).foto ? 'Foto' : 'Catatan baru');

export const folder = () =>
  [...semua.values()]
    .filter(r => r.jenis === 'folder')
    .sort((a, b) => a.isi.nama.localeCompare(b.isi.nama, 'id', { numeric: true }));
/** Folder yang sedang dibuka, untuk catatan baru. */
export const folderKini = () => (adaMap(map) ? map : undefined);
/** Corat-coret dibuka di layarnya sendiri, kecuali yang di Sampah atau terkunci. */
export const alamat = id => (iniCorat(semua.get(id)?.isi) ? '#/corat/' : '#/catatan/') + id;
const adaMap = id => semua.get(id)?.jenis === 'folder';
const catatan = () => [...semua.values()].filter(r => r.jenis === 'catatan');

function saring() {
  const q = kata.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return catatan()
    .filter(r => {
      if (!!r.isi.buang !== (map === SAMPAH)) return false;
      if (adaMap(map) && r.isi.folder !== map) return false;
      return q.every(
        x =>
          ringkas(r.isi).cari.includes(x) ||
          tagDari(r.isi).some(t => ('#' + t).includes(x)) ||
          (kolam(r) && 'kolam ide'.includes(x)),
      );
    })
    .sort((a, b) => (b.isi.sematkan ? 1 : 0) - (a.isi.sematkan ? 1 : 0) || b.isi.diubah - a.isi.diubah);
}

/** Hanya ada judul bagian kalau ada catatan yang disematkan. */
const kelompok = r => (map === SAMPAH || !hasil[0]?.isi.sematkan ? null : r.isi.sematkan ? 'Disematkan' : 'Lainnya');
function kapan(ms) {
  const d = new Date(ms);
  const h = tgl(d);
  return h === tgl()
    ? jam(d)
    : h === geser(tgl(), -1)
      ? 'Kemarin'
      : d.getFullYear() === new Date().getFullYear()
        ? hariBulan(d)
        : lengkap(d);
}

// ---------- daftar ----------
let hasil = [];
let tampil = 0;
let asalCari = false;
const TAHAP = 60;

function kartu(r, lokasi = true) {
  const x = ringkas(r.isi);
  const diKolam = kolam(r);
  const info = [
    iniCorat(r.isi) && !diKolam && 'Corat-coret',
    kapan(r.isi.diubah),
    lokasi && adaMap(r.isi.folder) && semua.get(r.isi.folder).isi.nama,
    x.ceklis > 0 && `${x.beres} dari ${x.ceklis} selesai`,
    !x.kunci && (r.isi.tanpaAi || semua.get(r.isi.folder)?.isi.tanpaAi) && 'tidak dibaca AI',
    ...tagDari(r.isi).map(t => '#' + t),
  ]
    .filter(Boolean)
    .join(', ');
  const a = el(
    'a',
    {
      href: alamat(r.id),
      class: 'butir',
      'data-id': r.id,
      'aria-current': r.id === dibuka && 'true',
      draggable: 'true',
    },
    el('strong', {}, x.kunci && ikon('kunci', 'gemboknya'), diKolam ? 'Kolam ide' : judul(r.isi)),
    (x.cuplik || x.kunci || diKolam) &&
      el(
        'span',
        {},
        x.kunci
          ? 'Terkunci'
          : diKolam
            ? cuplikan(gelembung(r.isi).at(-1)?.teks.split('\n') || [], true).slice(0, 140) || 'Foto'
            : x.cuplik,
      ),
    el('small', {}, info),
  );
  if (x.foto && !diKolam) {
    const g = el('img', { alt: '' });
    alamatFoto(x.foto).then(
      u => {
        g.src = u;
      },
      () => g.remove(),
    );
    a.prepend(g);
  }
  return a;
}
/** Kata yang sedang dicari, kalau halaman ini dibuka dari hasil pencarian. */
export function dariCari() {
  const k = asalCari ? kata.trim().toLowerCase() : '';
  asalCari = false;
  return k;
}
/** Kolam ide punya pintunya sendiri di halaman depan, jadi tidak ikut di sini. */
export const terakhir = n =>
  catatan()
    .filter(r => !r.isi.buang && !kolam(r))
    .sort((a, b) => b.isi.diubah - a.isi.diubah)
    .slice(0, n)
    .map(r => kartu(r));
function tambah() {
  const wadah = $('#butir');
  const f = document.createDocumentFragment();
  let lalu = tampil ? kelompok(hasil[tampil - 1]) : null;
  for (const r of hasil.slice(tampil, tampil + TAHAP)) {
    const k = kelompok(r);
    if (k && k !== lalu) f.append(el('h2', {}, k));
    lalu = k;
    f.append(kartu(r, map === SEMUA));
  }
  tampil = Math.min(hasil.length, tampil + TAHAP);
  wadah.append(f);
}
export function gambarDaftar() {
  const g = $('#gulir');
  const atas = g.scrollTop;
  const dulu = tampil;
  const fokus = document.activeElement?.closest?.('.butir')?.dataset.id;
  if (map !== SEMUA && map !== SAMPAH && !adaMap(map)) map = SEMUA;
  hasil = saring();
  tampil = 0;
  $('#butir').replaceChildren();
  do tambah();
  while (tampil < Math.min(dulu, hasil.length));
  const cerita = kata.trim() ? hariDiary(kata).length : 0;
  if (cerita)
    $('#butir').prepend(
      el(
        'button',
        { type: 'button', class: 'garis di-diary', onclick: () => bukaRiwayat(kata.trim()) },
        `${cerita} cerita di Diary memuat “${kata.trim()}”`,
      ),
    );
  if (!hasil.length)
    $('#butir').append(
      el(
        'p',
        { class: 'hampa-teks' },
        kata
          ? `Tidak ada catatan yang memuat “${kata.trim()}”.${catatan().some(r => r.isi.kunci) ? ' Isi catatan terkunci tidak ikut dicari.' : ''}`
          : map === SAMPAH
            ? 'Sampah kosong.'
            : 'Belum ada catatan di sini. Ketuk “Tulis” untuk mulai.',
      ),
    );
  g.scrollTop = atas;
  if (fokus) $(`.butir[data-id="${CSS.escape(fokus)}"]`)?.focus({ preventScroll: true });
  $('#nama-map').textContent = map === SEMUA ? 'Catatan' : map === SAMPAH ? 'Sampah' : semua.get(map).isi.nama;
  $('#map-lain').hidden = !adaMap(map) && !(map === SAMPAH && hasil.length);
  gambarRel();
  gambarTab();
}

function hitung() {
  const n = new Map([
    [SEMUA, 0],
    [SAMPAH, 0],
  ]);
  for (const r of catatan()) {
    if (r.isi.buang) {
      n.set(SAMPAH, n.get(SAMPAH) + 1);
      continue;
    }
    n.set(SEMUA, n.get(SEMUA) + 1);
    if (r.isi.folder) n.set(r.isi.folder, (n.get(r.isi.folder) || 0) + 1);
  }
  return n;
}
function gambarRel() {
  const n = hitung();
  const cerita = hariDiary().length;
  const geserKe = $('#rel').scrollLeft;
  const butir = (id, nama) =>
    el(
      'button',
      {
        type: 'button',
        class: 'rel-butir',
        'data-map': id,
        'aria-pressed': String(map === id),
        onclick: () => pilihMap(id),
      },
      nama,
      el('small', {}, String(n.get(id) || 0)),
    );
  $('#rel').replaceChildren(
    butir(SEMUA, 'Semua'),
    (cerita > 0 &&
      el(
        'button',
        { type: 'button', class: 'rel-butir', onclick: () => bukaRiwayat() },
        'Diary',
        el('small', {}, String(cerita)),
      )) ||
      '',
    ...folder().map(f => butir(f.id, f.isi.nama)),
    el(
      'button',
      { type: 'button', class: 'rel-butir baru', onclick: () => folderBaru().then(id => id && pilihMap(id)) },
      ikon('tambah'),
      'Folder baru',
    ),
    ((n.get(SAMPAH) > 0 || map === SAMPAH) && butir(SAMPAH, 'Sampah')) || '',
  );
  $('#rel').scrollLeft = geserKe;
}

// ---------- tab catatan yang baru dibuka (layar lebar) ----------
let tab = [];
function gambarTab() {
  tab = tab.filter(id => id === dibuka || (semua.has(id) && !semua.get(id).isi.buang));
  $('#tab').replaceChildren(
    ...tab.map(id =>
      el(
        'a',
        { href: '#/catatan/' + id, 'aria-current': id === dibuka && 'page' },
        semua.has(id) ? (kolam(semua.get(id)) ? 'Kolam ide' : judul(semua.get(id).isi)) : 'Catatan baru',
      ),
    ),
  );
}
function catatTab(id) {
  if (!tab.includes(id)) {
    tab.push(id);
    if (tab.length > 5)
      tab.splice(
        tab.findIndex(x => x !== id),
        1,
      );
  }
}

export function pilihMap(id) {
  map = id;
  kata = '';
  $('#cari').value = '';
  $('#gulir').scrollTop = 0;
  tampil = 0;
  gambarDaftar();
}
async function folderBaru() {
  const nama = await isian('Folder baru', '', 'Buat');
  if (!nama) return null;
  const id = idBaru('f');
  await tulis(id, 'folder', { nama });
  return id;
}
const menuMap = jangkar =>
  menu(
    jangkar,
    null,
    map === SAMPAH ? [{ teks: 'Kosongkan Sampah', bahaya: true, saat: kosongkanSampah }] : aksiFolder(map),
  );
const aksiFolder = id => [
  {
    teks: 'Ganti nama folder',
    saat: async () => {
      const nama = await isian('Ganti nama', semua.get(id).isi.nama, 'Simpan');
      if (nama && semua.has(id)) tulis(id, 'folder', { ...semua.get(id).isi, nama });
    },
  },
  ...(aiNyala() || semua.get(id).isi.tanpaAi
    ? [
        {
          teks: semua.get(id).isi.tanpaAi ? 'Izinkan dibaca AI' : 'Jangan dibaca AI',
          saat: () => tandaiAi(id, 'Isi folder ini'),
        },
      ]
    : []),
  {
    teks: 'Hapus folder',
    bahaya: true,
    saat: async () => {
      if (
        !(await tanya(
          `Hapus folder “${semua.get(id).isi.nama}”?`,
          'Catatan di dalamnya tidak ikut terhapus.',
          'Hapus folder',
          true,
        ))
      )
        return;
      for (const r of catatan())
        if (r.isi.folder === id) {
          const { folder: _, ...isi } = r.isi;
          tulis(r.id, 'catatan', semua.get(id).isi.tanpaAi ? { ...isi, tanpaAi: 1 } : isi);
        } // tandanya tidak boleh hilang bersama foldernya
      hapus([id]);
    },
  },
];
async function kosongkanSampah() {
  const isi = catatan().filter(r => r.isi.buang);
  const kunci = isi.filter(r => r.isi.kunci).length;
  const id = isi.filter(r => !r.isi.kunci).map(r => r.id);
  const sisa = kunci ? `${kunci} catatan terkunci tetap di sini. Menghapusnya butuh sandi, atau tunggu 30 hari.` : '';
  if (!id.length) return kabar(sisa || 'Sampah sudah kosong.');
  if (
    await tanya(
      'Kosongkan Sampah?',
      `${id.length} catatan akan hilang selamanya. ${sisa}`.trim(),
      'Hapus selamanya',
      true,
    )
  )
    hapus(id);
}
/** Orang yang meminjam HP tidak boleh bisa melenyapkan catatan terkunci. Kalau sandinya lupa, Sampah membersihkannya sendiri. */
function hapusTerkunci(id) {
  const a = bidangSandi('Sandi kunci', 'off');
  const galat = el('p', { class: 'galat', role: 'alert', hidden: true });
  const kirim = el('button', { class: 'utama bahaya' }, 'Hapus selamanya');
  const d = dialog(
    'tanya',
    el(
      'form',
      {
        onsubmit: async e => {
          e.preventDefault();
          galat.hidden = true;
          kirim.disabled = true;
          try {
            const isi = semua.get(id)?.isi;
            if (!isi?.buang) return d.close();
            if (isi.kunci && !(await gembok.coba(id, isi, a.i.value))) {
              galat.textContent = 'Sandinya belum cocok.';
              galat.hidden = false;
              return;
            }
            d.close();
            hapus([id]);
          } finally {
            gembok.lupakan();
            kirim.disabled = false;
          }
        },
      },
      el('h2', {}, 'Hapus selamanya?'),
      el(
        'p',
        {},
        'Catatan ini terkunci, jadi butuh sandinya. Kalau lupa, biarkan saja: catatan di Sampah terhapus sendiri setelah 30 hari.',
      ),
      a.wadah,
      galat,
      el(
        'div',
        { class: 'tombol' },
        el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'),
        kirim,
      ),
    ),
  );
  a.i.focus();
}

// ---------- satu catatan ----------
export async function pindahkan(id, ke) {
  const { folder: asal, buang: _, ...isi } = semua.get(id).isi;
  const ditandai = semua.get(asal)?.isi.tanpaAi;
  await tulis(id, 'catatan', ke ? { ...isi, folder: ke } : isi);
  if (aiNyala() && ditandai && boleh(semua.get(id), semua))
    kabar('Di luar folder tadi, catatan ini bisa dibaca AI.', 'Jangan', () => tandaiAi(id));
}
/** Balikkan tanda "Jangan dibaca AI" di catatan atau folder. Tandanya ikut tersinkron. */
async function tandaiAi(id, apa = 'Catatan ini') {
  if (dibuka === id) await simpanSekarang();
  if (!semua.has(id)) return;
  const {
    jenis,
    isi: { tanpaAi, ...isi },
  } = semua.get(id);
  await tulis(id, jenis, tanpaAi ? isi : { ...isi, tanpaAi: 1 });
  kabar(tanpaAi ? apa + ' sekarang bisa dibaca AI.' : apa + ' tidak akan dibaca AI.');
}
function menuAi(id) {
  const r = semua.get(id);
  const map = semua.get(r.isi.folder)?.isi;
  if (r.isi.kunci || (!aiNyala() && !r.isi.tanpaAi)) return [];
  return [
    dibuka === id &&
      naskah &&
      boleh(r, semua) && {
        teks: 'Rapikan tulisan',
        ikon: 'rapi',
        saat: () =>
          bukaRapikan(
            () => (dibuka === id && naskah && aiNyala() && boleh(semua.get(id), semua) ? editor.teks() : null),
            async (teks, asli) => {
              await simpanSekarang();
              await simpanVersi(id, semua.get(id).isi);
              if (dibuka !== id || !naskah || editor.teks() !== asli) return false; // perubahan dari luar bisa tiba selagi menyimpan
              editor.ganti(teks);
              kabar(
                'Tulisannya dirapikan.',
                'Urungkan',
                () => {
                  if (dibuka === id) editor.urung();
                },
                15_000,
              );
            },
          ),
      },
    map?.tanpaAi && !r.isi.tanpaAi
      ? { teks: 'Tidak dibaca AI', saat: () => kabar(`Karena folder “${map.nama}” ditandai jangan dibaca AI.`) }
      : { teks: r.isi.tanpaAi ? 'Izinkan dibaca AI' : 'Jangan dibaca AI', saat: () => tandaiAi(id) },
  ].filter(Boolean);
}
function pilihFolder(jangkar, id) {
  const kini = semua.get(id)?.isi.folder;
  menu(jangkar, 'Pindahkan ke', [
    { teks: 'Tanpa folder', ikon: 'catatan', aktif: !adaMap(kini), saat: () => pindahkan(id) },
    ...folder().map(f => ({ teks: f.isi.nama, ikon: 'map', aktif: f.id === kini, saat: () => pindahkan(id, f.id) })),
    null,
    { teks: 'Folder baru', ikon: 'tambah', saat: () => folderBaru().then(f => f && pindahkan(id, f)) },
  ]);
}
async function buang(id) {
  if (dibuka === id) await simpanSekarang();
  if (!semua.has(id)) return;
  await tulis(id, 'catatan', { ...semua.get(id).isi, buang: Date.now() });
  if (dibuka === id) pergi('#/catatan');
  kabar('Dipindahkan ke Sampah.', 'Urungkan', () => {
    pulihkan(id);
    location.hash = alamat(id);
  });
}
function pulihkan(id) {
  if (map === SAMPAH) map = SEMUA; // supaya tombol kembali tidak mendarat di Sampah yang kosong
  const { buang: _, ...isi } = semua.get(id).isi;
  return tulis(id, 'catatan', isi);
}
export function menuCatatan(jangkar, id, awal = []) {
  const r = semua.get(id);
  if (!r) return;
  /** Isi yang boleh disalin: catatan terkunci hanya kalau sedang dibuka. */
  const isiBuka = () => (!r.isi.kunci ? semua.get(id)?.isi.teks : dibuka === id && naskah ? editor.teks() : null);
  menu(
    jangkar,
    null,
    r.isi.buang
      ? [
          { teks: 'Pulihkan', saat: () => pulihkan(id) },
          {
            teks: 'Hapus selamanya',
            bahaya: true,
            saat: async () => {
              if (r.isi.kunci) hapusTerkunci(id);
              else if (await tanya('Hapus selamanya?', 'Catatan ini tidak bisa dikembalikan lagi.', 'Hapus', true))
                hapus([id]);
            },
          },
        ]
      : [
          ...awal,
          {
            teks: r.isi.sematkan ? 'Lepas sematan' : 'Sematkan di atas',
            saat: () => {
              const { sematkan, ...isi } = semua.get(id).isi;
              tulis(id, 'catatan', sematkan ? isi : { ...isi, sematkan: 1 });
            },
          },
          ...(dibuka === id
            ? [
                ...(naskah ? [{ teks: 'Cari di catatan ini', saat: () => bukaCari() }] : []),
                ...(r.isi.kunci ? [] : [{ teks: 'Versi sebelumnya', saat: () => bukaVersi(id) }]),
              ]
            : []),
          { teks: 'Pindahkan ke folder', ikon: undefined, saat: () => pilihFolder(jangkar, id) },
          { teks: 'Tag', saat: () => pilihTag(id, namaCatatan(r)) },
          ...(!r.isi.kunci
            ? [{ teks: 'Kunci catatan', ikon: 'kunci', saat: () => kunciCatatan(id) }]
            : dibuka === id && naskah
              ? [
                  { teks: 'Kunci sekarang', ikon: 'kunci', saat: kunciLagi },
                  { teks: 'Lepas kunci', saat: () => lepasKunci(id) },
                ]
              : []),
          ...menuAi(id),
          ...(!isiBuka()
            ? []
            : [
                {
                  teks: 'Salin semua teks',
                  saat: () =>
                    navigator.clipboard.writeText(keluarkan(isiBuka())).then(
                      () => kabar('Disalin.'),
                      () => kabar('Tidak bisa menyalin di browser ini.'),
                    ),
                },
              ]),
          ...(navigator.share && isiBuka()
            ? [{ teks: 'Bagikan', saat: () => navigator.share({ text: keluarkan(isiBuka()) }).catch(() => {}) }]
            : []),
          null,
          { teks: 'Buang', ikon: 'sampah', bahaya: true, saat: () => buang(id) },
        ],
  );
}

async function bukaVersi(id) {
  const waktu = fmt({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const kini = editor.teks();
  const lama = (await versi(id)).filter(v => v.teks !== kini);
  const wadah = el('div', { class: 'versi' });
  const d = dialog(
    'lembaran',
    el(
      'div',
      { class: 'aturan' },
      el(
        'header',
        {},
        el('h1', {}, 'Versi sebelumnya'),
        el('button', { type: 'button', class: 'polos', onclick: () => d.close() }, 'Tutup'),
      ),
      wadah,
    ),
  );
  const daftar = () =>
    wadah.replaceChildren(
      el(
        'p',
        {},
        lama.length
          ? 'Pilih untuk melihat isinya dulu.'
          : 'Belum ada. Isi lama disimpan sendiri di perangkat ini sebelum ada bagian yang terhapus.',
      ),
      ...lama.map(v => {
        const ada = new Set(kini.split('\n'));
        const hilang = v.teks
          .split('\n')
          .filter(b => b.trim() && !ada.has(b))
          .map(polosBaris);
        return el(
          'button',
          { type: 'button', class: 'versi-butir', onclick: () => lihat(v) },
          el('b', {}, waktu(new Date(v.waktu))),
          el(
            'span',
            {},
            hilang.length ? 'Di sini masih ada: ' + hilang.join(' ').slice(0, 120) : 'Lebih pendek dari yang sekarang',
          ),
        );
      }),
    );
  const lihat = v =>
    wadah.replaceChildren(
      el('p', {}, 'Isi pada ' + waktu(new Date(v.waktu))),
      el('pre', {}, keluarkan(v.teks)),
      el(
        'div',
        { class: 'tombol kiri' },
        el(
          'button',
          {
            type: 'button',
            class: 'utama',
            onclick: async () => {
              d.close();
              if (dibuka !== id) return;
              await simpanSekarang();
              await simpanVersi(id, semua.get(id).isi);
              editor.ganti(v.teks);
              kabar('Isi lama dikembalikan.', 'Urungkan', () => {
                if (dibuka === id) editor.urung();
              });
            },
          },
          'Kembalikan yang ini',
        ),
        el('button', { type: 'button', class: 'garis', onclick: daftar }, 'Lihat yang lain'),
      ),
    );
  daftar();
}

export function catatanBaru() {
  if (map === SAMPAH || ['hari', 'tanya'].includes(document.body.dataset.layar)) map = SEMUA;
  if (kata) {
    kata = '';
    $('#cari').value = '';
  }
  if (dibuka && !semua.has(dibuka) && !editor.teks().trim() && document.body.dataset.layar === 'catatan')
    return editor.fokus();
  const h = '#/catatan/' + idBaru('c');
  // Fokus harus terjadi langsung di dalam ketukan, supaya papan ketik iPhone mau muncul.
  history.pushState(null, '', h);
  dispatchEvent(new HashChangeEvent('hashchange'));
  editor.fokus();
}

export async function simpanSekarang() {
  if (!naskah) return;
  await naskah.simpan();
}
/** Tinggalkan catatan: simpan, dan buang kalau ternyata kosong. */
async function tinggalkan() {
  const n = naskah;
  const id = dibuka;
  if (!n) return;
  posisi.set(id, { kursor: editor.kursor(), gulir: $('#kertas').scrollTop });
  const kosong = !editor.teks().trim();
  naskah = null;
  dibuka = null;
  const selesai = n.simpan();
  if (n.rahasia) {
    editor.pasang('');
    gembok.lupakan();
  } // isinya jangan tertinggal di halaman
  await selesai; // membaca layar sebelum catatan lain dipasang (bagian awalnya sinkron)
  n.tutup = true;
  if (kosong && semua.has(id) && !semua.get(id).isi.teks.trim()) await hapus([id]);
}

export function bukaCatatan(id) {
  if (dibuka === id) return;
  tinggalkan();
  tutupCari();
  dibuka = id;
  tandai();
  const r = id && semua.get(id);
  $('#naskah').hidden = !id;
  if (!id) return;
  catatTab(id);
  if (r && r.jenis !== 'catatan') {
    location.replace('#/catatan');
    return;
  }
  const rahasia = !!r?.isi.kunci;
  gambarGembok(rahasia && r.isi);
  if (rahasia) {
    asalCari = false;
    editor.pasang('');
    kepala();
    if (gembok.terbuka(r.isi)) masukGembok(id);
    else if (lebar.matches) $('#gembok-sandi').focus();
    return;
  }
  const kini = Date.now();
  naskah = new Naskah({
    gantiRupa: () => bukaUlang(id),
    id,
    jenis: 'catatan',
    awal: { teks: '', dibuat: kini, diubah: kini, ...(adaMap(map) && { folder: map }) },
    baca: () => selaras(naskah?.lihat, editor.teks()),
    pasang: isi => {
      editor.luar(isi.teks);
      kepala();
      segarkanCari();
    },
    sibuk: () => editor.susun,
    jeda: () => Math.min(1000, 250 + (naskah?.lihat.teks.length || 0) / 200), // catatan raksasa disimpan lebih jarang
  });
  editor.pasang(naskah.lihat.teks);
  kepala();
  const gulir = posisi.get(id)?.gulir || 0;
  const k = $('#kertas');
  while (k.scrollHeight < gulir + k.clientHeight * 2 && editor.tampilkan(200));
  k.scrollTop = gulir;
  if (r && kata.trim() && asalCari) bukaCari(kata.trim(), false); // dari hasil pencarian: langsung ke kata yang dicari
  asalCari = false;
  if (r && lebar.matches && document.activeElement === document.body && posisi.get(id)?.kursor)
    editor.fokus(posisi.get(id).kursor);
}
/** Pasang lagi catatan yang sama, misalnya karena baru dikunci atau dilepas kuncinya. */
function bukaUlang(id) {
  if (dibuka !== id) return;
  if (naskah) naskah.tutup = true;
  naskah = null;
  dibuka = null;
  bukaCatatan(id);
}

// ---------- catatan terkunci ----------
function gambarGembok(isi) {
  $('#kunci-lagi').hidden = true;
  $('#gembok').hidden = !isi;
  $('#naskah').toggleAttribute('data-gembok', !!isi);
  $('#gembok-sandi').value = '';
  $('#gembok-galat').hidden = true;
  if (isi) $('#gembok-nama').textContent = isi.teks;
}
/** Kuncinya sudah dipegang: tampilkan isinya. */
async function masukGembok(id) {
  const isi = semua.get(id)?.isi;
  let bukaan;
  try {
    bukaan = await gembok.bukaIsi(id, isi);
  } catch {
    return;
  }
  if (dibuka !== id || naskah) return;
  if (semua.get(id)?.isi !== isi) return bukaUlang(id);
  gambarGembok(null);
  terakhirPakai = Date.now();
  $('#kunci-lagi').hidden = false;
  naskah = new NaskahKunci({
    id,
    jenis: 'catatan',
    bukaan,
    tersimpan: isi,
    baca: () => ({ teks: editor.teks() }),
    pasang: x => {
      editor.luar(x.teks);
      kepala();
      segarkanCari();
    },
    sibuk: () => editor.susun,
    jeda: () => 400,
    gantiRupa: () => bukaUlang(id),
  });
  editor.pasang(bukaan.isi.teks);
  kepala();
  $('#kertas').scrollTop = 0;
  if (bukaan.digabung) naskah.rapikan();
  if (bukaan.sisa.length)
    kabar('Ada versi dari perangkat lain yang dikunci dengan sandi berbeda. Versi itu tetap disimpan.');
}
/** Simpan, lupakan semua kunci, dan tutup catatan rahasia yang sedang terbuka. */
async function kunciLagi() {
  const n = naskah;
  const id = dibuka;
  if (n?.rahasia) {
    do await n.simpan();
    while (n.kotor && !n.gagal);
    if (n.kotor) return;
  } // jangan mengunci selagi belum tersimpan
  gembok.lupakan();
  if (n?.rahasia && dibuka === id) {
    tutupCari();
    bukaUlang(id);
  }
}
const UMUR_KUNCI = 5 * 60_000;
let terakhirPakai = 0;
const cekUmurKunci = () => {
  if (naskah?.rahasia && Date.now() - terakhirPakai > UMUR_KUNCI) kunciLagi();
};

async function kunciCatatan(id) {
  if (dibuka === id) await simpanSekarang();
  const isi = semua.get(id)?.isi;
  if (!isi?.teks.trim()) return kabar('Tulis dulu isinya, baru dikunci.');
  const contoh = catatan().find(r => r.isi.kunci);
  const nama = el('input', { type: 'text', maxlength: '120', required: true });
  const awal = (nama.value = judul(isi));
  const bidangPertama = bidangSandi(
    contoh ? 'Sandi kunci yang biasa kamu pakai' : 'Buat sandi, minimal 6 huruf atau angka',
    'off',
  );
  const bidangUlang = bidangSandi('Ulangi sandinya', 'off');
  const galat = el('p', { class: 'galat', role: 'alert', hidden: true });
  const kirim = el('button', { class: 'utama' }, 'Kunci');
  const gagal = teks => {
    galat.textContent = teks;
    galat.hidden = false;
  };
  let baru = !contoh;
  bidangUlang.wadah.hidden = !baru;
  bidangUlang.i.required = baru;
  const tetap = el(
    'button',
    {
      type: 'button',
      class: 'polos',
      hidden: true,
      onclick: () => {
        baru = bidangUlang.i.required = true;
        tetap.hidden = true;
        bidangUlang.wadah.hidden = false;
        gagal('Ulangi sandi yang baru ini. Catatan ini nanti punya sandi sendiri.');
      },
    },
    'Pakai sandi lain untuk catatan ini',
  );
  const d = dialog(
    'tanya',
    el(
      'form',
      {
        onsubmit: async e => {
          e.preventDefault();
          galat.hidden = true;
          if (baru && bidangPertama.i.value.length < 6)
            return gagal('Sandinya terlalu pendek, minimal 6 huruf atau angka. Makin panjang makin aman.');
          if (baru && bidangPertama.i.value !== bidangUlang.i.value) return gagal('Kedua sandinya belum sama.');
          kirim.disabled = true;
          kirim.textContent = 'Sebentar…';
          try {
            if (!baru && !(await gembok.coba(contoh.id, contoh.isi, bidangPertama.i.value))) {
              tetap.hidden = false;
              return gagal('Beda dengan sandi kunci yang sudah kamu pakai di catatan lain.');
            }
            const pakai = baru ? await gembok.sandiBaru(bidangPertama.i.value) : contoh.isi.kunci;
            if (dibuka === id) await simpanSekarang();
            const kini = semua.get(id)?.isi;
            if (!kini || kini.kunci) return d.close();
            const kunci = await gembok.acak(id, kini.teks, pakai);
            const { corat: _, ...tanpaCorat } = kini;
            gembok.lupakan(); // "terkunci" harus berarti terkunci, mulai saat ini juga
            await tulis(
              id,
              'catatan',
              {
                ...tanpaCorat,
                teks: nama.value.trim() || 'Catatan terkunci',
                kunci,
                ...(nama.value.trim() === awal.trim() && { ikut: 1 }),
              },
              kini,
            );
            posisi.delete(id);
            d.close();
            document.querySelectorAll(`.butir[data-id="${CSS.escape(id)}"]`).forEach(x => x.remove()); // cuplikan lama di halaman yang tersembunyi
            kabar('Catatan sudah terkunci.');
          } catch (x) {
            console.error(x);
            gagal('Belum bisa dikunci. Coba lagi.');
          } finally {
            gembok.lupakan();
            kirim.disabled = false;
            kirim.textContent = 'Kunci';
          }
        },
      },
      el('h2', {}, 'Kunci catatan'),
      el(
        'p',
        {},
        'Isinya hanya bisa dibuka dengan sandi ini, di HP atau laptop mana pun. Tertutup lagi sendiri setiap kali kamu keluar dari catatannya.',
      ),
      bidangPertama.wadah,
      bidangUlang.wadah,
      el('label', { class: 'isian' }, 'Nama yang tetap terlihat di daftar. Jangan tulis rahasia di sini.', nama),
      el(
        'p',
        { class: 'awas' },
        'Kalau sandi ini lupa, isinya hilang selamanya. Tidak ada kode pemulihan untuk kunci.',
      ),
      /^!\[\]\(foto:/m.test(isi.teks) &&
        el('p', { class: 'awas' }, 'Foto di catatan ini tidak ikut diacak, hanya tulisannya.'),
      isi.corat &&
        el(
          'p',
          { class: 'awas' },
          'Sesudah dikunci, corat-coret ini jadi catatan biasa. Tulisannya utuh, tapi jam tiap idenya tidak ikut.',
        ),
      galat,
      tetap,
      el(
        'div',
        { class: 'tombol' },
        el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'),
        kirim,
      ),
    ),
  );
  bidangPertama.i.focus();
}
/** Melepas kunci juga butuh sandinya, supaya tidak bisa dilakukan orang yang kebetulan memegang HP. */
function lepasKunci(id) {
  const a = bidangSandi('Sandi kunci', 'off');
  const galat = el('p', { class: 'galat', role: 'alert', hidden: true });
  const kirim = el('button', { class: 'utama' }, 'Lepas kunci');
  const gagal = teks => {
    galat.textContent = teks;
    galat.hidden = false;
  };
  const d = dialog(
    'tanya',
    el(
      'form',
      {
        onsubmit: async e => {
          e.preventDefault();
          galat.hidden = true;
          kirim.disabled = true;
          try {
            const n = naskah;
            if (dibuka !== id || !n?.rahasia) return d.close();
            if (!(await gembok.coba(id, semua.get(id).isi, a.i.value))) return gagal('Sandinya belum cocok.');
            do await n.simpan();
            while (n.kotor && !n.gagal);
            if (naskah !== n) return d.close();
            if (n.kotor || n.sisa.length) return gagal('Belum bisa dilepas. Coba lagi.');
            const { kunci: _, kunciLain: __, ikut: ___, ...isi } = semua.get(id).isi;
            await tulis(id, 'catatan', { ...isi, teks: editor.teks() }, semua.get(id).isi);
            d.close();
            kabar('Kunci dilepas.');
          } finally {
            gembok.lupakan();
            kirim.disabled = false;
          }
        },
      },
      el('h2', {}, 'Lepas kunci?'),
      el('p', {}, 'Isinya akan bisa dibaca tanpa sandi lagi.'),
      a.wadah,
      galat,
      el(
        'div',
        { class: 'tombol' },
        el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'),
        kirim,
      ),
    ),
  );
  a.i.focus();
}

function kepala() {
  const isi = semua.get(dibuka)?.isi || naskah?.lihat;
  if (!isi) return;
  $('#waktu').textContent = semua.has(dibuka)
    ? `Tersimpan otomatis, ${kapan(isi.diubah)}`
    : 'Langsung tulis saja, tersimpan sendiri';
  $('#chip-map').textContent = adaMap(isi.folder) ? semua.get(isi.folder).isi.nama : '+ Folder';
  $('#chip-map').hidden = !!isi.buang;
  $('#alat').hidden = !!isi.buang;
  // Ucapan dititipkan dulu di HP tanpa diacak, jadi catatan terkunci tidak memakainya.
  $('#alat [data-a=bicara]').hidden = !bisaSuara() || !!isi.kunci;
  $('#di-sampah').hidden = !isi.buang;
  $('#buka-corat').hidden = !iniCorat(isi);
  if (editor.aktif === !!isi.buang) editor.aktif = !isi.buang;
}
function tandai() {
  document.querySelectorAll('.butir[aria-current]').forEach(x => x.removeAttribute('aria-current'));
  $(`.butir[data-id="${CSS.escape(dibuka || '')}"]`)?.setAttribute('aria-current', 'true');
}

// ---------- foto ----------
/** Foto disimpan di D1 yang ruangnya terbatas, jadi dikecilkan sampai masih enak dilihat dan tulisannya terbaca. */
const MAKS = 260_000;
async function kecilkan(file) {
  const g = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const c = el('canvas');
  const gambar = sisi => {
    const s = Math.min(1, sisi / Math.max(g.width, g.height));
    c.width = Math.max(1, Math.round(g.width * s));
    c.height = Math.max(1, Math.round(g.height * s));
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(g, 0, 0, c.width, c.height);
  };
  const jadi = (tipe, mutu) => new Promise(ok => c.toBlob(ok, tipe, mutu));
  let b;
  for (const [sisi, mutu] of [
    [1400, 0.72],
    [1200, 0.62],
    [1000, 0.55],
    [800, 0.45],
  ]) {
    gambar(sisi);
    b = await jadi('image/webp', mutu); // Safari belum bisa menulis WebP, jadi JPEG
    if (b?.type !== 'image/webp') b = await jadi('image/jpeg', mutu);
    if (b && b.size <= MAKS) break;
  }
  g.close();
  if (!b || b.size > 600_000) throw new Error('Foto terlalu besar.');
  return b;
}
/** Kecilkan dan simpan foto di perangkat; mengembalikan ID yang berhasil. */
export async function simpanGambar(files, diam) {
  const id = [];
  for (const f of files) {
    try {
      const b = await kecilkan(f);
      const i = idBaru('g');
      await simpanFoto(i, b, true);
      id.push(i);
    } catch (e) {
      console.warn(e);
      if (!diam) kabar(`${f.name || 'Foto'} tidak bisa dibuka.`);
    }
  }
  return id;
}
async function tambahFoto(files) {
  const untuk = dibuka;
  const id = await simpanGambar(files);
  if (id.length && dibuka === untuk) editor.sisipFoto(id);
}

// ---------- bicara ----------
let dengar = 0;
function gambarDengar() {
  const b = $('#alat [data-a=bicara]');
  b.toggleAttribute('data-dengar', !!dengar);
  b.setAttribute('aria-label', dengar ? 'Berhenti mendengarkan' : 'Bicara');
}
/** Sedang menulis: ucapannya masuk di kursor. Hanya membaca: jadi baris baru paling bawah. */
async function bicara() {
  if (dengar) {
    dengar = 0;
    return gambarDengar();
  }
  const n = (dengar = Date.now());
  const untuk = dibuka;
  const kursor = document.activeElement === $('#editor') ? editor.kursor() : null;
  gambarDengar();
  let teks = '';
  try {
    teks = await dengarkan();
    if (!teks && n === dengar) kabar('Belum kedengaran. Coba lagi, atau tulis saja.');
  } catch (e) {
    console.error(e);
    if (n === dengar) kabar('Suara belum bisa dipakai. Tulis saja dulu, ya.');
  }
  if (n !== dengar) return; // dibatalkan
  dengar = 0;
  gambarDengar();
  if (!teks) return;
  const isi = semua.get(untuk)?.isi;
  if (dibuka === untuk && naskah && editor.aktif && !isi?.kunci) {
    editor.ucapan(teks, kursor && (editor.kursor() || kursor));
    await simpanSekarang();
    if (!kursor) kabar('Ditambahkan di bawah.', 'Urungkan', () => dibuka === untuk && editor.urung());
    return;
  }
  // Catatannya keburu ditutup, dikunci, atau dibuang: ucapannya jangan hilang.
  const kini = Date.now();
  const id = idBaru('c');
  await tulis(id, 'catatan', {
    teks: tulisBaris({ t: 'p', isi: tulisGaya([{ s: teks }]) }),
    dibuat: kini,
    diubah: kini,
  });
  kabar('Ucapanmu disimpan jadi catatan baru.', 'Lihat', () => {
    location.hash = alamat(id);
  });
}

// ---------- pasang ----------
export function siapkan() {
  editor = new Editor($('#editor'), {
    saatUbah: () => {
      naskah?.ketik();
      segarkanCari();
    },
    saatSelesaiSusun: () => naskah?.samakan(),
    saatFoto: tambahFoto,
    alamatFoto,
    saatPosisi: () => {
      const k = editor.keadaan();
      for (const b of $('#alat').querySelectorAll('button'))
        b.setAttribute('aria-pressed', String(b.dataset.a === 'tebal' ? k.tebal : b.dataset.a === k.t));
      const t = $('#alat [data-a=tautan]');
      t.hidden = !k.tautan;
      if (k.tautan) t.href = k.tautan;
    },
  });
  siapkanCari(editor);
  $('#gembok').addEventListener('submit', async e => {
    e.preventDefault();
    const id = dibuka;
    const i = $('#gembok-sandi');
    const t = $('#gembok-buka');
    t.disabled = true;
    t.textContent = 'Membuka…';
    $('#gembok-galat').hidden = true;
    const cocok = await gembok.coba(id, semua.get(id).isi, i.value).catch(() => false);
    t.disabled = false;
    t.textContent = 'Buka';
    if (dibuka !== id) return;
    if (cocok) return masukGembok(id);
    $('#gembok-galat').textContent = 'Sandinya belum cocok.';
    $('#gembok-galat').hidden = false;
    i.select();
  });
  $('#gembok-lihat').addEventListener('click', e => {
    const i = $('#gembok-sandi');
    const b = i.type === 'password';
    i.type = b ? 'text' : 'password';
    e.currentTarget.textContent = b ? 'Tutup' : 'Lihat';
    i.focus();
  });
  for (const j of ['keydown', 'pointerdown', 'input'])
    addEventListener(
      j,
      () => {
        if (Date.now() - terakhirPakai < UMUR_KUNCI) terakhirPakai = Date.now();
      },
      { passive: true, capture: true },
    );
  setInterval(cekUmurKunci, 15_000);
  let pergiSejak = 0; // ditinggal ke aplikasi lain lebih dari semenit: kunci
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pergiSejak = Date.now();
    else if (naskah?.rahasia && Date.now() - pergiSejak > 60_000) kunciLagi();
  });
  $('#kunci-lagi').addEventListener('click', kunciLagi);
  // Tombol format tidak boleh merebut fokus, supaya papan ketik HP tidak turun naik.
  $('#alat').addEventListener('mousedown', e => {
    if (e.target.closest('button')) e.preventDefault();
  });
  $('#alat').addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'tebal') editor.tebal();
    else if (a === 'foto') $('#pilih-foto').click();
    else if (a === 'bicara') bicara();
    else if (a) editor.jenis(a);
  });
  $('#editor').addEventListener('blur', () =>
    $('#alat')
      .querySelectorAll('button')
      .forEach(b => b.setAttribute('aria-pressed', 'false')),
  );
  $('#pilih-foto').addEventListener('change', e => {
    tambahFoto([...e.target.files]);
    e.target.value = '';
  });
  $('#kertas').addEventListener('mousedown', e => {
    if (e.target === $('#kertas') && editor.aktif) {
      e.preventDefault();
      editor.fokusBawah(e.clientY);
    }
  });
  $('#chip-map').addEventListener('click', async e => {
    const j = e.currentTarget;
    await simpanSekarang();
    if (semua.has(dibuka)) pilihFolder(j, dibuka);
  });
  $('#lain').addEventListener('click', async e => {
    const j = e.currentTarget;
    await simpanSekarang();
    menuCatatan(j, dibuka);
  });
  $('#buka-corat').addEventListener('click', async () => {
    await simpanSekarang();
    if (dibuka) location.replace(alamat(dibuka));
  });
  $('#pulihkan').addEventListener('click', () => pulihkan(dibuka));
  for (const b of ['#baru', '#baru-hp']) $(b).addEventListener('click', catatanBaru);
  $('#map-lain').addEventListener('click', e => menuMap(e.currentTarget));

  let tunggu;
  $('#cari').addEventListener('input', e => {
    kata = e.target.value;
    clearTimeout(tunggu);
    tunggu = setTimeout(() => {
      tampil = 0;
      $('#gulir').scrollTop = 0;
      gambarDaftar();
    }, 60);
  });
  $('#cari').addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.target.value = '';
      kata = '';
      gambarDaftar();
      e.target.blur();
    } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(tunggu);
      gambarDaftar();
      const a = $('.butir');
      if (e.key === 'Enter') a?.click();
      else a?.focus();
    }
  });
  new IntersectionObserver(
    ([x]) => {
      if (x.isIntersecting && tampil < hasil.length) tambah();
    },
    { root: $('#gulir'), rootMargin: '600px' },
  ).observe($('#ujung'));

  const butir = $('#butir');
  butir.addEventListener('click', () => {
    asalCari = !!kata.trim();
  });
  butir.addEventListener('contextmenu', e => {
    const a = e.target.closest('.butir');
    if (a) {
      e.preventDefault();
      menuCatatan({ left: e.clientX, bottom: e.clientY }, a.dataset.id);
    }
  });
  butir.addEventListener('keydown', e => {
    const a = e.target.closest('.butir');
    if (!a) return;
    const semuaButir = [...butir.querySelectorAll('.butir')];
    const i = semuaButir.indexOf(a);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = semuaButir[i + (e.key === 'ArrowDown' ? 1 : -1)];
      n?.focus();
    }
    if (e.key === 'Delete' && map !== SAMPAH) buang(a.dataset.id);
  });
  // Seret catatan ke folder.
  butir.addEventListener('dragstart', e => {
    const a = e.target.closest('.butir');
    if (a) {
      e.dataTransfer.setData('application/x-catatan', a.dataset.id);
      e.dataTransfer.effectAllowed = 'move';
    }
  });
  const rel = $('#rel');
  const tuju = e => {
    const m = e.target.closest('[data-map]');
    return m && e.dataTransfer.types.includes('application/x-catatan') ? m : null;
  };
  rel.addEventListener('dragover', e => {
    const m = tuju(e);
    rel.querySelectorAll('.tuju').forEach(x => x !== m && x.classList.remove('tuju'));
    if (m) {
      e.preventDefault();
      m.classList.add('tuju');
    }
  });
  rel.addEventListener('dragleave', e => {
    if (!rel.contains(e.relatedTarget)) rel.querySelectorAll('.tuju').forEach(x => x.classList.remove('tuju'));
  });
  rel.addEventListener('drop', e => {
    const m = tuju(e)?.dataset.map;
    const id = e.dataTransfer.getData('application/x-catatan');
    if (!m || !semua.has(id)) return;
    e.preventDefault();
    if (m === SAMPAH) buang(id);
    else {
      pindahkan(id, m === SEMUA ? undefined : m);
      gambarRel();
    }
  });
  rel.addEventListener('contextmenu', e => {
    const m = e.target.closest('[data-map]')?.dataset.map;
    if (adaMap(m)) {
      e.preventDefault();
      menu({ left: e.clientX, bottom: e.clientY }, null, aksiFolder(m));
    }
  });

  let bingkai;
  saatUbah((ids, asal) => {
    if (dibuka && ids.includes(dibuka)) {
      if (semua.has(dibuka)) {
        naskah?.samakan();
        kepala();
      } else if (asal !== 'sini' || $('#di-sampah').hidden === false) {
        const n = naskah;
        if (!n?.kotor) {
          if (n) n.tutup = true;
          naskah = null;
          dibuka = null;
          pergi('#/catatan');
          if (asal !== 'sini') kabar('Catatan ini dihapus di perangkat lain.');
        }
      }
    } else if (dibuka && ids.some(id => semua.get(id)?.jenis === 'folder')) kepala();
    cancelAnimationFrame(bingkai);
    // Selagi menulis, daftarnya tidak terlihat; digambar ulang saat dibuka lagi.
    bingkai = requestAnimationFrame(() => (document.body.dataset.layar === 'daftar' ? gambarDaftar() : gambarTab()));
  });
  addEventListener('pagehide', simpanSekarang);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) simpanSekarang();
  });

  const basi = catatan()
    .filter(r => r.isi.buang && r.isi.buang < Date.now() - 30 * 86400e3)
    .map(r => r.id);
  if (basi.length) hapus(basi);
}

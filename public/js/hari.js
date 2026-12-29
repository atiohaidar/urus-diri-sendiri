// Halaman "Hari ini": tugas, rutin, dan cerita harian. Satu halaman per tanggal.
import { semua, tulis, hapus, idBaru, saatUbah } from './simpan.js';
import { catatanBaru, terakhir } from './catatan.js';
import { bukaKolam } from './corat.js';
import { status, saatStatus } from './sinkron.js';
import {
  siapkanCerita,
  bukaCerita,
  tutupCerita,
  gambarCerita,
  simpanCerita,
  samakanCerita,
  ukurCerita,
  sedangCerita,
} from './cerita.js';
import { terjadwal } from './tanggal.js';
import { $, el, ikon, tgl, dariTgl, geser, fmt, dialog, tanya, kabar } from './ui.js';

const panjang = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const tahun = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const URUT = [1, 2, 3, 4, 5, 6, 0];
let hari = tgl();
let terbuka = false;
const idHari = h => 'hari-' + h;
const isiHari = h => semua.get(idHari(h))?.isi || {};
const jenis = j => [...semua.values()].filter(r => r.jenis === j);

/** Berapa kali berturut-turut dijalankan. Hari ini yang belum dicentang tidak memutusnya. */
function beruntun(r, h) {
  let n = 0;
  for (let i = 0, d = h; i < 1000 && d >= r.isi.mulai; i++, d = geser(d, -1)) {
    if (!terjadwal(r.isi, d)) continue;
    if (isiHari(d).cek?.[r.id]) n++;
    else if (d !== h) break;
  }
  return n;
}

/** Jam hanya berlaku di tanggalnya sendiri. Tugas yang terbawa dari kemarin tidak lagi punya jam. */
const jamTugas = isi => (isi.tanggal === hari ? isi.jam : '');

function tugasHari(h) {
  const kini = tgl();
  return jenis('tugas')
    .filter(({ isi }) => (isi.selesai ? isi.selesai === h : h === kini ? isi.tanggal <= h : isi.tanggal === h))
    .sort(
      (a, b) =>
        (a.isi.selesai ? 1 : 0) - (b.isi.selesai ? 1 : 0) ||
        (jamTugas(a.isi) || '99').localeCompare(jamTugas(b.isi) || '99') ||
        a.isi.dibuat - b.isi.dibuat,
    );
}

function centang(id, label, on, saat, ...ekor) {
  const c = el('input', { type: 'checkbox', 'data-k': id });
  c.checked = on;
  c.addEventListener('change', () => saat(c.checked));
  return el('li', {}, el('label', {}, c, el('span', {}, label)), ...ekor);
}

const pendek = fmt({ weekday: 'short', day: 'numeric' });
const namaPendek = h => {
  const k = tgl();
  return h === k ? 'Hari ini' : h === geser(k, 1) ? 'Besok' : h === geser(k, -1) ? 'Kemarin' : pendek(dariTgl(h));
};

function gambar() {
  const wadah = $('#hari');
  if (wadah.hidden) return;
  const kini = tgl();
  const fokus = document.activeElement?.dataset?.k;
  const atas = wadah.scrollTop;
  $('#h-nama').textContent =
    hari === kini
      ? 'Hari ini'
      : hari === geser(kini, -1)
        ? 'Kemarin'
        : hari === geser(kini, 1)
          ? 'Besok'
          : (hari.slice(0, 4) === kini.slice(0, 4) ? panjang : tahun)(dariTgl(hari));
  $('#h-tanggal').textContent = (hari.slice(0, 4) === kini.slice(0, 4) ? panjang : tahun)(dariTgl(hari));
  $('#h-tanggal').hidden = $('#h-tanggal').textContent === $('#h-nama').textContent;
  $('#h-kini').hidden = hari === kini || hari === geser(kini, 1) || hari === geser(kini, -1);
  $('#h-lalu span').textContent = namaPendek(geser(hari, -1));
  $('#h-nanti span').textContent = namaPendek(geser(hari, 1));
  const kecil = isiHari(geser(hari, -1)).besok?.trim();
  $('#h-kecil').hidden = !kecil;
  if (kecil)
    $('#h-kecil').replaceChildren(
      el('span', {}, hari > kini ? 'Niat yang kamu tulis untuk besok' : 'Niat dari kemarin'),
      kecil,
    );

  const tugas = tugasHari(hari);
  $('#h-tugas').replaceChildren(
    ...tugas.map(r =>
      centang(
        r.id,
        r.isi.teks,
        !!r.isi.selesai,
        on => tulis(r.id, 'tugas', { ...semua.get(r.id).isi, selesai: on ? hari : null }),
        jamTugas(r.isi) && el('time', {}, jamTugas(r.isi)),
        !r.isi.selesai &&
          r.isi.tanggal < hari &&
          el('small', {}, 'dari ' + fmt({ day: 'numeric', month: 'short' })(dariTgl(r.isi.tanggal))),
        el(
          'button',
          {
            type: 'button',
            class: 'ikon-btn',
            'aria-label': 'Ubah tugas ' + r.isi.teks,
            onclick: () => ubahTugas(r.id),
          },
          ikon('lain'),
        ),
      ),
    ),
  );

  $('#h-tanpa-alarm').hidden = hari <= kini;
  $('#h-tanpa-alarm').textContent =
    'Muncul di Hari ini pada tanggalnya. ' + (window.urusAndroid ? 'Isi jamnya kalau mau diingatkan.' : TANPA_BUNYI);
  const cek = isiHari(hari).cek || {};
  const rutin = jenis('rutin')
    .filter(r => terjadwal(r.isi, hari))
    .sort((a, b) => (a.isi.jam || '99').localeCompare(b.isi.jam || '99') || a.isi.nama.localeCompare(b.isi.nama, 'id'));
  $('#h-rutin').replaceChildren(
    ...rutin.map(r => {
      const n = beruntun(r, hari);
      return centang(
        r.id,
        r.isi.nama,
        !!cek[r.id],
        on => {
          const isi = isiHari(hari);
          const c = { ...isi.cek };
          if (on) c[r.id] = 1;
          else delete c[r.id];
          tulis(idHari(hari), 'hari', { ...isi, cek: c });
        },
        r.isi.jam && el('time', {}, r.isi.jam),
        n > 1 && el('small', { title: 'Berturut-turut' }, n + '×'),
        el(
          'button',
          {
            type: 'button',
            class: 'ikon-btn',
            'aria-label': 'Ubah rutin ' + r.isi.nama,
            onclick: () => ubahRutin(r.id),
          },
          ikon('lain'),
        ),
      );
    }),
  );
  $('#h-rutin-kosong').hidden = rutin.length > 0;
  gambarCerita();
  const kartu = hari === kini ? terakhir(3) : [];
  $('#h-terakhir').replaceChildren(...kartu);
  $('#h-bagian-catatan').hidden = !kartu.length;
  $('#baru-cepat').hidden = hari !== kini;
  $('#h-aman').hidden =
    status.kode !== 'lokal' || hari !== kini || ![...semua.values()].some(r => r.id !== 'c-selamat-datang');
  wadah.scrollTop = atas;
  if (fokus) wadah.querySelector(`[data-k="${CSS.escape(fokus)}"]`)?.focus({ preventScroll: true });
}

const TANPA_BUNYI = 'Pengingatnya hanya berbunyi di aplikasi Android, jadi untuk yang penting pasang juga alarm HP.';
function ubahTugas(id) {
  const r = semua.get(id);
  const i = el('input', { type: 'text', 'aria-label': 'Tugas', maxlength: '500' });
  const t = el('input', { type: 'date', 'aria-label': 'Tanggal' });
  const jam = el('input', { type: 'time', 'aria-label': 'Jam' });
  i.value = r.isi.teks;
  t.value = r.isi.tanggal;
  jam.value = r.isi.jam || '';
  const ingat = window.urusAndroid?.ingatRutin(r.isi);
  const d = dialog(
    'tanya',
    el(
      'form',
      {
        onsubmit: e => {
          e.preventDefault();
          d.close();
          if (i.value.trim() && semua.has(id))
            tulis(id, 'tugas', {
              ...semua.get(id).isi,
              teks: i.value.trim(),
              tanggal: t.value || r.isi.tanggal,
              ...((jam.value || r.isi.jam) && { jam: jam.value, ...ingat?.nilai() }),
            });
          if (t.value && t.value !== r.isi.tanggal)
            kabar(`Dipindah ke ${panjang(dariTgl(t.value))}.`, 'Lihat', () => ke(t.value));
        },
      },
      el('h2', {}, 'Ubah tugas'),
      i,
      el('label', { class: 'isian' }, 'Untuk tanggal', t),
      el('label', { class: 'isian' }, 'Jam, boleh kosong', jam),
      ingat?.unsur || el('p', { class: 'redup' }, TANPA_BUNYI),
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
              hapusTugas(id);
            },
          },
          'Hapus',
        ),
        el('span', { class: 'sela' }),
        el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'),
        el('button', { class: 'utama' }, 'Simpan'),
      ),
    ),
  );
}
function hapusTugas(id) {
  const { jenis: j, isi } = semua.get(id);
  hapus([id]);
  kabar('Tugas dihapus.', 'Urungkan', () => tulis(idBaru('t'), j, isi));
}

function ubahRutin(id) {
  const lama = semua.get(id)?.isi;
  const nama = el('input', {
    type: 'text',
    'aria-label': 'Nama rutin',
    maxlength: '120',
    placeholder: 'Misalnya: baca 10 halaman',
    required: true,
  });
  const jam = el('input', { type: 'time', 'aria-label': 'Jam' });
  nama.value = lama?.nama || '';
  jam.value = lama?.jam || '';
  const ingat = window.urusAndroid?.ingatRutin(lama);
  const pilih = new Set(lama?.hari?.length ? lama.hari : URUT);
  const tombol = URUT.map(h =>
    el(
      'button',
      {
        type: 'button',
        'aria-pressed': String(pilih.has(h)),
        onclick: e => {
          if (pilih.has(h)) pilih.delete(h);
          else pilih.add(h);
          e.currentTarget.setAttribute('aria-pressed', String(pilih.has(h)));
        },
      },
      HARI[h],
    ),
  );
  const d = dialog(
    'tanya',
    el(
      'form',
      {
        onsubmit: e => {
          e.preventDefault();
          if (!nama.value.trim() || !pilih.size) return;
          d.close();
          const dasar = semua.get(id)?.isi || { mulai: hari < tgl() ? hari : tgl() };
          tulis(id || idBaru('r'), 'rutin', {
            ...dasar,
            nama: nama.value.trim(),
            jam: jam.value,
            hari: pilih.size === 7 ? [] : [...pilih].sort(),
            ...ingat?.nilai(),
          });
        },
      },
      el('h2', {}, lama ? 'Ubah rutin' : 'Rutin baru'),
      nama,
      el('label', { class: 'isian' }, 'Jam, boleh kosong', jam),
      el('div', { class: 'pilih-hari', role: 'group', 'aria-label': 'Hari' }, tombol),
      el(
        'button',
        {
          type: 'button',
          class: 'garis',
          onclick: () => {
            pilih.clear();
            [1, 2, 3, 4, 5].forEach(h => pilih.add(h));
            URUT.forEach((h, i) => tombol[i].setAttribute('aria-pressed', String(pilih.has(h))));
          },
        },
        'Hari kerja saja',
      ),
      ingat?.unsur ||
        el(
          'p',
          { class: 'redup' },
          'Jam hanya untuk mengurutkan. Urus Diri belum bisa membunyikan alarm, jadi untuk obat dan janji penting tetap pasang alarm HP.',
        ),
      el(
        'div',
        { class: 'tombol' },
        lama &&
          el(
            'button',
            {
              type: 'button',
              class: 'polos bahaya',
              onclick: async () => {
                d.close();
                if (
                  (await tanya(
                    `Berhenti dari “${lama.nama}”?`,
                    'Centang di hari-hari sebelumnya tetap tersimpan.',
                    'Berhentikan',
                  )) &&
                  semua.has(id)
                )
                  tulis(id, 'rutin', { ...semua.get(id).isi, arsip: tgl() });
              },
            },
            'Berhentikan',
          ),
        el('span', { class: 'sela' }),
        el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'),
        el('button', { class: 'utama' }, 'Simpan'),
      ),
    ),
  );
  if (!lama) nama.focus();
}

export function bukaHari(h, penuh = false) {
  tutupHari();
  terbuka = true;
  hari = h || tgl();
  $('#hari').hidden = false;
  $('#hari').scrollTop = 0;
  bukaCerita(hari, penuh);
  $('#h-tugas-baru').value = '';
  gambar();
}
export function tutupHari() {
  if (!terbuka) return;
  terbuka = false;
  tutupCerita();
  $('#hari').hidden = true;
}
const ke = h => {
  location.replace(h === tgl() ? '#/hari' : '#/hari/' + h);
};

export function siapkanHari() {
  const tugasBaru = el('input', {
    type: 'text',
    id: 'h-tugas-baru',
    placeholder: 'Tambah tugas',
    maxlength: '500',
    autocomplete: 'off',
    enterkeyhint: 'done',
    'aria-label': 'Tambah tugas',
  });
  const pilihTanggal = el('input', {
    type: 'date',
    'aria-label': 'Pilih tanggal',
    tabindex: '-1',
    onchange: e => e.target.value && ke(e.target.value),
  });
  siapkanCerita();
  $('#hari').append(
    el(
      'div',
      { class: 'hari-isi' },
      el(
        'header',
        { class: 'hari-kepala' },
        el(
          'button',
          {
            type: 'button',
            class: 'hari-judul',
            'aria-label': 'Pilih tanggal',
            onclick: () => {
              pilihTanggal.value = hari;
              try {
                pilihTanggal.showPicker();
              } catch {
                pilihTanggal.focus();
              }
            },
          },
          el('h1', { id: 'h-nama' }),
          el('span', { id: 'h-tanggal' }),
          pilihTanggal,
        ),
        el(
          'button',
          { type: 'button', class: 'ikon-btn hp buka-atur', 'aria-label': 'Pengaturan' },
          el('span', { class: 'ket' }),
          ikon('atur'),
          el('span', { class: 'titik' }),
        ),
        el(
          'nav',
          { class: 'hari-pindah', 'aria-label': 'Pindah hari' },
          el(
            'button',
            { type: 'button', id: 'h-lalu', onclick: () => ke(geser(hari, -1)) },
            ikon('kembali'),
            el('span'),
          ),
          el('button', { type: 'button', id: 'h-kini', onclick: () => ke(tgl()) }, 'Hari ini'),
          el(
            'button',
            { type: 'button', id: 'h-nanti', onclick: () => ke(geser(hari, 1)) },
            el('span'),
            ikon('lanjut'),
          ),
        ),
      ),
      el('div', { id: 'h-cerita-atas' }),
      el(
        'div',
        { class: 'tulis-baris' },
        el(
          'button',
          { type: 'button', class: 'tulis-cepat', id: 'baru-cepat', onclick: catatanBaru },
          ikon('tulis'),
          'Tulis catatan',
        ),
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'ke-kolam',
          id: 'ke-kolam',
          'aria-label': 'Kolam ide',
          title: 'Kolam ide',
          onclick: bukaKolam,
        },
        ikon('ide'),
      ),
      el('p', { class: 'niat', id: 'h-kecil', hidden: true }),
      el(
        'div',
        { id: 'h-bagian-catatan', class: 'terakhir' },
        el(
          'div',
          { class: 'judul-baris' },
          el('h2', {}, 'Catatan terakhir'),
          el('a', { class: 'polos', href: '#/catatan' }, 'Lihat semua'),
        ),
        el('div', { id: 'h-terakhir' }),
      ),
      el(
        'div',
        { class: 'aman', id: 'h-aman', hidden: true },
        el(
          'p',
          {},
          el('b', {}, 'Sudah tersimpan, tapi baru di perangkat ini.'),
          ' Kalau hilang atau rusak, tulisanmu ikut hilang. Dengan akun, ada salinannya dan bisa dibuka dari laptop atau HP lain.',
        ),
        el(
          'div',
          { class: 'tombol kiri' },
          el('a', { class: 'garis', href: '#/daftar' }, 'Buat akun'),
          el('a', { class: 'polos', href: '#/masuk' }, 'Masuk'),
        ),
      ),
      el(
        'div',
        { class: 'dua' },
        el(
          'div',
          {},
          el(
            'section',
            {},
            el('h2', {}, 'Tugas'),
            el('ul', { class: 'cek', id: 'h-tugas' }),
            el(
              'form',
              {
                class: 'tambah',
                onsubmit: e => {
                  e.preventDefault();
                  const teks = tugasBaru.value.trim();
                  if (!teks) return;
                  tugasBaru.value = '';
                  const id = idBaru('t');
                  tulis(id, 'tugas', { teks, tanggal: hari, selesai: null, dibuat: Date.now() });
                  kabar(
                    `Dicatat untuk ${namaPendek(hari) === 'Hari ini' ? 'hari ini' : panjang(dariTgl(hari))}.`,
                    'Atur jam',
                    () => semua.has(id) && ubahTugas(id),
                  );
                },
              },
              ikon('tambah'),
              tugasBaru,
            ),
            el('p', { class: 'redup', id: 'h-tanpa-alarm' }),
          ),
          el(
            'section',
            {},
            el(
              'div',
              { class: 'judul-baris' },
              el('h2', {}, 'Rutin'),
              el('button', { type: 'button', class: 'polos', onclick: () => ubahRutin() }, 'Tambah'),
            ),
            el('ul', { class: 'cek', id: 'h-rutin' }),
            el(
              'p',
              { class: 'redup', id: 'h-rutin-kosong' },
              'Hal yang ingin kamu lakukan berulang, misalnya olahraga atau baca buku.',
            ),
          ),
        ),
        el('div', { id: 'h-cerita-bawah' }),
      ),
    ),
  );
  saatStatus(() => {
    if (terbuka) gambar();
  });
  saatUbah(ids => {
    if (!terbuka) return;
    if (ids.includes(idHari(hari))) samakanCerita();
    gambar();
  });
  addEventListener('ubah-tampilan', gambar);
  let kini = tgl();
  // Lewat tengah malam selagi terbuka: pindah ke hari yang baru.
  const cek = () => {
    if (tgl() !== kini && !sedangCerita()) {
      const lama = kini;
      kini = tgl();
      if (terbuka && hari === lama) bukaHari();
    } else if (terbuka) gambarCerita();
  };
  // Lebar layar atau huruf yang baru selesai dimuat mengubah jumlah baris.
  addEventListener('resize', ukurCerita);
  document.fonts?.addEventListener('loadingdone', ukurCerita);
  setInterval(cek, 30_000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) simpanCerita();
    else cek();
  });
  addEventListener('pagehide', simpanCerita);
}

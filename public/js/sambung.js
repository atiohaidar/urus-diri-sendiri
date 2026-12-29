// Pengaturan "Sambungkan ke Claude": alamat sambungan, yang sedang tersambung, dan apa yang boleh dibaca.
// Semuanya disimpan dan ditegakkan di server (src/izin.js, src/mcp.js); layar ini hanya menampilkannya.
import * as simpanan from './simpan.js';
import { status, minta, kirimJson, jadwal } from './sinkron.js';
import { pilihRahasia } from './ai-atur.js';
import { pesanGalat } from './atur.js';
import { el, dialog, tanya, kabar, fmt } from './ui.js';

const ALAMAT = location.origin + '/api/mcp';
const tanggal = fmt({ day: 'numeric', month: 'short', year: 'numeric' });

const salin = () =>
  navigator.clipboard.writeText(ALAMAT).then(
    () => kabar('Alamat disalin.'),
    () => kabar('Tidak bisa menyalin. Tekan lama alamatnya untuk menyalin.'),
  );

function langkah() {
  return el(
    'ol',
    { class: 'langkah' },
    el(
      'li',
      {},
      el('b', {}, 'Salin alamat ini'),
      el('code', { class: 'alamat', id: 'sambung-alamat' }, ALAMAT),
      el(
        'div',
        { class: 'tombol kiri' },
        el('button', { type: 'button', class: 'utama', onclick: salin }, 'Salin alamat'),
      ),
    ),
    el(
      'li',
      {},
      el('b', {}, 'Tempel di Claude'),
      el(
        'p',
        {},
        'Buka Claude di browser. Di halaman Connectors, pilih Add, lalu Add custom connector. Tempel alamatnya, lalu pilih Connect.',
      ),
      el(
        'div',
        { class: 'tombol kiri' },
        el(
          'a',
          {
            class: 'garis',
            href: 'https://claude.ai/customize/connectors',
            target: '_blank',
            rel: 'noopener noreferrer',
          },
          'Buka Claude',
        ),
      ),
    ),
    el(
      'li',
      {},
      el('b', {}, 'Masuk dan izinkan'),
      el(
        'p',
        {},
        'Halaman Urus Diri akan terbuka. Masuk dengan akunmu, lalu ketuk Izinkan. Sesudah itu Claude di HP juga bisa memakainya.',
      ),
    ),
  );
}

export function bukaSambung() {
  const wadah = el('div', { class: 'aturan' });
  const d = dialog('lembaran', wadah);
  const kepala = el(
    'header',
    {},
    el('h1', {}, 'Sambungkan ke Claude'),
    el('button', { type: 'button', class: 'polos', onclick: () => d.close() }, 'Selesai'),
  );
  const guna = el(
    'p',
    {},
    'Dari obrolan di Claude, kamu bisa mencari dan membaca catatanmu, minta disimpan jadi catatan atau tugas baru, atau minta catatanmu diubah kalau kamu izinkan. Memakai langganan Claude yang sudah kamu punya.',
  );

  if (!simpanan.meta.akun || status.kode === 'masuk') {
    const ke = simpanan.meta.akun
      ? el('a', { class: 'utama', href: '#/masuk' }, 'Masuk lagi')
      : el('a', { class: 'utama', href: '#/daftar' }, 'Buat akun');
    wadah.replaceChildren(
      kepala,
      el('section', {}, guna, el('p', {}, 'Untuk ini perlu akun Urus Diri, karena Claude membacanya dari server.'), ke),
    );
    return;
  }

  wadah.replaceChildren(kepala, el('section', {}, guna, el('p', { class: 'redup', role: 'status' }, 'Sebentar…')));
  ambil(() => minta('/api/sambungan').then(r => r.json()));

  async function ambil(kerja) {
    try {
      const isi = await kerja();
      gambar(isi);
      return true;
    } catch (x) {
      jadwal(); // kalau sesinya habis, status di layar ikut diperbarui
      const pesan = pesanGalat(x);
      if (wadah.querySelector('#sambung-hari')) kabar(pesan);
      else
        wadah.replaceChildren(
          kepala,
          el(
            'section',
            {},
            guna,
            el('p', { class: 'galat', role: 'alert' }, pesan),
            el(
              'button',
              {
                type: 'button',
                class: 'garis',
                onclick: () => ambil(() => minta('/api/sambungan').then(r => r.json())),
              },
              'Coba lagi',
            ),
          ),
        );
      return false;
    }
  }

  function baris(x) {
    const putuskan = async () => {
      if (
        !(await tanya(
          `Putuskan ${x.nama}?`,
          'Langsung berlaku. Yang sudah pernah dibaca tetap ada di obrolanmu di sana.',
          'Putuskan',
          true,
        ))
      )
        return;
      if (await ambil(() => minta('/api/sambungan/' + x.id, { method: 'DELETE' }).then(r => r.json())))
        kabar('Sambungan diputus.');
    };
    return el(
      'li',
      {},
      el(
        'span',
        {},
        el('b', {}, x.nama),
        el(
          'small',
          {},
          `${x.situs}, sejak ${tanggal(new Date(x.dibuat))}. Terakhir dipakai ${tanggal(new Date(x.dipakai))}.`,
        ),
      ),
      el(
        'button',
        { type: 'button', class: 'garis', 'aria-label': `Putuskan ${x.nama}`, onclick: putuskan },
        'Putuskan',
      ),
    );
  }

  function gambar({ daftar, hari, ubah }) {
    const ada = daftar.length > 0;
    const sakelar = nama => async e => {
      const kotak = e.target;
      const mau = kotak.checked;
      kotak.disabled = true;
      if (await ambil(() => kirimJson('/api/sambungan', { [nama]: mau }))) {
        wadah.querySelector('#sambung-' + nama).focus();
      } else {
        kotak.checked = !mau;
        kotak.disabled = false;
      }
    };
    const tersambung =
      ada && el('section', {}, el('h2', {}, 'Sedang tersambung'), el('ul', { class: 'sambungan' }, daftar.map(baris)));
    const cara = el(
      'section',
      {},
      ada
        ? el('details', {}, el('summary', {}, 'Sambungkan yang lain'), langkah())
        : [el('h2', {}, 'Cara menyambungkan'), langkah()],
    );
    const boleh = el(
      'section',
      {},
      el('h2', {}, 'Yang boleh dibaca'),
      el(
        'p',
        {},
        'Catatan dan Kolam ide. Yang dibaca Claude ',
        el('b', {}, 'terkirim ke Anthropic'),
        ', perusahaan pembuatnya.',
      ),
      el(
        'label',
        { class: 'pilih' },
        el('input', { type: 'checkbox', id: 'sambung-hari', checked: hari, onchange: sakelar('hari') }),
        'Cerita harian, tugas, dan rutin juga boleh dibaca',
      ),
      el(
        'p',
        {},
        el('b', {}, 'Tidak pernah dibaca:'),
        ' catatan terkunci, isi Sampah, foto, dan yang ditandai “Jangan dibaca AI”.',
      ),
      el('button', { type: 'button', class: 'garis', onclick: pilihRahasia }, 'Pilih catatan yang rahasia'),
    );
    const mengubah = el(
      'section',
      {},
      el('h2', {}, 'Yang boleh diubah'),
      el(
        'label',
        { class: 'pilih' },
        el('input', { type: 'checkbox', id: 'sambung-ubah', checked: ubah, onchange: sakelar('ubah') }),
        'Catatan yang sudah ada boleh diubah',
      ),
      el(
        'p',
        {},
        'Berlaku untuk semua yang tersambung. Yang tidak boleh dibaca juga tidak bisa diubah. Claude tidak bisa menghapus catatan, atau mengubah tugas, rutin, dan cerita harian.',
      ),
    );
    wadah.replaceChildren(...[kepala, el('section', {}, guna), tersambung, cara, boleh, mengubah].filter(Boolean));
  }
}

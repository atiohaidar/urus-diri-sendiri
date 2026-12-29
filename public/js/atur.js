// Pengaturan: akun, tampilan, ekspor.
import { idFoto } from './riwayat.js';
import * as simpanan from './simpan.js';
import { status, saatStatus, keluar, amankan, kirimDulu, jadwal } from './sinkron.js';
import { bukaImpor } from './impor.js';
import { aiNyala, olehAi, ringkasAi, bukaAturAi } from './ai-atur.js';
import { bukaSambung } from './sambung.js';
import { caraCerita } from './cerita.js';
import { $, el, dialog, tanya, kabar, tgl, fmt } from './ui.js';

export const TEKS_STATUS = {
  lokal: () => 'Hanya di perangkat ini',
  jalan: () => 'Menyinkronkan…',
  beres: n => (n ? `${n} belum terkirim` : 'Tersinkron'),
  offline: n => (n ? `Offline, ${n} menunggu dikirim` : 'Offline, tetap bisa dipakai'),
  masuk: () => 'Perlu masuk lagi',
  gagal: n => (n ? `${n} belum terkirim, dicoba lagi` : 'Server bermasalah, dicoba lagi'),
};

const jam = fmt({ hour: '2-digit', minute: '2-digit' });
/** Penjelasan status yang bisa dijadikan pegangan, bukan hanya satu kata. */
function rinci() {
  const n = [...simpanan.semua.values()].filter(r => r.jenis === 'catatan').length;
  return (
    {
      jalan: 'Sedang mengirim ke server…',
      beres: status.belum
        ? `${status.belum} perubahan belum sampai di server.`
        : `Semua sudah ada di server, termasuk ${n} catatan. Dicek jam ${jam(new Date(status.saat || Date.now()))}.`,
      offline: status.belum
        ? `Sedang offline. ${status.belum} perubahan aman di perangkat ini dan dikirim sendiri begitu ada internet.`
        : 'Sedang offline. Semua tetap bisa dipakai.',
      masuk: 'Perlu masuk lagi supaya bisa mengirim ke server. Tulisan di perangkat ini tetap ada.',
    }[status.kode] || TEKS_STATUS[status.kode](status.belum)
  );
}

/** Kode pemulihan hanya ditampilkan sekali; server cuma menyimpan sidik jarinya. */
export function tampilKode(kode, email, judul, ganti) {
  const kabarServer = el('p', { role: 'status' });
  const lepas = saatStatus(() => {
    kabarServer.textContent = rinci();
  });
  const isi = `Kode pemulihan Urus Diri\nEmail: ${email}\nKode: ${kode}\n\nPakai kode ini kalau lupa kata sandi. Jangan diberikan ke siapa pun.\n`;
  const d = dialog('tanya', [
    el('h2', {}, judul),
    kabarServer,
    ganti && el('p', {}, el('b', {}, 'Ini kode baru. Kode yang lama tidak berlaku lagi, coret saja.')),
    el(
      'p',
      {},
      'Simpan kode ini di luar HP ini, misalnya ditulis di kertas. Kalau lupa kata sandi, hanya kode ini yang bisa membuka akunmu lagi.',
    ),
    el('code', { class: 'kode' }, kode),
    el(
      'div',
      { class: 'tombol' },
      el(
        'button',
        {
          type: 'button',
          class: 'garis',
          onclick: () =>
            navigator.clipboard.writeText(isi).then(
              () => kabar('Kode disalin.'),
              () => kabar('Tidak bisa menyalin. Tulis kodenya di kertas.'),
            ),
        },
        'Salin',
      ),
      el('button', { type: 'button', class: 'utama', onclick: () => d.close() }, 'Sudah saya simpan'),
    ),
  ]);
  d.addEventListener('close', lepas);
}
export const bidangSandi = (teks, jenis) => {
  const i = el('input', {
    type: 'password',
    autocomplete: jenis,
    placeholder: teks,
    'aria-label': teks,
    required: true,
  });
  const b = el(
    'button',
    {
      type: 'button',
      class: 'polos',
      onclick: () => {
        const buka = i.type === 'password';
        i.type = buka ? 'text' : 'password';
        b.textContent = buka ? 'Tutup' : 'Lihat';
        i.focus();
      },
    },
    'Lihat',
  );
  return { i, wadah: el('div', { class: 'sandi' }, i, b) };
};
export const pesanGalat = x =>
  x.name === 'TypeError' || x.name === 'TimeoutError'
    ? 'Server tidak terjangkau. Cek internet lalu coba lagi.'
    : x.message;

/** Ganti kata sandi, atau minta kode pemulihan baru. */
function bukaAman(ganti) {
  const lama = bidangSandi('Kata sandi sekarang', 'current-password');
  const baru = bidangSandi('Kata sandi baru, minimal 8 huruf', 'new-password');
  const galat = el('p', { class: 'galat', role: 'alert', hidden: true });
  const kirim = el('button', { class: 'utama' }, ganti ? 'Ganti' : 'Buat kode');
  const d = dialog(
    'tanya',
    el(
      'form',
      {
        onsubmit: async e => {
          e.preventDefault();
          kirim.disabled = true;
          galat.hidden = true;
          try {
            const kode = await amankan(lama.i.value, ganti ? baru.i.value : undefined);
            d.close();
            if (kode) tampilKode(kode, simpanan.meta.akun.email, 'Kode pemulihan baru', true);
            else kabar('Kata sandi diganti. Perangkat lain dan sambungan ke Claude perlu masuk lagi.');
          } catch (x) {
            galat.textContent = pesanGalat(x);
            galat.hidden = false;
          } finally {
            kirim.disabled = false;
          }
        },
      },
      el('h2', {}, ganti ? 'Ganti kata sandi' : 'Kode pemulihan baru'),
      !ganti && el('p', {}, 'Kode yang lama tidak berlaku lagi.'),
      lama.wadah,
      ganti && baru.wadah,
      galat,
      el(
        'div',
        { class: 'tombol' },
        el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'),
        kirim,
      ),
    ),
  );
}

export function bukaAturan() {
  const isi = el('div', { class: 'aturan' });
  const lembar = dialog('lembaran', isi);
  const ket = el('span', { role: 'status' });
  lembar.addEventListener(
    'close',
    saatStatus(() => {
      ket.textContent = simpanan.meta.akun ? rinci() : '';
    }),
  );
  gambar();
  function gambar() {
    const akun = simpanan.meta.akun;
    const perlu = !akun || status.kode === 'masuk';
    isi.replaceChildren(
      el(
        'header',
        {},
        el('h1', {}, 'Pengaturan'),
        el('button', { type: 'button', class: 'polos', onclick: () => lembar.close() }, 'Selesai'),
      ),
      el(
        'section',
        {},
        el('h2', {}, 'Akun'),
        akun && el('p', {}, el('b', {}, akun.email), el('br'), ket),
        akun &&
          !perlu &&
          el(
            'p',
            {},
            'Untuk membukanya di laptop atau HP lain, buka ',
            el('b', {}, location.host),
            ' lalu masuk dengan email yang sama.',
          ),
        akun &&
          simpanan.meta.titip > 0 &&
          el(
            'p',
            {},
            `${simpanan.meta.titip} tulisan yang dibuat tanpa akun disimpan terpisah di perangkat ini, dan muncul lagi setelah kamu keluar. `,
            el(
              'button',
              {
                type: 'button',
                class: 'polos',
                onclick: async e => {
                  e.currentTarget.disabled = true;
                  await simpanan.bawaTitipan();
                  jadwal();
                  gambar();
                  kabar('Sudah dibawa ke akun ini.');
                },
              },
              'Bawa ke akun ini',
            ),
          ),
        !akun && el('p', {}, 'Belum masuk. Tulisanmu hanya ada di perangkat ini.'),
        perlu &&
          el(
            'div',
            { class: 'tombol kiri' },
            el('a', { class: 'utama', href: '#/masuk' }, akun ? 'Masuk lagi' : 'Masuk'),
            !akun && el('a', { class: 'garis', href: '#/daftar' }, 'Buat akun'),
          ),
        el(
          'div',
          { class: 'tombol kiri' },
          akun &&
            !perlu &&
            el('button', { type: 'button', class: 'garis', onclick: () => bukaAman(true) }, 'Ganti kata sandi'),
          akun &&
            !perlu &&
            el('button', { type: 'button', class: 'garis', onclick: () => bukaAman(false) }, 'Kode pemulihan'),
          akun &&
            el(
              'button',
              {
                type: 'button',
                class: 'garis',
                onclick: async e => {
                  const t = e.currentTarget;
                  t.disabled = true;
                  const n = await kirimDulu();
                  const nanti = simpanan.meta.titip
                    ? ` ${simpanan.meta.titip} tulisan tanpa akun yang disimpan terpisah akan muncul lagi.`
                    : '';
                  t.disabled = false;
                  if (
                    !(await tanya(
                      'Keluar dari akun?',
                      n
                        ? `${n} perubahan BELUM terkirim ke server dan akan hilang. ${status.kode === 'masuk' ? 'Masuk lagi dulu' : 'Sambungkan internet dulu'} kalau masih dibutuhkan.`
                        : 'Catatan akun ini dibersihkan dari perangkat ini. Salinannya aman di server.' +
                            (aiNyala() ? ' Kunci API untuk AI juga dihapus.' : '') +
                            nanti,
                      n ? 'Tetap keluar' : 'Keluar',
                      n > 0,
                    ))
                  )
                    return;
                  await keluar();
                  location.href = '/';
                },
              },
              'Keluar',
            ),
        ),
      ),
      el(
        'section',
        {},
        el('h2', {}, 'Tampilan'),
        el(
          'div',
          { class: 'tiga', role: 'group', 'aria-label': 'Tema' },
          [
            ['sistem', 'Ikut perangkat'],
            ['terang', 'Terang'],
            ['gelap', 'Gelap'],
          ].map(([k, t]) =>
            el(
              'button',
              {
                type: 'button',
                'aria-pressed': String((localStorage.tema || 'sistem') === k),
                onclick: () => {
                  window.pasangTema(k);
                  gambar();
                },
              },
              t,
            ),
          ),
        ),
        el('h3', { id: 'atur-cerita' }, 'Cerita harian di malam hari'),
        el(
          'div',
          { class: 'tiga', role: 'group', 'aria-labelledby': 'atur-cerita' },
          [
            ['atas', 'Di Hari ini'],
            ['penuh', 'Layar penuh'],
            ['sembunyi', 'Sembunyi'],
          ].map(([k, t]) =>
            el(
              'button',
              {
                type: 'button',
                'aria-pressed': String(caraCerita() === k),
                onclick: () => {
                  localStorage.cerita = k;
                  dispatchEvent(new Event('ubah-tampilan'));
                  gambar();
                },
              },
              t,
            ),
          ),
        ),
        el(
          'p',
          { class: 'redup' },
          {
            atas: 'Pertanyaannya ada di atas halaman Hari ini sejak jam 5 sore.',
            penuh: 'Muncul satu layar penuh, sekali semalam, saat aplikasi dibuka sesudah jam 5 sore.',
            sembunyi: 'Tidak ditanya. Cerita lamamu tetap ada di Diary, di halaman Catatan.',
          }[caraCerita()],
        ),
      ),
      ...(window.urusAndroid?.aturan() || []),
      el(
        'section',
        {},
        el('h2', {}, 'AI'),
        el(
          'p',
          {},
          aiNyala()
            ? `Menyala, memakai ${ringkasAi()}.`
            : 'Mati. Kalau dinyalakan, kamu bisa bertanya tentang isi catatanmu dan minta tulisan dirapikan. Tidak wajib.',
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'garis',
            id: 'atur-ai',
            onclick: () =>
              bukaAturAi(() => {
                if (lembar.open) gambar();
              }),
          },
          aiNyala() ? 'Atur AI' : 'Siapkan AI',
        ),
      ),
      el(
        'section',
        {},
        el('h2', {}, 'Sambungkan ke Claude'),
        el(
          'p',
          {},
          'Pakai catatanmu dari aplikasi Claude: mencari, membaca, menambah, dan mengubah kalau kamu izinkan. Tidak wajib.',
        ),
        el('button', { type: 'button', class: 'garis', id: 'atur-sambung', onclick: bukaSambung }, 'Atur sambungan'),
      ),
      el(
        'section',
        {},
        el('h2', {}, 'Tulisanmu disimpan di mana'),
        el(
          'ul',
          { class: 'poin' },
          el('li', {}, 'Selalu di perangkat ini. Kalau punya akun, salinannya juga ada di server aplikasi ini.'),
          el(
            'li',
            {},
            aiNyala()
              ? `Tidak ada iklan. Karena AI menyala, bagian catatan yang dibutuhkan dikirim ke ${olehAi()} setiap kali kamu bertanya atau merapikan tulisan. Kalau kamu menyambungkan Claude, catatan yang dibacanya juga terkirim. Selain itu, tidak ada yang dikirim ke layanan lain.`
              : 'Tidak ada iklan, dan isinya tidak dikirim ke layanan lain. Itu hanya berubah kalau kamu sendiri menyalakan AI atau menyambungkan Claude.',
          ),
          el(
            'li',
            {},
            'Tanpa akun, siapa pun yang memegang perangkat ini bisa membacanya, seperti buku catatan. Di server, orang lain butuh kata sandi atau kode pemulihanmu. Pengelola server secara teknis masih bisa, kecuali catatan yang kamu kunci.',
          ),
          el('li', {}, 'Yang rahasia bisa dikunci dari menu ⋯ di catatannya.'),
          el('li', {}, 'Bisa kamu ambil semua kapan saja lewat “Unduh cadangan” di bawah.'),
        ),
      ),
      el(
        'section',
        {},
        el('h2', {}, 'Pindahan'),
        el('p', {}, 'Bawa catatan dari iCloud, file .txt, atau cadangan Urus Diri.'),
        el(
          'div',
          { class: 'tombol kiri' },
          el(
            'button',
            {
              type: 'button',
              class: 'garis',
              onclick: () => {
                lembar.close();
                bukaImpor();
              },
            },
            'Masukkan catatan',
          ),
          el('button', { type: 'button', class: 'garis', onclick: ekspor }, 'Unduh cadangan'),
        ),
      ),
    );
  }
}

// ---------- ekspor ----------
const keB64 = b =>
  new Promise(ok => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.readAsDataURL(b);
  });

async function ekspor() {
  const rekaman = [...simpanan.semua.values()].map(({ id, jenis, isi }) => ({ id, jenis, isi }));
  const foto = {};
  for (const r of rekaman)
    for (const i of [
      ...[...(r.isi.teks || '').matchAll(/^!\[\]\(foto:([\w-]+)\)$/gm)].map(m => m[1]),
      ...idFoto(r.isi),
    ]) {
      const b = await simpanan.bacaFoto(i);
      if (b) foto[i] = await keB64(b);
    }
  const berkas = new Blob([JSON.stringify({ aplikasi: 'urus-diri', versi: 2, rekaman, foto })], {
    type: 'application/json',
  });
  const nama = `urus-diri-${tgl()}.json`;
  if (window.urusAndroid) return window.urusAndroid.simpanBerkas(berkas, nama);
  const u = URL.createObjectURL(berkas);
  el('a', { href: u, download: nama }).click();
  setTimeout(() => URL.revokeObjectURL(u), 60_000);
}

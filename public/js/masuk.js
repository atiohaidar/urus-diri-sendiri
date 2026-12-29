// Halaman masuk, buat akun, dan lupa kata sandi. Sengaja terpisah dari Pengaturan supaya hanya ada satu urusan di layar.
import * as simpanan from './simpan.js';
import { status, masuk } from './sinkron.js';
import { bidangSandi, tampilKode, pesanGalat } from './atur.js';
import { $, el, ikon, dialog, kabar } from './ui.js';

const ISI = {
  masuk: { judul: 'Masuk', ket: 'Buka catatanmu di perangkat ini.', tombol: 'Masuk', sandi: 'Kata sandi' },
  daftar: {
    judul: 'Buat akun',
    ket: 'Catatanmu jadi punya salinan, dan bisa dibuka di HP dan laptop.',
    tombol: 'Buat akun',
    sandi: 'Buat kata sandi',
  },
  pulih: {
    judul: 'Lupa kata sandi',
    ket: 'Pakai kode yang dulu kamu simpan saat membuat akun, lalu buat kata sandi baru.',
    tombol: 'Pasang kata sandi baru',
    sandi: 'Kata sandi baru',
  },
};

/** Perangkat bisa dipakai bergantian, jadi tulisan tanpa akun tidak dibawa masuk diam-diam. */
const tanyaBawa = (n, email) =>
  new Promise(ok => {
    let mau;
    const pilih = x => () => {
      mau = x;
      d.close();
    };
    const d = dialog('tanya', [
      el('h2', {}, `Ada ${n} tulisan di perangkat ini`),
      el(
        'p',
        {},
        'Dibuat tanpa akun. Kalau punyamu, bawa ke ',
        el('b', {}, email),
        '. Semuanya digabung, tidak ada yang tertimpa.',
      ),
      el('p', {}, 'Kalau punya orang lain, simpan terpisah. Nanti muncul lagi setelah akun ini keluar.'),
      el(
        'div',
        { class: 'tombol tegak' },
        el('button', { type: 'button', class: 'utama', onclick: pilih('bawa') }, 'Punyaku, bawa ke akun'),
        el('button', { type: 'button', class: 'garis', onclick: pilih('pisah') }, 'Simpan terpisah'),
        el('button', { type: 'button', class: 'polos', onclick: pilih() }, 'Batal masuk'),
      ),
    ]);
    d.addEventListener('close', () => ok(mau));
  });

export const tutupMasuk = () => $('#masuk').replaceChildren();

/** `pulang` adalah alamat halaman yang tadi dibuka; ke sanalah kembali setelah selesai. */
export function bukaMasuk(cara, pulang) {
  const akun = simpanan.meta.akun;
  if (akun && status.kode !== 'masuk') return location.replace(pulang);
  const id = (nama, i) => {
    i.id = 'm-' + nama;
    return i;
  };
  const email = id(
    'email',
    el('input', {
      type: 'email',
      autocomplete: 'username',
      inputmode: 'email',
      autocapitalize: 'off',
      required: true,
    }),
  );
  const { i: sandi, wadah } = bidangSandi('Kata sandi', 'current-password');
  id('sandi', sandi);
  sandi.placeholder = '';
  const kode = id('kode', el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters' }));
  if (akun) {
    email.value = akun.email;
    email.readOnly = true;
  }
  const label = (untuk, teks) => el('label', { for: untuk }, teks);
  const bidang = (...x) => el('div', { class: 'bidang' }, ...x);
  const judul = el('h1');
  const ket = el('p');
  const labelSandi = label('m-sandi');
  const syarat = el('p', { class: 'kecil' }, 'Minimal 8 huruf atau angka.');
  const bidangKode = bidang(label('m-kode', 'Kode pemulihan'), kode);
  const galat = el('p', { class: 'galat', role: 'alert', hidden: true });
  const kirim = el('button', { class: 'utama' });
  const pilihan = el(
    'div',
    { class: 'dua-pilihan', role: 'group', 'aria-label': 'Masuk atau buat akun' },
    ['masuk', 'daftar'].map(c =>
      el('button', { type: 'button', 'data-cara': c, onclick: () => pakai(c) }, ISI[c].judul),
    ),
  );
  const lupa = el('button', { type: 'button', class: 'polos', onclick: () => pakai('pulih') }, 'Lupa kata sandi');
  const batal = el('button', { type: 'button', class: 'polos', onclick: () => pakai('masuk') }, 'Kembali ke Masuk');
  const kaki = el(
    'p',
    { class: 'kecil catatan-kaki' },
    'Akun tidak wajib. Tanpa akun, catatan tetap tersimpan di perangkat ini. Emailmu hanya untuk masuk, tidak dikirimi apa-apa.',
  );
  function pakai(c) {
    cara = c;
    const x = ISI[c];
    judul.textContent = akun && c === 'masuk' ? 'Masuk lagi' : x.judul;
    ket.textContent =
      akun && c === 'masuk'
        ? 'Tulisan di perangkat ini tetap ada. Masuk lagi supaya bisa tersambung ke server.'
        : x.ket;
    labelSandi.textContent = x.sandi;
    kirim.textContent = x.tombol;
    sandi.autocomplete = c === 'masuk' ? 'current-password' : 'new-password';
    sandi.setAttribute('aria-label', x.sandi);
    syarat.hidden = c === 'masuk';
    bidangKode.hidden = batal.hidden = c !== 'pulih';
    kode.required = c === 'pulih';
    lupa.hidden = c !== 'masuk';
    galat.hidden = true;
    pilihan.hidden = !!akun || c === 'pulih';
    kaki.hidden = !!akun || c === 'pulih';
    pilihan.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cara === c)));
  }
  pakai(cara);
  $('#masuk').replaceChildren(
    el(
      'div',
      { class: 'masuk-isi' },
      el('a', { class: 'kembali', href: pulang }, ikon('kembali'), 'Kembali'),
      pilihan,
      el('header', {}, judul, ket),
      el(
        'form',
        {
          class: 'akun',
          onsubmit: async e => {
            e.preventDefault();
            const teks = kirim.textContent;
            kirim.disabled = true;
            kirim.textContent = 'Sebentar…';
            galat.hidden = true;
            try {
              const k = await masuk(cara, email.value, sandi.value, kode.value || undefined, tanyaBawa);
              const surat = email.value.trim();
              const dari = cara;
              // Pindah halaman menutup semua dialog, jadi kodenya baru ditampilkan sesudah sampai.
              addEventListener(
                'hashchange',
                () => {
                  if (k)
                    tampilKode(
                      k,
                      surat,
                      dari === 'daftar' ? 'Akunmu sudah jadi' : 'Kata sandi sudah diganti',
                      dari !== 'daftar',
                    );
                  else kabar('Berhasil masuk. Catatan sedang disinkronkan.');
                },
                { once: true },
              );
              location.replace(pulang);
            } catch (x) {
              galat.textContent = pesanGalat(x);
              galat.hidden = false;
            } finally {
              kirim.disabled = false;
              kirim.textContent = teks;
            }
          },
        },
        bidang(label('m-email', 'Email'), email),
        bidangKode,
        bidang(labelSandi, wadah, syarat),
        galat,
        kirim,
        lupa,
        batal,
      ),
      kaki,
    ),
  );
  if (matchMedia('(min-width: 860px)').matches) (akun ? sandi : email).focus();
}

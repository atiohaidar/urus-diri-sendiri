import { muat, semua, tulis } from './simpan.js';
import { mulai, saatStatus } from './sinkron.js';
import * as catatan from './catatan.js';
import { siapkanHari, bukaHari, tutupHari } from './hari.js';
import { perluPenuh } from './cerita.js';
import { bukaAturan, TEKS_STATUS } from './atur.js';
import { bukaMasuk, tutupMasuk } from './masuk.js';
import { muatAi } from './ai-atur.js';
import { iniKolam } from './gelembung.js';
import { siapkanCorat, bukaCorat, tutupCorat, ambilTitipan } from './corat.js';
import { siapkanTanya, bukaTanya, tutupTanya } from './tanya.js';
import { siapkanPeta, bukaPeta, tutupPeta } from './peta.js';
import { $, el, kabar } from './ui.js';

const lebar = matchMedia('(min-width: 860px)');

let asal = '#/hari'; // halaman sebelum membuka catatan, tujuan tombol kembali
let lalu = '';
let dariCorat = null;
let dariKolam = null; // catatan yang dibuka dari corat-coret kembali ke corat-coretnya
function rute() {
  const [, bagian, id] = location.hash.split('/');
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  if (bagian === 'masuk' || bagian === 'daftar') {
    document.body.dataset.layar = 'masuk';
    tutupHari();
    tutupTanya();
    tutupCorat();
    tutupPeta();
    catatan.bukaCatatan(null);
    return bukaMasuk(bagian, asal);
  }
  tutupMasuk();
  const layar =
    ['tanya', 'tag'].includes(bagian) || (bagian === 'corat' && id)
      ? bagian
      : bagian !== 'catatan'
        ? 'hari'
        : id
          ? 'catatan'
          : 'daftar';
  document.body.dataset.layar = layar;
  if (layar !== 'tanya') tutupTanya();
  if (layar !== 'corat') tutupCorat();
  if (layar !== 'tag') tutupPeta();
  if (layar === 'corat') {
    tutupHari();
    catatan.bukaCatatan(null);
    bukaCorat(id);
  } else if (layar === 'tanya') {
    tutupHari();
    catatan.bukaCatatan(null);
    bukaTanya();
  } else if (layar === 'tag') {
    tutupHari();
    catatan.bukaCatatan(null);
    bukaPeta();
  } else if (layar === 'hari') {
    catatan.bukaCatatan(null);
    bukaHari(/^\d{4}-\d\d-\d\d$/.test(id || '') ? id : undefined, bagian === 'cerita');
  } else {
    tutupHari();
    catatan.bukaCatatan(id || null);
  }
  if (layar !== 'catatan' && layar !== 'corat')
    asal =
      layar === 'hari'
        ? bagian === 'cerita'
          ? '#/hari'
          : location.hash || '#/hari'
        : layar === 'tanya'
          ? '#/tanya'
          : layar === 'tag'
            ? '#/tag'
            : '#/catatan';
  if (layar !== 'catatan') dariCorat = null;
  else if (lalu.startsWith('#/corat/')) dariCorat = lalu.endsWith('/' + id) ? null : lalu;
  // Topik yang dimulai dari Kolam ide kembali ke sana, juga sesudah mampir ke salah satu catatannya.
  if (layar === 'corat' && !iniKolam(id)) {
    if (iniKolam(lalu.split('/')[2])) dariKolam = lalu;
    else if (!lalu.startsWith('#/catatan/')) dariKolam = null;
  } else if (layar !== 'catatan') dariKolam = null;
  lalu = location.hash;
  const namaAsal =
    asal === '#/catatan' ? 'Catatan' : asal === '#/tanya' ? 'Tanya' : asal === '#/tag' ? 'Peta tag' : 'Hari ini';
  const balik = (k, ke, nama) => {
    $(k).href = ke || asal;
    $(k + ' span').textContent = ke ? nama : namaAsal;
  };
  balik('#kembali', dariCorat, iniKolam(dariCorat?.split('/')[2]) ? 'Kolam ide' : 'Corat-coret');
  balik('#ct-kembali', dariKolam, 'Kolam ide');
  document
    .querySelectorAll('[data-ke]')
    .forEach(a =>
      a.dataset.ke === (layar === 'hari' || layar === 'tanya' ? layar : 'catatan')
        ? a.setAttribute('aria-current', 'page')
        : a.removeAttribute('aria-current'),
    );
  catatan.gambarDaftar();
}

async function sapa() {
  try {
    if (localStorage.sudahSapa) return;
    localStorage.sudahSapa = '1';
  } catch {
    return;
  }
  if (semua.size) return;
  const kini = Date.now();
  await tulis('c-selamat-datang', 'catatan', {
    dibuat: kini,
    diubah: kini,
    teks: 'Contoh catatan\nIni contoh, boleh diubah atau dibuang. Baris paling atas otomatis jadi judul.\n\n- [x] Buka Urus Diri\n- [ ] Ketuk kotak ini untuk mencentang\n- [ ] Ketuk “Tulis” untuk membuat catatanmu sendiri\n\nTidak ada tombol simpan. Semua yang kamu ketik langsung tersimpan, juga saat tidak ada internet.',
  });
}

function pasangPekerja() {
  if (!('serviceWorker' in navigator)) return;
  const adaLama = !!navigator.serviceWorker.controller;
  navigator.serviceWorker
    .register('/sw.js')
    .then(r => {
      const tawarkan = w => {
        if (w && adaLama) kabar('Versi baru sudah siap.', 'Muat ulang', () => w.postMessage('pakai'));
      };
      tawarkan(r.waiting);
      r.addEventListener('updatefound', () => {
        const w = r.installing;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed') tawarkan(w);
        });
      });
      let diperiksa = Date.now(); // mendaftar di atas sudah sekalian memeriksa
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || Math.abs(Date.now() - diperiksa) < 3600_000) return;
        diperiksa = Date.now();
        r.update().catch(() => {});
      });
    })
    .catch(() => {});
  if (adaLama)
    navigator.serviceWorker.addEventListener('controllerchange', async () => {
      await catatan.simpanSekarang();
      location.reload();
    });
}

async function jalankan() {
  try {
    await muat();
  } catch (e) {
    console.error(e);
    document.body.replaceChildren(
      el(
        'div',
        { class: 'macet' },
        el('h1', {}, 'Penyimpanan tidak bisa dibuka'),
        el(
          'p',
          {},
          'Browser ini menolak menyimpan data, biasanya karena mode penyamaran atau penyimpanan penuh. Catatan tidak akan aman, jadi aplikasi dihentikan dulu.',
        ),
        el('button', { class: 'utama', onclick: () => location.reload() }, 'Coba lagi'),
      ),
    );
    return;
  }
  await sapa();
  catatan.siapkan();
  siapkanHari();
  siapkanTanya();
  siapkanCorat();
  siapkanPeta();
  await muatAi().catch(console.error);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) muatAi().catch(() => {});
  }); // mungkin diubah di tab lain
  addEventListener('hashchange', rute);
  const ajakCerita = () => {
    if (!document.hidden && perluPenuh()) {
      history.replaceState(null, '', '#/cerita');
      return true;
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (ajakCerita()) rute();
  });
  ajakCerita();
  rute();
  ambilTitipan().catch(console.error);
  saatStatus(({ kode, belum }) => {
    $('#status-teks').textContent = TEKS_STATUS[kode](belum);
    document.body.dataset.sinkron = kode;
    document.querySelectorAll('.ket').forEach(k => {
      k.textContent = { offline: 'Offline', masuk: 'Masuk lagi', gagal: 'Belum terkirim' }[kode] || '';
    });
    document
      .querySelectorAll('.buka-atur')
      .forEach(b => b.setAttribute('aria-label', 'Pengaturan. ' + TEKS_STATUS[kode](belum)));
  });
  $('#status').addEventListener('click', () => bukaAturan());
  document.querySelectorAll('.buka-atur').forEach(b => b.addEventListener('click', () => bukaAturan()));
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (document.body.dataset.layar !== 'daftar') location.hash = '#/catatan';
      setTimeout(() => $('#cari').select());
    }
    if (e.altKey && e.code === 'KeyN') {
      e.preventDefault();
      catatan.catatanBaru();
    }
  });
  // iPhone tidak mengecilkan halaman saat papan ketik muncul; samakan tingginya sendiri.
  const vv = window.visualViewport;
  if (vv) {
    const f = () => {
      if (!window.AndroidUrusDiri) document.documentElement.style.setProperty('--tinggi', vv.height + 'px');
      document.body.toggleAttribute(
        'data-ketik',
        innerHeight - vv.height > 150 ||
          (screen.height - vv.height > 400 && document.activeElement === $('#editor') && innerWidth < 860),
      );
      if (vv.offsetTop) scrollTo(0, 0);
    };
    vv.addEventListener('resize', f);
    f();
  }
  if (window.AndroidUrusDiri) await import('./android.js').then(a => a.pasang()).catch(console.error); // hanya di aplikasi Android
  window.sudahJalan = true; // dibaca lama.js
  mulai();
  pasangPekerja();
  navigator.storage?.persist?.().catch(() => {});
  // Huruf dimuat belakangan supaya tidak menahan tampilan; tanpa internet, huruf bawaan yang dipakai.
  document.head.append(
    el('link', {
      rel: 'stylesheet',
      href: 'https://fonts.googleapis.com/css2?family=Nunito:wght@700;800&family=Inter:wght@400;500;600;700&display=swap',
    }),
  );
  if (location.hash === '#/baru') {
    history.replaceState(null, '', '#/catatan');
    catatan.catatanBaru();
  }
}
jalankan();

// Hanya dimuat di dalam aplikasi Android (lihat utama.js). Browser biasa tidak pernah menjalankan berkas ini.
// Pasangannya: android/app/src/main/kotlin/.../Jembatan.kt
import * as simpanan from './simpan.js';
import { status, saatStatus, pengait } from './sinkron.js';
import { kanon } from './gabung.js';
import { terjawab, bermomen, caraCerita, semuaPilihan, jawabDariKabar } from './cerita.js';
import { geser } from './tanggal.js';
import { $, el, kabar, tgl, fmt } from './ui.js';

const jembatan = window.AndroidUrusDiri;
const menunggu = new Map();
let nomor = 0;
/** Minta sesuatu ke aplikasi. Kalau tidak dijawab, jangan sampai layar menunggu selamanya. */
function minta(aksi, isi = {}, batas = 25_000) {
  return new Promise((ok, gagal) => {
    const no = ++nomor;
    const w =
      batas &&
      setTimeout(() => {
        menunggu.delete(no);
        gagal(new Error('Belum berhasil. Coba lagi.'));
      }, batas);
    menunggu.set(no, { ok, gagal, w });
    jembatan.postMessage(JSON.stringify({ ...isi, no, aksi }));
  });
}
jembatan.onmessage = ({ data }) => {
  const p = JSON.parse(data);
  const m = menunggu.get(p.no);
  if (p.kabar) return { kembali, buka, titipan: () => serahkan() }[p.kabar]?.();
  if (!m) return;
  menunggu.delete(p.no);
  clearTimeout(m.w);
  if ('galat' in p) m.gagal(new Error(p.galat));
  else m.ok(p.hasil);
};

// ---------- yang biasanya dikerjakan browser ----------
/** Tombol kembali HP: tutup dialog dulu, sisanya diserahkan ke riwayat halaman. */
function kembali() {
  const d = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (d) d.close();
  minta('kembali', { ya: !!d });
}
async function buka(ke) {
  ke ||= await minta('tujuan');
  if (!ke) return;
  if (ke.startsWith('catatan/')) {
    await serahkan();
    location.hash = '#/' + ke;
    return;
  }
  location.hash = ke === 'cekin' ? '#/cerita' : '#/hari';
}
/** Baris status HP disamakan dengan warna halaman. */
let warnaLalu;
function warna() {
  const c = getComputedStyle(document.documentElement);
  const ambil = n => c.getPropertyValue(n).trim();
  const naskah = document.body.dataset.layar === 'catatan';
  const w = {
    atas: ambil(naskah ? '--surface' : '--bg'),
    bawah: ambil(document.body.dataset.layar === 'masuk' ? '--bg' : '--surface'),
  };
  if (warnaLalu === w.atas + w.bawah) return;
  warnaLalu = w.atas + w.bawah;
  minta('warna', w);
}
/**
 * Bicara jadi teks, untuk halaman web: `const teks = await window.urusDiriSuara()`. Kosong kalau batal, ditolak kalau tidak bisa.
 * Kalau halaman ini mati sebelum sempat menyimpannya, ucapannya muncul sebagai catatan. Jadi simpan begitu teksnya diterima.
 */
window.urusDiriSuara = async () => {
  const h = await minta('suara', {}, 0);
  if (!h) return '';
  setTimeout(() => minta('suaraSampai', { id: h.id }), 3000);
  return h.teks;
};
navigator.share ||= ({ text }) => minta('bagikan', { teks: text });

// ---------- titipan dan sinkron di belakang layar ----------
let antre = Promise.resolve();
let dititip = true;
const dariB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

/** Ambil yang ditarik dan dicatat selagi layar ini tertutup. Penggabungannya tetap lewat jalur sinkron yang biasa. */
const serahkan = () =>
  (antre = antre
    .then(async () => {
      const kiriman = await minta('ambil');
      const beres = [];
      for (const h of kiriman.tarikan) {
        const r = JSON.parse(h.isi);
        if (!simpanan.meta.akun || h.sejak > simpanan.meta.sampai || r.sampai <= simpanan.meta.sampai) continue;
        await simpanan.terima(r.data, simpanan.meta.akun.id, r.sampai);
      }
      for (const t of kiriman.titipan) {
        for (const f of t.foto)
          if (!(await simpanan.bacaFoto(f))) {
            const b = await minta('foto', { id: f });
            if (b) await simpanan.simpanFoto(f, new Blob([dariB64(b)], { type: 'image/webp' }), !t.tiba);
          }
        // `tiba`: server sudah punya dan salinannya ada di tarikan. Kalau sesudah itu dihapus di laptop, jangan dihidupkan lagi.
        if (!t.tiba && !simpanan.semua.has(t.id)) {
          const isi = { teks: t.teks, dibuat: t.waktu, diubah: t.waktu, ...(t.suara && { suara: 1 }) };
          // Sudah di server: pasang sebagai salinannya, supaya suntingan atau penghapusan dari perangkat lain tetap berlaku.
          if (t.terkirim && simpanan.meta.akun)
            await simpanan.terima([{ id: t.id, jenis: 'catatan', isi: kanon(isi), rev: 1 }], simpanan.meta.akun.id);
          else {
            await simpanan.tulis(t.id, 'catatan', isi);
            await simpanan.mungkinTerkirim(t.id, isi, t.id.slice(-7));
          }
        }
        beres.push(t.id);
      }
      for (const c of kiriman.centang) {
        const id = 'hari-' + c.tanggal;
        const isi = simpanan.semua.get(id)?.isi || {};
        const r = simpanan.semua.get(c.rutin);
        if (r?.jenis === 'tugas') {
          if (!r.isi.selesai) await simpanan.tulis(c.rutin, 'tugas', { ...r.isi, selesai: c.tanggal });
        } else if (r && !isi.cek?.[c.rutin])
          await simpanan.tulis(id, 'hari', { ...isi, cek: { ...isi.cek, [c.rutin]: 1 } });
      }
      const jawaban = kiriman.jawaban || []; // aplikasi versi lama belum mengirimnya
      for (const j of jawaban) await jawabDariKabar(j);
      // Baru dibuang dari titipan setelah semuanya benar-benar tersimpan di sini.
      if (beres.length || kiriman.centang.length || jawaban.length)
        await minta('diambil', { titipan: beres, centang: kiriman.centang.length, jawaban: jawaban.length });
    })
    .catch(e => console.warn('Titipan belum terambil:', e)));

pengait.sebelum = async () => {
  await antre;
  if (dititip) {
    await minta('lepaskan').catch(() => {});
    dititip = false;
  }
};

/** Ditinggal selagi masih ada yang belum terkirim: titipkan paketnya, dikirim aplikasi begitu ada internet. */
async function titipkan() {
  for (let i = 0; i < 16 && document.hidden; i++) {
    await new Promise(ok => setTimeout(ok, 500));
    if (!simpanan.meta.akun || status.kode === 'masuk' || !(await simpanan.jumlahKotor())) return;
    if (status.kode === 'offline' || status.kode === 'gagal') break;
  }
  await navigator.locks.request('urus-diri-sinkron', async () => {
    if (!document.hidden || !simpanan.meta.akun) return;
    dititip = true;
    const foto = await Promise.all(
      (await simpanan.fotoKotorSemua(6)).map(async f => ({ id: f.id, tipe: f.tipe, data: await keB64(f.data) })),
    );
    const paket = await simpanan.siapKirim();
    if (foto.length || paket.length)
      await minta('titip', {
        akun: simpanan.meta.akun.id,
        foto,
        badan: paket.length ? JSON.stringify({ data: paket }) : '',
      });
  });
}
const keB64 = b =>
  new Promise(ok => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
    r.readAsDataURL(new Blob([b]));
  });

/** Yang perlu diketahui aplikasi selagi layar ini tertutup: penunjuk sinkron, jam rutin, dan yang sudah dicentang. */
let keadaanLalu;
let pewaktu;
let akunLalu = null;
const namaKunci = k => k.g + '|' + k.p;
function lapor() {
  clearTimeout(pewaktu);
  const akun = simpanan.meta.akun?.id || null;
  if (akunLalu && !akun) minta('keluar');
  akunLalu = akun;
  const kini = tgl();
  const hari = simpanan.semua.get('hari-' + kini)?.isi || {};
  const kunci = new Set();
  const rutin = [];
  for (const { id, jenis, isi } of simpanan.semua.values()) {
    if (isi.kunci) kunci.add(namaKunci(isi.kunci));
    if (jenis === 'rutin' && isi.jam && (!isi.arsip || isi.arsip > kini))
      rutin.push({
        id,
        nama: isi.nama,
        jam: isi.jam,
        hari: isi.hari || [],
        mulai: isi.mulai || '',
        arsip: isi.arsip || '',
        ingat: isi.ingat || 'notif',
      });
    // Tugas berjam: rutin yang berlaku satu hari saja. Kemarin ikut, untuk yang ditunda lewat tengah malam.
    if (jenis === 'tugas' && isi.jam && !isi.selesai && isi.tanggal >= geser(kini, -1))
      rutin.push({
        id,
        nama: isi.teks,
        jam: isi.jam,
        hari: [],
        mulai: isi.tanggal,
        arsip: geser(isi.tanggal, 1),
        ingat: isi.ingat || 'notif',
      });
  }
  const k = {
    akun: akun || '',
    sampai: simpanan.meta.sampai,
    rutin,
    cek: {
      tanggal: kini,
      sudah: Object.keys(hari.cek || {}),
      terisi: terjawab(hari),
      bercerita: bermomen(hari) || !!hari.lewat,
    },
    cerita: caraCerita() !== 'sembunyi',
    pilihan: semuaPilihan().slice(0, 8),
    kunci: [...kunci],
  };
  const teks = JSON.stringify(k);
  if (teks !== keadaanLalu) {
    keadaanLalu = teks;
    minta('keadaan', k).catch(() => {
      keadaanLalu = null;
    });
  }
}
const laporNanti = () => {
  clearTimeout(pewaktu);
  pewaktu = setTimeout(lapor, 1000);
};

// ---------- sidik jari ----------
let sidik = { bisa: false, nama: [] };
let pindah = 0;
let sandiTadi;
const kunciIni = () => {
  const isi = simpanan.semua.get(location.hash.split('/')[2])?.isi;
  return isi?.kunci && namaKunci(isi.kunci);
};
const tombolSidik = el(
  'button',
  { type: 'button', class: 'garis', id: 'gembok-sidik', hidden: true, onclick: () => bukaSidik() },
  'Pakai sidik jari',
);
async function bukaSidik() {
  const hash = location.hash;
  try {
    const sandi = await minta('sidikBuka', { nama: kunciIni() }, 0);
    if (location.hash !== hash || $('#gembok').hidden) return;
    $('#gembok-sandi').value = sandi;
    $('#gembok').requestSubmit();
  } catch (e) {
    if (e.message) kabar(e.message);
    sidik = await minta('sidik');
    tombolSidik.hidden = !sidik.nama.includes(kunciIni());
  }
}
async function simpanSidik(nama, sandi) {
  try {
    sidik = await minta('sidikSimpan', { nama, sandi }, 0);
    kabar('Lain kali cukup dengan sidik jari.');
  } catch (e) {
    if (e.message) kabar(e.message);
  }
}
function pasangSidik() {
  const g = $('#gembok');
  g.append(tombolSidik);
  g.addEventListener(
    'submit',
    () => {
      sandiTadi = { nama: kunciIni(), sandi: $('#gembok-sandi').value };
    },
    true,
  );
  new MutationObserver(() => {
    if (g.hidden) {
      const t = sandiTadi;
      sandiTadi = null;
      // Terbuka dengan sandi yang diketik: tawarkan, jangan diam-diam menyimpan.
      if (t && $('#naskah').hidden === false && t.nama === kunciIni() && sidik.bisa && !sidik.nama.includes(t.nama))
        kabar('Lain kali mau dibuka dengan sidik jari?', 'Ya, pakai', () => simpanSidik(t.nama, t.sandi));
      return;
    }
    tombolSidik.hidden = !sidik.nama.includes(kunciIni());
    if (!tombolSidik.hidden && !document.hidden && performance.now() - pindah < 2000) bukaSidik(); // bukan saat terkunci sendiri karena didiamkan
  }).observe(g, { attributes: true, attributeFilter: ['hidden'] });
}

// ---------- pengaturan ----------
const jam = fmt({ hour: '2-digit', minute: '2-digit' });
const JEDA = [
  [0, 'Tepat saat Maghrib'],
  [15, '15 menit sesudahnya'],
  [30, '30 menit sesudahnya'],
  [60, '1 jam sesudahnya'],
];
const pilihan = (label, isi, nilai, saat) => {
  const p = el('select', { 'aria-label': label, onchange: e => saat(e.target.value) }, isi);
  p.value = nilai ?? '';
  return el('label', { class: 'isian' }, label, p);
};

function aturan() {
  const wadah = el('section', {}, el('h2', {}, 'Pengingat di HP ini'));
  const gambar = async p => {
    p = { ...(await minta('pengingat', { kota: true })), ...p };
    sidik = await minta('sidik');
    const atur = async isi => {
      try {
        await minta('atur', isi, 0);
      } catch (e) {
        kabar(e.message);
      }
      gambar();
    };
    const tampil = caraCerita() !== 'sembunyi';
    const nyala = (p.cekin && tampil) || p.rutin;
    const centang = (teks, on, saat) =>
      el(
        'label',
        { class: 'pilih' },
        el('input', { type: 'checkbox', checked: on, onchange: e => saat(e.target.checked) }),
        teks,
      );
    wadah.replaceChildren(
      el('h2', {}, 'Pengingat di HP ini'),
      ...(tampil
        ? [
            centang('Ajak cerita harian saat Maghrib, sekali sehari', p.cekin, on =>
              atur({ cekin: on, ...(!p.kota && { kota: 'Jakarta' }) }),
            ),
          ]
        : [el('p', {}, 'Cerita harian sedang disembunyikan, jadi tidak ada ajakan saat Maghrib.')]),
      ...(p.cekin && tampil
        ? [
            pilihan(
              'Kota, pilih yang terdekat',
              p.semuaKota.map(x =>
                el(
                  'optgroup',
                  { label: x.provinsi },
                  x.kota.map(k => el('option', { value: k }, k)),
                ),
              ),
              p.kota,
              v => atur({ kota: v }),
            ),
            pilihan(
              'Kapan diingatkan',
              JEDA.map(([n, t]) => el('option', { value: String(n) }, t)),
              String(p.jeda),
              v => atur({ jeda: +v }),
            ),
            el(
              'p',
              {},
              `Hari ini Maghrib di ${p.kota} sekitar ${jam(new Date(p.maghrib))}. Dihitung di HP, tanpa internet dan tanpa melihat lokasimu.`,
            ),
          ]
        : []),
      centang('Ingatkan rutin dan tugas yang ada jamnya', p.rutin, on => atur({ rutin: on })),
      ...(p.rutin
        ? [el('p', {}, 'Pilih notifikasi biasa atau alarm yang terus berbunyi di masing-masing rutin dan tugas.')]
        : []),
      ...(!nyala && !p.izin
        ? [el('p', {}, 'Kalau dinyalakan, HP akan menanyakan izin notifikasi supaya pengingatnya bisa muncul.')]
        : []),
      ...(nyala && !p.izin
        ? [
            el(
              'p',
              { class: 'awas' },
              'Notifikasi untuk Urus Diri masih dimatikan, jadi pengingatnya tidak akan muncul.',
            ),
            el(
              'button',
              { type: 'button', class: 'garis', onclick: () => minta('izinkan') },
              'Buka pengaturan notifikasi',
            ),
          ]
        : []),
      ...(nyala && p.izin
        ? [el('button', { type: 'button', class: 'garis', onclick: () => minta('coba', {}, 0) }, 'Coba sekarang')]
        : []),
      el('h2', {}, 'Mencatat tanpa membuka aplikasi'),
      el(
        'p',
        {},
        'Tarik layar dari atas, ketuk Bicara, lalu bicara. Ucapanmu langsung jadi catatan. Bisa juga dengan menekan lama ikon Urus Diri.',
      ),
      ...(p.tombol
        ? [
            ['Pasang tombol Bicara', true],
            ['Pasang tombol Catat cepat', false],
          ].map(([t, bicara]) =>
            el(
              'button',
              {
                type: 'button',
                class: 'garis',
                onclick: async () => {
                  if ([1, 2].includes(await minta('tombol', { bicara }, 0))) kabar('Tombolnya ada di panel atas HP.');
                },
              },
              t,
            ),
          )
        : [el('p', {}, 'Cara memasangnya: tarik panel atas sampai penuh, ketuk Ubah, lalu seret “Bicara” ke atas.')]),
      ...(sidik.nama.length
        ? [
            el('h2', {}, 'Sidik jari'),
            el('p', {}, 'Catatan terkunci bisa dibuka dengan sidik jari di HP ini.'),
            el(
              'button',
              {
                type: 'button',
                class: 'garis',
                onclick: async () => {
                  await minta('sidikLupakan');
                  gambar();
                  kabar('Sandi kunci dihapus dari HP ini.');
                },
              },
              'Matikan',
            ),
          ]
        : []),
    );
  };
  gambar().catch(e => {
    wadah.append(el('p', {}, e.message));
  });
  // Kembali dari pengaturan HP: izinnya mungkin baru dinyalakan.
  const segarkan = () => {
    if (!wadah.isConnected) document.removeEventListener('visibilitychange', segarkan);
    else if (!document.hidden) gambar();
  };
  document.addEventListener('visibilitychange', segarkan);
  return [wadah];
}

/** Pilihan pengingat di dialog rutin dan tugas, menggantikan keterangan "belum bisa membunyikan alarm". */
function ingatRutin(lama) {
  const p = el(
    'select',
    { 'aria-label': 'Pengingat' },
    [
      ['notif', 'Notifikasi biasa'],
      ['alarm', 'Alarm, berbunyi sampai dihentikan'],
      ['tidak', 'Tidak usah'],
    ].map(([v, t]) => el('option', { value: v }, t)),
  );
  p.value = lama?.ingat || 'notif';
  const ket = el('p', { class: 'redup' });
  const nyalakan = el(
    'button',
    {
      type: 'button',
      class: 'garis',
      hidden: true,
      onclick: async () => {
        try {
          await minta('atur', { rutin: true }, 0);
        } catch (e) {
          kabar(e.message);
        }
        periksa();
      },
    },
    'Nyalakan pengingat',
  );
  const periksa = () =>
    minta('pengingat').then(k => {
      nyalakan.hidden = k.rutin && k.izin;
      ket.textContent =
        k.rutin && k.izin
          ? 'Berbunyi di HP ini pada jamnya, juga tanpa internet.'
          : k.rutin
            ? 'Notifikasi untuk Urus Diri masih dimatikan di pengaturan HP.'
            : 'Pengingat di HP ini belum menyala.';
    });
  periksa();
  return {
    unsur: el(
      'div',
      { class: 'ingat' },
      el('label', { class: 'isian' }, 'Pengingat, kalau jamnya diisi', p),
      ket,
      nyalakan,
    ),
    nilai: () => ({ ingat: p.value }),
  };
}

/** WebView tidak bisa mengunduh, jadi cadangan disimpan lewat pemilih berkas HP. */
async function simpanBerkas(blob, nama) {
  const teks = await blob.text();
  const POTONG = 1_000_000;
  for (let i = 0; i < teks.length; i += POTONG) await minta('berkas', { awal: !i, isi: teks.slice(i, i + POTONG) });
  if (await minta('simpanBerkas', { nama }, 0)) kabar('Cadangan tersimpan.');
}

const mik = () => {
  const t = document.createElement('template');
  t.innerHTML =
    '<svg class="ikon" viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4"/></svg>';
  return t.content.firstChild;
};

window.urusAndroid = { aturan, ingatRutin, simpanBerkas };

export async function pasang() {
  $('#baru-cepat').after(
    el(
      'button',
      { type: 'button', id: 'bicara-hp', 'aria-label': 'Bicara', title: 'Bicara', onclick: () => minta('bicara') },
      mik(),
    ),
  );
  pasangSidik();
  document.documentElement.dataset.android = '';
  const m = new MutationObserver(warna);
  m.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  m.observe(document.body, { attributes: true, attributeFilter: ['data-layar'] });
  warna();
  addEventListener(
    'hashchange',
    () => {
      pindah = performance.now();
    },
    true,
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        lapor();
        titipkan().catch(e => console.warn(e));
      } else {
        pindah = performance.now();
        serahkan();
      }
    },
    true,
  );
  simpanan.saatUbah(laporNanti);
  addEventListener('ubah-tampilan', laporNanti);
  let putaran = -1;
  saatStatus(x => {
    if (x.putaran !== putaran || !simpanan.meta.akun) {
      putaran = x.putaran;
      laporNanti();
    }
  });
  const a = await minta('mulai');
  serahkan();
  sidik = a.sidik;
  if (a.buka) buka(a.buka);
}

// Corat-coret: satu ide satu kiriman, seperti mengobrol dengan diri sendiri. Hasilnya catatan biasa (lihat gelembung.js).
import { semua, tulis, hapus, idBaru, saatUbah, bacaMeta, tulisMeta } from './simpan.js';
import { alamatFoto } from './sinkron.js';
import { simpanGambar, menuCatatan, folderKini, dariCari } from './catatan.js';
import { kanon } from './gabung.js';
import { gelembung, sisip, cabut, ganti, tandai, iniCorat, iniKolam, kolamKini } from './gelembung.js';
import { bacaBaris, bacaGaya, tulisBaris, tulisGaya, polosBaris, keluarkan } from './teks.js';
import { bisaSuara, dengarkan } from './suara.js';
import { boleh } from './ai-data.js';
import { aiNyala, pakaiAi, olehAi, bukaAturAi } from './ai-atur.js';
import { tanyaBalik } from './ai-kerja.js';
import { $, el, ikon, kabar, menu, dialog, tgl, geser, fmt } from './ui.js';

const jam = fmt({ hour: '2-digit', minute: '2-digit' });
const hariBulan = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const lengkap = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
const MAKS = 20_000;
const unsur = {};
const posisi = new Map();
const butir = new Map(); // id gelembung -> { li, cap }
// lampir: foto yang menunggu dikirim. ai: { sesudah, teks, galat, henti }, hanya ada di layar. ubah: { g: id, lalu: ketikan sebelumnya }.
let id = null;
let lampir = [];
let bawah = true;
let dengar = 0;
let ai = null;
let ubah = null;
let hariIni = tgl();

const isiKini = () => semua.get(id)?.isi;
function namaHari(h) {
  const k = tgl();
  const [y, m, d] = h.split('-').map(Number);
  const t = new Date(y, m - 1, d);
  return h === k
    ? 'Hari ini'
    : h === geser(k, -1)
      ? 'Kemarin'
      : (h.slice(0, 4) === k.slice(0, 4) ? hariBulan : lengkap)(t);
}

// ---------- menggambar ----------
const TANDA = { c: b => (b.on ? '☑ ' : '☐ '), l: () => '• ', n: () => '– ' };
function baris(b, akhir) {
  const x = bacaBaris(b);
  return [
    TANDA[x.t]?.(x) || '',
    ...bacaGaya(x.isi).map(g => (g.b || x.t === 'j' ? el('b', {}, g.s) : g.i ? el('i', {}, g.s) : g.s)),
    akhir ? '' : '\n',
  ];
}
/** Foto baru dimuat saat hampir terlihat. Kotaknya sudah berukuran tetap, jadi layarnya tidak melompat. */
const intip = new IntersectionObserver(
  x =>
    x.forEach(({ isIntersecting: ya, target: g }) => {
      if (!ya) return;
      intip.unobserve(g);
      alamatFoto(g.dataset.foto).then(
        u => {
          g.src = u;
        },
        () => {
          g.alt = 'Foto belum tersedia di perangkat ini';
        },
      );
    }),
  { rootMargin: '400px' },
);
const fotoDari = teks =>
  teks
    .split('\n')
    .map(bacaBaris)
    .filter(x => x.t === 'f')
    .map(x => x.isi);
const tulisanDari = teks =>
  teks
    .split('\n')
    .filter(b => bacaBaris(b).t !== 'f')
    .join('\n');

function gambarButir(g) {
  const foto = fotoDari(g.teks);
  const tulisan = tulisanDari(g.teks).split('\n');
  const ke = semua.get(g.ke)?.isi;
  const ada = ke && !ke.buang;
  return el(
    'li',
    { class: 'ct-butir', 'data-id': g.id },
    el(
      'button',
      { type: 'button', class: 'ct-gel', onclick: e => pilih(g.id, e.currentTarget) },
      foto.length > 0 &&
        el(
          'span',
          { class: 'ct-foto' },
          foto.map(f => {
            const i = el('img', { alt: 'Foto', 'data-foto': f });
            intip.observe(i);
            return i;
          }),
        ),
      tulisan.join('').trim() &&
        el(
          'span',
          { class: 'ct-teks' },
          tulisan.flatMap((b, i) => baris(b, i === tulisan.length - 1)),
        ),
      el('time', {}, jam(new Date(g.w))),
    ),
    ada && el('a', { class: 'ct-ke', href: '#/catatan/' + g.ke }, ikon('catatan'), 'Sudah jadi catatan'),
  );
}
/** Hanya gelembung yang berubah yang digambar ulang, jadi tetap ringan untuk ratusan gelembung. */
function gambar() {
  if (!id) return;
  const daftar = gelembung(isiKini());
  const hidup = new Set();
  const urut = [];
  let hari = '';
  for (const g of daftar) {
    const h = tgl(new Date(g.w));
    const ke = semua.get(g.ke)?.isi;
    if (h !== hari) {
      hari = h;
      urut.push(taruh('hari-' + h, namaHari(h), () => el('li', { class: 'ct-hari' }, el('span', {}, namaHari(h)))));
    }
    urut.push(taruh(g.id, JSON.stringify([g.w, g.teks, !!ke && !ke.buang && g.ke]), () => gambarButir(g)));
    if (ai?.sesudah === g.id) urut.push(ai.li);
  }
  function taruh(k, cap, buat) {
    let x = butir.get(k);
    if (x?.cap !== cap) {
      const li = buat();
      if (x?.li.contains(document.activeElement))
        setTimeout(() => li.querySelector('button')?.focus({ preventScroll: true }));
      butir.set(k, (x = { cap, li }));
    }
    hidup.add(k);
    return x.li;
  }
  for (const k of butir.keys()) if (!hidup.has(k)) butir.delete(k);
  const tetap = new Set(urut);
  for (const n of [...unsur.daftar.children]) if (!tetap.has(n)) n.remove();
  urut.forEach((li, i) => {
    if (unsur.daftar.children[i] !== li) unsur.daftar.insertBefore(li, unsur.daftar.children[i] || null);
  });
  const kosong = !daftar.length;
  const lalu =
    kosong &&
    [...semua.values()]
      .filter(r => r.jenis === 'catatan' && r.id !== id && iniCorat(r.isi) && !iniKolam(r.id))
      .sort((a, b) => b.isi.diubah - a.isi.diubah)[0];
  unsur.awal.hidden = !kosong;
  unsur.lanjut.hidden = !lalu;
  if (lalu) {
    unsur.lanjut.href = '#/corat/' + lalu.id;
    unsur.lanjut.lastChild.textContent =
      keluarkan(lalu.isi.teks)
        .split('\n')
        .find(b => b.trim() && b !== '[foto]') || 'Foto';
  }
  unsur.lain.hidden = kosong;
  unsur.tanya.hidden = kosong || !aiNyala() || !boleh(semua.get(id), semua);
  if (bawah) keBawah();
  else unsur.turun.hidden = false;
}
const keBawah = () => {
  unsur.gulir.scrollTop = unsur.gulir.scrollHeight;
  bawah = true;
  unsur.turun.hidden = true;
};

function gambarKirim() {
  const ada = unsur.teks.value.trim() || lampir.length || ubah;
  const mik = !ada && bisaSuara();
  unsur.kirim.hidden = !ada && !mik;
  unsur.kirim.setAttribute('aria-label', mik ? (dengar ? 'Berhenti mendengarkan' : 'Bicara') : 'Kirim');
  unsur.kirim.toggleAttribute('data-dengar', mik && !!dengar);
  if (unsur.kirim.dataset.rupa !== String(mik)) {
    unsur.kirim.dataset.rupa = String(mik);
    unsur.kirim.replaceChildren(ikon(mik ? 'mik' : 'kirim'));
  }
  unsur.ubah.hidden = !ubah;
  unsur.foto.hidden = !!ubah;
  unsur.potret.hidden = !!ubah || !!unsur.teks.value.trim() || !matchMedia('(pointer: coarse)').matches; // laptop: galeri saja
  unsur.teks.placeholder = dengar ? 'Mendengarkan…' : lampir.length ? 'Tambah tulisan, boleh kosong' : 'Tulis apa saja';
}
function tinggi() {
  const t = unsur.teks;
  t.style.height = 'auto';
  t.style.height = Math.min(140, t.scrollHeight + 2) + 'px';
  gambarKirim();
}
const ketik = () => {
  tinggi();
  titipNanti();
};
function gambarLampir() {
  unsur.lampir.hidden = !lampir.length;
  unsur.lampir.replaceChildren(
    ...lampir.map(f => {
      const i = el('img', { alt: '' });
      alamatFoto(f).then(
        u => {
          i.src = u;
        },
        () => {},
      );
      return el(
        'button',
        {
          type: 'button',
          'aria-label': 'Batal kirim foto ini',
          onclick: () => {
            lampir = lampir.filter(x => x !== f);
            gambarLampir();
            unsur.teks.focus();
          },
        },
        i,
        el('span', { 'aria-hidden': 'true' }, '×'),
      );
    }),
  );
  gambarKirim();
}

// ---------- mengirim ----------
/** Yang diketik tampil persis seperti diketik, jadi tanda seperti "- " atau "*" tidak diartikan sebagai gaya. */
const jadiTeks = (tulisan, foto = []) =>
  [
    ...foto.map(f => `![](foto:${f})`),
    ...(tulisan.trim()
      ? tulisan
          .replace(/\r\n?/g, '\n')
          .replace(/^\s*\n|\s+$/g, '')
          .split('\n')
          .map(b => tulisBaris({ t: 'p', isi: tulisGaya([{ s: b }]) }))
      : []),
  ].join('\n');
/** Taruh satu gelembung ke corat-coret `ke`. Kalau yang itu sudah dikunci atau dibuang, idenya masuk ke corat-coret baru. */
async function taruh(ke, g) {
  const r = semua.get(ke);
  const kini = Date.now();
  if (r && !iniCorat(r.isi)) ke = idBaru('c');
  const isi = semua.get(ke)?.isi;
  const awal = isi || { teks: '', dibuat: kini, ...(!iniKolam(ke) && folderKini() && { folder: folderKini() }) };
  try {
    await tulis(ke, 'catatan', { ...sisip(awal, { id: idBaru(''), w: kini, ...g }), diubah: kini });
  } catch (e) {
    console.error(e);
    kabar('Belum tersimpan. Penyimpanan perangkat mungkin penuh. Salin dulu tulisanmu.');
    throw e;
  }
  return ke;
}
function kirim() {
  if (ubah) return selesaiUbah();
  const teks = jadiTeks(unsur.teks.value.slice(0, MAKS), lampir);
  const semula = unsur.teks.value;
  const foto = lampir;
  if (!teks) return;
  unsur.teks.value = '';
  lampir = [];
  tinggi();
  gambarLampir();
  if (titipan) titip();
  taruh(id, { teks }).catch(() => {
    if (!unsur.teks.value && !lampir.length) {
      unsur.teks.value = semula;
      lampir = foto;
      tinggi();
      gambarLampir();
    }
  });
}
/** Betulkan satu gelembung lewat kolom ketik yang sama. */
function mulaiUbah(g) {
  if (ubah) selesaiUbah();
  ubah = { g: g.id, lalu: unsur.teks.value };
  unsur.teks.value = tulisanDari(g.teks).split('\n').map(polosBaris).join('\n');
  tinggi();
  titipNanti();
  unsur.teks.focus();
  unsur.teks.setSelectionRange(unsur.teks.value.length, unsur.teks.value.length);
}
function selesaiUbah(batal) {
  const { g, lalu } = ubah;
  const tulisan = unsur.teks.value;
  ubah = null;
  unsur.teks.value = lalu;
  tinggi();
  if (titipan) titip();
  // Gagal tersimpan: kembalikan ke kolomnya, jangan sampai hilang diam-diam.
  const ke = id;
  if (!batal)
    pasangUbahan(ke, g, tulisan).catch(() => {
      if (id === ke && !ubah) {
        ubah = { g, lalu: unsur.teks.value };
        unsur.teks.value = tulisan;
        tinggi();
        titipNanti();
      }
    });
}
async function pasangUbahan(ke, g, tulisan) {
  const isi = semua.get(ke)?.isi;
  const x = iniCorat(isi) && gelembung(isi).find(b => b.id === g);
  const baru = tulisan.replace(/\r\n?/g, '\n').replace(/^\s*\n|\s+$/g, '');
  if (!x) return baru && taruh(ke, { teks: jadiTeks(baru) }); // keburu dihapus atau dikunci: tulisannya jangan hilang
  const lama = tulisanDari(x.teks).split('\n');
  const foto = fotoDari(x.teks);
  if (lama.map(polosBaris).join('\n') === baru || (!baru && !foto.length)) return;
  // Baris yang dibuat berjenis (centang, poin) di editor tetap jenisnya.
  const b = baru.split('\n');
  const tetap = b.length === lama.length;
  const jadi = b.map((s, i) =>
    tetap && polosBaris(lama[i]) === s
      ? lama[i]
      : tulisBaris({ ...(tetap ? bacaBaris(lama[i]) : { t: 'p' }), isi: tulisGaya([{ s }]) }),
  );
  await tulis(ke, 'catatan', {
    ...ganti(isi, g, [...foto.map(f => `![](foto:${f})`), ...(baru ? jadi : [])].join('\n')),
    diubah: Date.now(),
  });
}
async function bicara() {
  if (dengar) {
    dengar = 0;
    return gambarKirim();
  }
  const n = (dengar = Date.now());
  const ke = id;
  gambarKirim();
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
  gambarKirim();
  if (teks) await taruh(ke, { teks: jadiTeks(teks) }).catch(() => {});
}
async function lampirkan(files) {
  const untuk = id;
  const baru = await simpanGambar(files.filter(f => !f.type || f.type.startsWith('image/')));
  if (!baru.length) return;
  if (untuk !== id) return taruh(untuk, { teks: jadiTeks('', baru) }).catch(() => {}); // keburu pindah halaman: fotonya jangan hilang
  lampir = [...lampir, ...baru];
  gambarLampir();
  titipNanti();
  unsur.teks.focus();
}

// ---------- satu gelembung ----------
function pilih(g, jangkar) {
  const x = gelembung(isiKini()).find(b => b.id === g);
  if (!x || (!getSelection().isCollapsed && unsur.daftar.contains(getSelection().anchorNode))) return;
  const jadi = semua.get(x.ke)?.isi;
  const foto = fotoDari(x.teks);
  const tulisan = keluarkan(tulisanDari(x.teks)).trim();
  const judul = (tulisan || 'Foto').replace(/\s+/g, ' ');
  const tautan = /https?:\/\/[^\s<>"]+/.exec(tulisan)?.[0];
  const untuk = id;
  const d = menu(jangkar, judul.length > 60 ? judul.slice(0, 60) + '…' : judul, [
    { teks: 'Ubah', ikon: 'tulis', saat: () => mulaiUbah(x) },
    jadi && !jadi.buang
      ? {
          teks: 'Buka catatannya',
          ikon: 'catatan',
          saat: () => {
            location.hash = '#/catatan/' + x.ke;
          },
        }
      : { teks: 'Jadikan catatan', ikon: 'catatan', saat: () => jadikan(untuk, x) },
    ...foto.map((f, i) => ({
      teks: foto.length > 1 ? `Lihat foto ${i + 1}` : 'Lihat foto',
      ikon: 'foto',
      saat: () => lihatFoto(f),
    })),
    ...(tautan ? [{ teks: 'Buka tautan', ikon: 'lanjut', saat: () => open(tautan, '_blank', 'noopener') }] : []),
    ...(tulisan
      ? [
          {
            teks: 'Salin',
            ikon: 'salin',
            saat: () =>
              navigator.clipboard.writeText(tulisan).then(
                () => kabar('Disalin.'),
                () => kabar('Tidak bisa menyalin di browser ini.'),
              ),
          },
        ]
      : []),
    { teks: 'Hapus', ikon: 'sampah', bahaya: true, saat: () => hapusGelembung(untuk, x) },
  ]);
  // Di laptop orang langsung mengetik lagi sesudah memilih; ketikannya jangan jatuh ke mana-mana.
  if (matchMedia('(min-width: 860px)').matches)
    d.addEventListener('close', () => {
      if (id === untuk && !document.querySelector('dialog[open]')) unsur.teks.focus();
    });
}
function lihatFoto(f) {
  const i = el('img', { alt: 'Foto' });
  const d = dialog('lihat-foto', [
    i,
    el(
      'div',
      { class: 'tombol' },
      el('span', { class: 'sela' }),
      el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Tutup'),
    ),
  ]);
  alamatFoto(f).then(
    u => {
      i.src = u;
    },
    () => {
      d.close();
      kabar('Foto belum tersedia di perangkat ini. Sambungkan internet.');
    },
  );
}
/** ID-nya mengikuti gelembungnya, jadi dua perangkat yang menekan ini saat offline tetap mendapat satu catatan. */
async function jadikan(ke, g) {
  const asal = semua.get(ke)?.isi;
  const kini = Date.now();
  const foto = fotoDari(g.teks).map(f => `![](foto:${f})`);
  if (!iniCorat(asal)) return;
  const baru = semua.has('c-' + g.id) ? idBaru('c') : 'c-' + g.id;
  await tulis(baru, 'catatan', {
    teks: [tulisanDari(g.teks), ...foto].filter(Boolean).join('\n'),
    dibuat: kini,
    diubah: kini,
    ...(asal.folder && { folder: asal.folder }),
    ...(asal.tanpaAi && { tanpaAi: 1 }),
  });
  $('#kabar').hidden = true; // pesan "Dihapus" dari ide sebelumnya jangan terbawa ke catatan ini
  const isi = semua.get(ke)?.isi;
  if (iniCorat(isi)) await tulis(ke, 'catatan', { ...tandai(isi, g.id, baru), diubah: kini });
  location.hash = '#/catatan/' + baru;
}
async function hapusGelembung(ke, g) {
  const isi = semua.get(ke)?.isi;
  if (!iniCorat(isi)) return;
  const jadi = { ...cabut(isi, g.id), diubah: Date.now() };
  const habis = !jadi.teks.trim();
  await (habis ? hapus([ke]) : tulis(ke, 'catatan', jadi));
  kabar('Dihapus.', 'Urungkan', () => {
    const kini = semua.get(ke)?.isi;
    if (kini ? iniCorat(kini) && !gelembung(kini).some(x => x.id === g.id) : habis)
      tulis(ke, 'catatan', { ...sisip(kini || { ...isi, teks: '', corat: {} }, g), diubah: Date.now() });
  });
}

// ---------- tanya AI ----------
/** AI hanya bertanya balik satu pertanyaan. Tidak disimpan kecuali tombolnya ditekan. */
async function tanyaAi() {
  tutupAi();
  const g = gelembung(isiKini());
  const h = new AbortController();
  const untuk = id;
  const x = (ai = { sesudah: g.at(-1)?.id, henti: h, li: el('li', { class: 'ct-ai', role: 'status' }) });
  const tombol = (teks, saat) => el('button', { type: 'button', class: 'polos', onclick: saat }, teks);
  const selesai = () => {
    tutupAi();
    gambar();
    unsur.teks.focus();
  };
  const isi = (...n) => {
    x.li.replaceChildren(...n);
    if (bawah) keBawah();
  };
  isi(el('p', { class: 'redup' }, 'AI sedang membaca…'));
  bawah = true;
  gambar();
  try {
    const a = await pakaiAi();
    if (!a) {
      selesai();
      return bukaAturAi();
    }
    if (ai !== x) return;
    if (!boleh(semua.get(untuk), semua)) return selesai();
    isi(el('p', { class: 'redup' }, `Dikirim ke ${olehAi(a.id)}, sebentar…`));
    const teks = await tanyaBalik(
      a,
      g.map(b => keluarkan(b.teks)),
      { signal: h.signal },
    );
    if (ai !== x) return;
    isi(
      el('small', {}, 'AI bertanya'),
      el('p', {}, teks),
      el(
        'div',
        {},
        tombol('Simpan pertanyaannya', () => {
          selesai();
          taruh(untuk, { teks: jadiTeks('AI bertanya: ' + teks) }).catch(() => {});
        }),
        tombol('Tutup', selesai),
      ),
    );
  } catch (e) {
    if (ai !== x || e.jenis === 'batal') return;
    if (!e.jenis) console.error(e);
    isi(
      el('p', { class: 'galat' }, e.jenis ? e.message : 'Ada yang salah di aplikasi ini. Coba lagi.'),
      el(
        'div',
        {},
        ['kunci', 'model', 'saldo'].includes(e.jenis)
          ? tombol('Buka pengaturan AI', () => {
              selesai();
              bukaAturAi();
            })
          : tombol('Coba lagi', tanyaAi),
        tombol('Tutup', selesai),
      ),
    );
  }
}
function tutupAi() {
  const x = ai;
  ai = null;
  x?.henti.abort();
  x?.li.remove();
}

// ---------- buka dan tutup ----------
export function bukaCorat(baru) {
  if (id === baru) return;
  tutupCorat();
  const r = semua.get(baru);
  if (r && !iniCorat(r.isi)) return location.replace('#/catatan/' + baru);
  id = baru;
  bawah = !posisi.has(id);
  $('#corat').hidden = false;
  const kolam = iniKolam(id);
  $('#corat').toggleAttribute('data-kolam', kolam);
  unsur.nama.hidden = unsur.topik.hidden = !kolam;
  unsur.judul.textContent = kolam ? 'Lempar dulu, rapikan nanti' : 'Keluarkan dulu, rapikan nanti';
  unsur.pesan.textContent = kolam
    ? 'Ide apa saja, satu per satu. Berantakan tidak apa-apa.'
    : 'Satu ide, satu kiriman. Berantakan tidak apa-apa.';
  gambar();
  tinggi();
  gambarLampir();
  if (!bawah) unsur.gulir.scrollTop = posisi.get(id);
  const cari = dariCari().split(/\s+/).filter(Boolean);
  const kena =
    cari.length && gelembung(isiKini()).find(g => cari.every(k => keluarkan(g.teks).toLowerCase().includes(k)));
  if (kena) {
    const li = butir.get(kena.id).li;
    bawah = false;
    li.classList.add('ct-kena');
    li.scrollIntoView({ block: 'center' });
  }
  if (matchMedia('(min-width: 860px)').matches) unsur.teks.focus();
}
/** Yang belum sempat dikirim ikut disimpan, karena di aplikasi ini semua yang diketik tersimpan. */
export function tutupCorat() {
  if (!id) return;
  kirim();
  if (unsur.teks.value) kirim(); // yang kedua: ketikan yang disisihkan selagi mengubah
  tutupAi();
  if (bawah) posisi.delete(id);
  else posisi.set(id, unsur.gulir.scrollTop);
  id = null;
  $('#corat').hidden = true;
  butir.clear();
  unsur.daftar.replaceChildren(); // isinya jangan tertinggal di halaman
}
/** Harus langsung di dalam ketukan, supaya papan ketik iPhone muncul. */
function masukKe(ke) {
  history.pushState(null, '', '#/corat/' + ke);
  dispatchEvent(new HashChangeEvent('hashchange'));
  unsur.teks.focus();
}
export const bukaKolam = () => masukKe(kolamKini(semua));

// Ketikan yang belum dikirim dititipkan di perangkat, karena HP bisa mematikan aplikasinya kapan saja.
const tabIni = idBaru('t');
let titipan = false;
let jedaTitip;
let lepas;
function titip() {
  clearTimeout(jedaTitip);
  // Selagi mengubah ide, ketikan yang disisihkan ikut dititipkan.
  const teks = ubah ? ubah.lalu : unsur.teks.value;
  const ada = id && (unsur.teks.value.trim() || teks.trim() || lampir.length);
  if (ada || titipan)
    tulisMeta(
      'draf',
      ada
        ? { id, teks, foto: lampir, tab: tabIni, ...(ubah && { ubah: { g: ubah.g, teks: unsur.teks.value } }) }
        : undefined,
    ).catch(console.error);
  titipan = !!ada;
  // Selama ada titipan, tab ini memegang kunci bernama, supaya tab lain tahu pemiliknya masih terbuka.
  if (!ada) {
    lepas?.();
    lepas = null;
  } else if (!lepas)
    navigator.locks?.request(
      'draf-' + tabIni,
      () =>
        new Promise(ok => {
          if (titipan) lepas = ok;
          else ok();
        }),
    );
}
const titipNanti = () => {
  clearTimeout(jedaTitip);
  jedaTitip = setTimeout(titip, 250);
};
/** Saat aplikasi dibuka: kembalikan ketikan ke kolomnya, atau jadikan gelembung kalau halamannya sudah lain. */
export async function ambilTitipan() {
  const d = await bacaMeta('draf');
  if (!d) return;
  // Pemiliknya tab lain yang masih terbuka? Halaman yang baru dimuat ulang butuh sekejap untuk melepas kuncinya.
  for (let n = 0; (await navigator.locks?.query())?.held.some(k => k.name === 'draf-' + d.tab); n++) {
    if (n > 4) return;
    await new Promise(r => setTimeout(r, 200));
  }
  if (kanon(await bacaMeta('draf')) !== kanon(d)) return;
  await tulisMeta('draf', undefined);
  if (d.ubah) await pasangUbahan(d.id, d.ubah.g, d.ubah.teks);
  if (!d.teks.trim() && !d.foto?.length) return;
  if (id === d.id && !unsur.teks.value && !lampir.length) {
    unsur.teks.value = d.teks;
    lampir = d.foto || [];
    tinggi();
    gambarLampir();
    titipNanti();
  } else await taruh(d.id, { teks: jadiTeks(d.teks, d.foto) });
}

export function siapkanCorat() {
  const tombol = (kelas, nama, gambarnya, saat, id) =>
    el('button', { type: 'button', class: kelas, id, 'aria-label': nama, title: nama, onclick: saat }, ikon(gambarnya));
  const masukan = (id, lebih) =>
    el('input', {
      type: 'file',
      id,
      accept: 'image/*',
      hidden: true,
      ...lebih,
      onchange: e => {
        lampirkan([...e.target.files]);
        e.target.value = '';
      },
    });
  Object.assign(unsur, {
    daftar: el('ol', { class: 'ct-daftar', id: 'ct-daftar', 'aria-label': 'Ide' }),
    lanjut: el('a', { class: 'ct-lanjut', id: 'ct-lanjut' }, el('span', {}, 'Lanjutkan yang terakhir'), el('b')),
    lain: tombol(
      'ikon-btn',
      'Pilihan lain',
      'lain',
      e =>
        menuCatatan(e.currentTarget, id, [
          {
            teks: 'Lihat sebagai satu tulisan',
            ikon: 'tulis',
            saat: () => {
              location.replace('#/catatan/' + id);
            },
          },
        ]),
      'ct-lain',
    ),
    tanya: el('button', { type: 'button', class: 'chip', id: 'ct-tanya', onclick: tanyaAi }, 'Tanya AI'),
    turun: tombol('ct-turun turun', 'Ke bawah', 'lanjut', keBawah, 'ct-turun'),
    ubah: el(
      'div',
      { class: 'ct-ubah', id: 'ct-ubah', hidden: true },
      'Mengubah ide',
      el(
        'button',
        {
          type: 'button',
          class: 'polos',
          onclick: () => {
            selesaiUbah(true);
            unsur.teks.focus();
          },
        },
        'Batal',
      ),
    ),
    foto: tombol('ikon-btn', 'Kirim gambar', 'foto', () => unsur.galeri.click(), 'ct-foto'),
    potret: tombol('ikon-btn', 'Ambil foto', 'kamera', () => unsur.kamera.click(), 'ct-potret'),
    lampir: el('div', { class: 'ct-lampir', id: 'ct-lampir', hidden: true }),
    teks: el('textarea', {
      id: 'ct-teks',
      rows: '1',
      maxlength: String(MAKS),
      'aria-label': 'Tulis satu ide',
      autocapitalize: 'sentences',
      oninput: ketik,
      // Di laptop Enter mengirim, di HP Enter membuat baris baru, sama seperti Tanya.
      onkeydown: e => {
        if (
          e.key === 'Enter' &&
          !e.shiftKey &&
          !e.isComposing &&
          e.keyCode !== 229 &&
          matchMedia('(hover: hover)').matches
        ) {
          e.preventDefault();
          kirim();
        }
      },
      onpaste: e => {
        const f = [...(e.clipboardData?.files || [])].filter(x => x.type.startsWith('image/'));
        if (f.length && !e.clipboardData.getData('text/plain')) {
          e.preventDefault();
          lampirkan(f);
        }
      },
    }),
    kirim: el('button', { type: 'submit', class: 'ct-kirim', id: 'ct-kirim' }),
    galeri: masukan('ct-galeri', { multiple: true }),
    kamera: masukan('ct-kamera', { capture: 'environment' }),
  });
  unsur.nama = el('h1', { class: 'ct-nama', id: 'ct-nama' }, 'Kolam ide');
  unsur.topik = el(
    'button',
    {
      type: 'button',
      class: 'chip',
      id: 'ct-topik',
      title: 'Corat-coret khusus untuk satu topik',
      onclick: () => masukKe(idBaru('c')),
    },
    'Topik baru',
  );
  unsur.judul = el('h2');
  unsur.pesan = el('p');
  unsur.awal = el('div', { class: 'ct-awal' }, unsur.judul, unsur.pesan, unsur.lanjut);
  unsur.gulir = el(
    'div',
    { class: 'ct-gulir', id: 'ct-gulir' },
    el('div', { class: 'ob-lebar' }, unsur.awal, unsur.daftar),
  );
  $('#corat').replaceChildren(
    el(
      'header',
      { class: 'ct-kepala' },
      el('a', { class: 'kembali', id: 'ct-kembali', href: '#/catatan' }, ikon('kembali'), el('span')),
      unsur.nama,
      el('span', { class: 'sela' }),
      unsur.topik,
      unsur.tanya,
      unsur.lain,
    ),
    unsur.gulir,
    el('div', { class: 'ct-apung' }, unsur.turun),
    el(
      'form',
      {
        class: 'ct-form',
        onsubmit: e => {
          e.preventDefault();
          if (unsur.teks.value.trim() || lampir.length || ubah) kirim();
          else if (bisaSuara()) bicara();
        },
      },
      el(
        'div',
        { class: 'ob-lebar' },
        unsur.ubah,
        unsur.lampir,
        el(
          'div',
          { class: 'ct-baris' },
          el('div', { class: 'ct-kolom' }, unsur.teks, unsur.foto, unsur.potret),
          unsur.kirim,
        ),
      ),
      unsur.galeri,
      unsur.kamera,
    ),
  );
  // Tombol kirim tidak boleh merebut fokus, supaya papan ketik HP tidak turun naik.
  unsur.kirim.addEventListener('mousedown', e => e.preventDefault());
  let tinggiLalu = 0;
  unsur.gulir.addEventListener(
    'scroll',
    () => {
      if (unsur.gulir.clientHeight !== tinggiLalu) return;
      bawah = unsur.gulir.scrollHeight - unsur.gulir.scrollTop - unsur.gulir.clientHeight < 60;
      if (bawah) unsur.turun.hidden = true;
      else unsur.turun.hidden = false;
    },
    { passive: true },
  );
  new ResizeObserver(() => {
    tinggiLalu = unsur.gulir.clientHeight;
    if (id && bawah) keBawah();
  }).observe(unsur.gulir); // papan ketik muncul
  new ResizeObserver(() => {
    if (id && bawah) keBawah();
  }).observe(unsur.daftar); // huruf selesai dimuat
  saatUbah(ids => {
    if (!id) return;
    if (ai && !boleh(semua.get(id), semua)) tutupAi();
    if (ids.includes(id) && semua.has(id) && !iniCorat(isiKini())) {
      const h = isiKini().buang ? '#/catatan' : '#/catatan/' + id;
      if (ubah) kirim();
      if (unsur.teks.value.trim() || lampir.length) kirim();
      return location.replace(h);
    }
    if (ids.includes(id) || ids.some(i => butir.size && i !== id)) gambar();
  });
  addEventListener('ubah-ai', () => {
    if (!aiNyala()) tutupAi();
    gambar();
  });
  setInterval(() => {
    if (hariIni !== tgl()) {
      hariIni = tgl();
      gambar();
    }
  }, 30_000);
  document.addEventListener('visibilitychange', titip);
  addEventListener('pagehide', titip);
}

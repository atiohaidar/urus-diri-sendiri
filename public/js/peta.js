// Peta tag (`#/tag`): catatan dan tag sebagai simpul. Menarik garis dari catatan ke tag memasang tag itu.
import { semua, saatUbah } from './simpan.js';
import { namaCatatan, alamat } from './catatan.js';
import { rapikanTag, tagDari, punyaTag, semuaTag, pasangTag, gantiTag, pilihTag } from './tag.js';
import { tata } from './tata.js';
import { $, el, ikon, kabar, tanya, isian } from './ui.js';

const MAKS_BERTAG = 200;
const MAKS_POLOS = 30;
const GESER = 8;
const tenang = matchMedia('(prefers-reduced-motion: reduce)');
const potong = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

let terbuka = false;
let layar;
let svg;
let isiPeta;
let wadahGaris;
let wadahSimpul;
let garisTarik;
let panel;
let ket;
let cari;
let simpul = new Map();
let garis = [];
let pilihan = null;
let digeser = false;
let bingkai = 0;
let perluGambar = false;
let sudut = { x: 0, y: 0, k: 1 };
const tagBaru = new Set(); // tag yang belum punya catatan; hanya ada selama aplikasi terbuka
const jari = new Map(); // penunjuk yang sedang menekan: id -> { x, y }
let tarik = null;
let cubit = null;

const elSvg = (nama, atr = {}, ...anak) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', nama);
  for (const [k, v] of Object.entries(atr)) n.setAttribute(k, v);
  n.append(...anak);
  return n;
};

// ---------- data ----------
const pengukur = document.createElement('canvas').getContext('2d');
function lebarTeks(teks, tag) {
  pengukur.font = `${tag ? 700 : 500} 13px Inter, system-ui, sans-serif`;
  return Math.ceil(pengukur.measureText(teks).width);
}

/** Catatan yang ditampilkan. Yang bertag didahulukan; yang belum bertag cukup yang terbaru, sisanya lewat pencarian. */
function pilihCatatan() {
  const kata = cari.value.toLowerCase().split(/\s+/).filter(Boolean);
  const cocok = r => {
    const teks = [namaCatatan(r), ...tagDari(r.isi).map(t => '#' + t)].join(' ').toLowerCase();
    return kata.every(k => teks.includes(k));
  };
  const semuanya = [...semua.values()].filter(r => r.jenis === 'catatan' && !r.isi.buang);
  const urut = semuanya.filter(cocok).sort((a, b) => b.isi.diubah - a.isi.diubah);
  const bertag = urut.filter(r => tagDari(r.isi).length);
  const polos = urut.filter(r => !tagDari(r.isi).length);
  const tampil = [...bertag.slice(0, MAKS_BERTAG), ...polos.slice(0, MAKS_POLOS)];
  return { tampil, sisa: urut.length - tampil.length, semuanya: semuanya.length };
}

function susun() {
  const { tampil, sisa, semuanya } = pilihCatatan();
  const dipakai = semuaTag();
  const lama = simpul;
  for (const t of dipakai.keys()) tagBaru.delete(t);
  simpul = new Map();
  garis = [];
  const taruh = (id, tag, nama) => {
    const teks = potong(nama, 24);
    const l = lama.get(id);
    simpul.set(id, { id, tag, nama, teks, w: lebarTeks(teks, tag) + 26, h: 34, x: l?.x, y: l?.y, n: l?.n });
  };
  for (const t of [...dipakai.keys(), ...tagBaru]) taruh('#' + t, t, '#' + t);
  for (const r of tampil) {
    taruh(r.id, null, namaCatatan(r));
    for (const t of tagDari(r.isi)) garis.push([r.id, '#' + t]);
  }
  if (pilihan && !simpul.has(pilihan)) pilihan = null;
  const adaTag = dipakai.size + tagBaru.size;
  ket.textContent = !semuanya
    ? 'Belum ada catatan.'
    : !adaTag
      ? 'Belum ada tag. Ketuk “Tag baru”, lalu tarik garis dari catatan ke tagnya.'
      : !tampil.length
        ? 'Tidak ada catatan yang cocok.'
        : sisa
          ? `${sisa} catatan lain tidak ditampilkan. Cari judulnya untuk memunculkannya.`
          : 'Tarik garis dari catatan ke tag untuk memasangnya.';
  return lama.size > 0;
}

// ---------- gambar ----------
export function gambarPeta() {
  if (!terbuka) return;
  if (tarik || cubit) {
    perluGambar = true;
    return;
  }
  perluGambar = false;
  const dulu = new Map([...simpul].map(([id, s]) => [id, { x: s.x, y: s.y }]));
  const lanjut = susun();
  const kotak = svg.getBoundingClientRect();
  tata([...simpul.values()], garis, kotak.width / kotak.height || 1, lanjut ? 60 : 200);
  pasangSimpul();
  gambarPanel();
  if (!digeser) paskan();
  gerakkan(dulu);
}

function pasangSimpul() {
  const fokus = document.activeElement?.closest?.('.simpul')?.dataset.id;
  wadahGaris.replaceChildren(...garis.map(([a, b]) => elSvg('line', { 'data-a': a, 'data-b': b })));
  wadahSimpul.replaceChildren(
    ...[...simpul.values()].map(s => {
      s.n = elSvg(
        'g',
        {
          class: s.tag ? 'simpul tag' : 'simpul',
          'data-id': s.id,
          tabindex: 0,
          role: 'button',
          'aria-label': s.tag ? `Tag ${s.tag}` : `Catatan ${s.nama}`,
        },
        elSvg('rect', { x: -s.w / 2, y: -s.h / 2, width: s.w, height: s.h, rx: s.tag ? s.h / 2 : 8 }),
        elSvg('text', { 'text-anchor': 'middle', dy: '.35em' }, s.teks),
      );
      return s.n;
    }),
  );
  if (fokus) simpul.get(fokus)?.n.focus({ preventScroll: true });
  tandai();
}

/** Pindahkan simpul dari tempat lamanya dengan halus, kecuali pengguna meminta gerakan dikurangi. */
function gerakkan(dulu) {
  cancelAnimationFrame(bingkai);
  const mulai = performance.now();
  const lama = tenang.matches ? 0 : 260;
  const taruh = bagian => {
    const p = s => {
      const d = dulu.get(s.id);
      return d?.x === undefined ? s : { x: d.x + (s.x - d.x) * bagian, y: d.y + (s.y - d.y) * bagian };
    };
    for (const s of simpul.values()) s.n.setAttribute('transform', `translate(${p(s).x} ${p(s).y})`);
    for (const g of wadahGaris.children) {
      const a = p(simpul.get(g.dataset.a));
      const b = p(simpul.get(g.dataset.b));
      for (const [k, v] of [
        ['x1', a.x],
        ['y1', a.y],
        ['x2', b.x],
        ['y2', b.y],
      ])
        g.setAttribute(k, v);
    }
  };
  const langkah = kini => {
    const t = lama ? Math.min(1, Math.max(0, kini - mulai) / lama) : 1;
    taruh(1 - (1 - t) ** 3);
    if (t < 1) bingkai = requestAnimationFrame(langkah);
  };
  langkah(mulai);
}

/** Terangkan simpul yang dipilih beserta tetangganya. */
function tandai() {
  const dekat = new Set([pilihan]);
  for (const [a, b] of garis) {
    if (a === pilihan) dekat.add(b);
    if (b === pilihan) dekat.add(a);
  }
  for (const s of simpul.values()) {
    s.n.classList.toggle('dipilih', s.id === pilihan);
    s.n.classList.toggle('redup', !!pilihan && !dekat.has(s.id));
  }
  for (const g of wadahGaris.children)
    g.classList.toggle('redup', !!pilihan && g.dataset.a !== pilihan && g.dataset.b !== pilihan);
}

const terapkanSudut = () => isiPeta.setAttribute('transform', `translate(${sudut.x} ${sudut.y}) scale(${sudut.k})`);
/** Tampilkan seluruh peta, tapi tidak sampai tulisannya terlalu kecil. */
function paskan() {
  const { width, height } = svg.getBoundingClientRect();
  const s = [...simpul.values()];
  if (!s.length || !width) return;
  const kiri = Math.min(...s.map(a => a.x - a.w / 2));
  const kanan = Math.max(...s.map(a => a.x + a.w / 2));
  const atas = Math.min(...s.map(a => a.y - a.h / 2));
  const bawah = Math.max(...s.map(a => a.y + a.h / 2));
  const k = Math.max(0.5, Math.min(1.15, (width - 24) / (kanan - kiri), (height - 24) / (bawah - atas)));
  sudut = { k, x: width / 2 - ((kiri + kanan) / 2) * k, y: height / 2 - ((atas + bawah) / 2) * k };
  terapkanSudut();
}
function perbesar(x, y, kali) {
  const k = Math.max(0.25, Math.min(2.5, sudut.k * kali));
  const r = k / sudut.k;
  sudut = { k, x: x - (x - sudut.x) * r, y: y - (y - sudut.y) * r };
  digeser = true;
  terapkanSudut();
}

// ---------- keterangan simpul yang dipilih ----------
function pilih(id) {
  pilihan = id;
  tandai();
  gambarPanel();
}
function gambarPanel() {
  const s = simpul.get(pilihan);
  panel.hidden = !s;
  if (!s) return;
  if (s.tag) {
    const n = semuaTag().get(s.tag)?.length || 0;
    return panel.replaceChildren(
      el(
        'div',
        { class: 'peta-nama' },
        el('strong', {}, s.nama),
        el('small', {}, n ? `${n} catatan` : 'Belum tersimpan sampai ada catatannya'),
      ),
      el(
        'div',
        { class: 'tombol' },
        el('button', { type: 'button', class: 'garis', onclick: () => gantiNama(s.tag) }, 'Ganti nama'),
        el('button', { type: 'button', class: 'garis', onclick: () => hapusTag(s.tag) }, 'Hapus tag'),
      ),
    );
  }
  const tag = tagDari(semua.get(s.id).isi);
  panel.replaceChildren(
    el('div', { class: 'peta-nama' }, el('strong', {}, s.nama), !tag.length && el('small', {}, 'Belum bertag')),
    (tag.length > 0 &&
      el(
        'div',
        { class: 'tag-pilihan' },
        tag.map(t =>
          el(
            'button',
            { type: 'button', class: 'tag-chip', 'aria-label': `Lepas tag ${t}`, onclick: () => lepas(s.id, t) },
            '#' + t,
            el('span', { 'aria-hidden': 'true' }, '×'),
          ),
        ),
      )) ||
      '',
    el(
      'div',
      { class: 'tombol' },
      el('a', { class: 'garis', href: alamat(s.id) }, 'Buka catatan'),
      el(
        'button',
        { type: 'button', class: 'garis', onclick: () => pilihTag(s.id, potong(s.nama, 60), [...tagBaru]) },
        'Pilih tag',
      ),
    ),
  );
}

// ---------- mengubah tag ----------
const sebut = id => potong(namaCatatan(semua.get(id)), 30);
async function hubungkan(id, tag) {
  if (!semua.has(id)) return;
  if (punyaTag(semua.get(id).isi, tag)) return kabar(`“${sebut(id)}” sudah bertag #${tag}.`);
  await pasangTag(id, tag);
  kabar(`“${sebut(id)}” diberi tag #${tag}.`, 'Urungkan', () => lepas(id, tag, true));
}
/** Tag yang kehilangan catatan terakhirnya tetap di peta dulu, supaya gampang dipasang lagi. */
async function lepas(id, tag, diam) {
  tagBaru.add(tag);
  await pasangTag(id, tag, false);
  if (!diam) kabar(`Tag #${tag} dilepas.`, 'Urungkan', () => pasangTag(id, tag));
}
async function buatTag() {
  const t = rapikanTag((await isian('Tag baru', '', 'Buat')) || '');
  if (!t) return;
  if (!semuaTag().has(t)) tagBaru.add(t);
  pilihan = null;
  gambarPeta();
  kabar(`Tarik garis dari catatan ke #${t} supaya tagnya tersimpan.`);
}
async function gantiNama(lama) {
  const baru = rapikanTag((await isian('Ganti nama tag', lama, 'Simpan')) || '');
  if (!baru || baru === lama) return;
  if (
    semuaTag().has(baru) &&
    !(await tanya(
      `Gabungkan ke #${baru}?`,
      `Tag itu sudah ada. Semua catatan #${lama} akan memakai #${baru}.`,
      'Gabungkan',
    ))
  )
    return;
  if (tagBaru.delete(lama)) tagBaru.add(baru);
  pilihan = '#' + baru;
  const s = simpul.get('#' + lama);
  if (s && !simpul.has(pilihan)) simpul.set(pilihan, { ...s, id: pilihan }); // tetap di tempatnya
  await gantiTag(lama, baru);
  gambarPeta();
}
async function hapusTag(tag) {
  const n = semuaTag().get(tag)?.length || 0;
  if (
    n &&
    !(await tanya(
      `Hapus tag #${tag}?`,
      `Tagnya dilepas dari ${n} catatan. Catatannya tidak ikut terhapus.`,
      'Hapus tag',
      true,
    ))
  )
    return;
  const kena = await gantiTag(tag);
  tagBaru.delete(tag);
  gambarPeta();
  if (kena.length)
    kabar(`Tag #${tag} dihapus.`, 'Urungkan', async () => {
      for (const id of kena) await pasangTag(id, tag);
    });
}

// ---------- sentuhan dan tetikus ----------
const diLayar = e => {
  const k = svg.getBoundingClientRect();
  return { x: e.clientX - k.left, y: e.clientY - k.top };
};
const diPeta = p => ({ x: (p.x - sudut.x) / sudut.k, y: (p.y - sudut.y) / sudut.k });

/** Simpul jenis lawannya di bawah penunjuk, dengan sedikit kelonggaran untuk jari. */
function sasaranDi(p, dari) {
  const { x, y } = diPeta(p);
  const longgar = 14 / sudut.k;
  let dekat = null;
  let jarak = Infinity;
  for (const s of simpul.values()) {
    if (!!s.tag === !!dari.tag || Math.abs(s.x - x) > s.w / 2 + longgar || Math.abs(s.y - y) > s.h / 2 + longgar)
      continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < jarak) {
      dekat = s;
      jarak = d;
    }
  }
  return dekat;
}
function batalTarik() {
  garisTarik.setAttribute('visibility', 'hidden');
  svg.classList.remove('menarik');
  tarik?.dari?.n.classList.remove('asal');
  tarik?.sasaran?.n.classList.remove('sasaran');
  tarik = null;
}
function tekan(e) {
  if (e.button > 0) return;
  svg.setPointerCapture(e.pointerId);
  const p = diLayar(e);
  jari.set(e.pointerId, p);
  if (jari.size === 1) {
    tarik = {
      awal: p,
      akhir: p,
      dari: simpul.get(e.target.closest('.simpul')?.dataset.id),
      sasaran: null,
      jalan: false,
    };
  } else if (jari.size === 2) {
    batalTarik();
    cubit = true;
  }
}
function pindah(e) {
  if (!jari.has(e.pointerId)) return;
  const p = diLayar(e);
  const lalu = jari.get(e.pointerId);
  if (cubit) {
    const lain = [...jari].find(([id]) => id !== e.pointerId)?.[1];
    jari.set(e.pointerId, p);
    if (!lain) return;
    perbesar(
      (p.x + lain.x) / 2,
      (p.y + lain.y) / 2,
      Math.hypot(p.x - lain.x, p.y - lain.y) / (Math.hypot(lalu.x - lain.x, lalu.y - lain.y) || 1),
    );
    sudut.x += (p.x - lalu.x) / 2;
    sudut.y += (p.y - lalu.y) / 2;
    return terapkanSudut();
  }
  jari.set(e.pointerId, p);
  if (!tarik) return;
  if (!tarik.jalan && Math.hypot(p.x - tarik.awal.x, p.y - tarik.awal.y) < GESER) return;
  tarik.jalan = true;
  if (!tarik.dari) {
    sudut.x += p.x - tarik.akhir.x;
    sudut.y += p.y - tarik.akhir.y;
    tarik.akhir = p;
    digeser = true;
    return terapkanSudut();
  }
  const { x, y } = diPeta(p);
  const sasaran = sasaranDi(p, tarik.dari);
  for (const [k, v] of [
    ['x1', tarik.dari.x],
    ['y1', tarik.dari.y],
    ['x2', sasaran?.x ?? x],
    ['y2', sasaran?.y ?? y],
    ['visibility', 'visible'],
  ])
    garisTarik.setAttribute(k, v);
  svg.classList.add('menarik');
  tarik.dari.n.classList.add('asal');
  if (sasaran !== tarik.sasaran) {
    tarik.sasaran?.n.classList.remove('sasaran');
    sasaran?.n.classList.add('sasaran');
    tarik.sasaran = sasaran;
  }
}
function lepasJari(e) {
  if (!jari.delete(e.pointerId)) return;
  const t = tarik;
  batalTarik();
  if (!jari.size) cubit = null;
  if (t && e.type === 'pointerup') {
    if (!t.jalan) pilih(t.dari && t.dari.id !== pilihan ? t.dari.id : null);
    else if (t.dari && t.sasaran) hubungkan(...(t.dari.tag ? [t.sasaran.id, t.dari.tag] : [t.dari.id, t.sasaran.tag]));
  }
  if (perluGambar && !jari.size) gambarPeta();
}

// ---------- layar ----------
export function siapkanPeta() {
  layar = $('#peta');
  cari = el('input', {
    type: 'search',
    placeholder: 'Cari catatan atau tag',
    autocomplete: 'off',
    'aria-label': 'Cari catatan atau tag',
    oninput: () => {
      digeser = false;
      gambarPeta();
    },
  });
  garisTarik = elSvg('line', { class: 'tarikan', visibility: 'hidden' });
  wadahGaris = elSvg('g');
  wadahSimpul = elSvg('g');
  isiPeta = elSvg('g', {}, wadahGaris, garisTarik, wadahSimpul);
  svg = elSvg('svg', { class: 'peta-gambar', role: 'group', 'aria-label': 'Peta catatan dan tag' }, isiPeta);
  panel = el('div', { class: 'peta-panel', hidden: true });
  ket = el('p', { class: 'peta-ket' });
  layar.replaceChildren(
    el(
      'header',
      { class: 'peta-kepala' },
      el('a', { class: 'kembali', href: '#/catatan' }, ikon('kembali'), el('span', {}, 'Catatan')),
      el('h1', {}, 'Peta tag'),
      el('button', { type: 'button', class: 'garis', onclick: buatTag }, 'Tag baru'),
    ),
    el('label', { class: 'cari' }, ikon('cari'), cari),
    ket,
    svg,
    panel,
  );
  svg.addEventListener('pointerdown', tekan);
  svg.addEventListener('pointermove', pindah);
  svg.addEventListener('pointerup', lepasJari);
  svg.addEventListener('pointercancel', lepasJari);
  svg.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      const p = diLayar(e);
      perbesar(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    },
    { passive: false },
  );
  svg.addEventListener('dblclick', () => {
    digeser = false;
    paskan();
  });
  svg.addEventListener('keydown', e => {
    const id = e.target.closest('.simpul')?.dataset.id;
    if (!id || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    pilih(id === pilihan ? null : id);
  });
  svg.addEventListener('click', e => {
    if (!e.detail) pilih(e.target.closest('.simpul')?.dataset.id || null);
  }); // pembaca layar
  let tunggu;
  saatUbah(() => {
    clearTimeout(tunggu);
    tunggu = setTimeout(gambarPeta, 60);
  });
  new ResizeObserver(() => {
    if (terbuka && !digeser) paskan();
  }).observe(svg);
}
export function bukaPeta() {
  layar.hidden = false;
  if (terbuka) return;
  terbuka = true;
  digeser = false;
  gambarPeta();
}
export function tutupPeta() {
  if (!terbuka) return;
  terbuka = false;
  layar.hidden = true;
  jari.clear();
  cubit = null;
  batalTarik();
  cancelAnimationFrame(bingkai);
}

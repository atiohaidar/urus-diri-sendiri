// Pembantu kecil untuk layar.
export { tgl, dariTgl, geser, fmt } from './tanggal.js';
export const $ = (s, akar = document) => akar.querySelector(s);

/** el('button', { class: 'x', onclick }, 'teks', simpul) — teks selalu dipasang sebagai teks, bukan HTML. */
export function el(nama, atr = {}, ...anak) {
  const n = document.createElement(nama);
  for (const [k, v] of Object.entries(atr)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...anak.flat().filter(x => x !== null && x !== undefined && x !== false));
  return n;
}
export function ikon(nama, kelas = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  s.setAttribute('class', 'ikon ' + kelas);
  s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', '#i-' + nama);
  s.append(u);
  return s;
}

let hilang;
export function kabar(teks, aksi, saat, lama = aksi ? 7000 : 3500) {
  const k = $('#kabar');
  k.replaceChildren(
    teks,
    ...(aksi
      ? [
          el(
            'button',
            {
              type: 'button',
              onclick: () => {
                k.hidden = true;
                saat();
              },
            },
            aksi,
          ),
        ]
      : []),
  );
  k.hidden = false;
  clearTimeout(hilang);
  hilang = setTimeout(() => {
    k.hidden = true;
  }, lama);
}

/** Dialog yang tertutup oleh Esc, ketukan di luar, dan tombol kembali HP. */
export function dialog(kelas, isi, jangkar) {
  const d = el('dialog', { class: kelas }, isi);
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => {
    if (e.target === d) d.close();
  });
  d.showModal();
  if (jangkar && matchMedia('(min-width: 860px)').matches) {
    const r = jangkar.getBoundingClientRect ? jangkar.getBoundingClientRect() : jangkar;
    const w = d.offsetWidth;
    const h = d.offsetHeight;
    d.classList.add('dekat');
    d.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    d.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - h - 8)) + 'px';
  }
  return d;
}

/** Daftar pilihan. opsi: { teks, ikon, aktif, bahaya, saat } atau null untuk pemisah. */
export function menu(jangkar, judul, opsi) {
  const d = dialog(
    'menu',
    [
      judul && el('h2', {}, judul),
      ...opsi.map(o =>
        o
          ? el(
              'button',
              {
                type: 'button',
                class: o.bahaya && 'bahaya',
                'aria-current': o.aktif && 'true',
                onclick: () => {
                  d.close();
                  o.saat();
                },
              },
              o.ikon && ikon(o.ikon),
              el('span', {}, o.teks),
              o.angka !== undefined && el('small', {}, String(o.angka)),
            )
          : el('hr'),
      ),
    ],
    jangkar,
  );
  return d;
}

export function tanya(judul, isi, ya, bahaya) {
  return new Promise(ok => {
    let hasil = false;
    const d = dialog('tanya', [
      el('h2', {}, judul),
      isi && el('p', {}, isi),
      el(
        'div',
        { class: 'tombol' },
        el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'),
        el(
          'button',
          {
            type: 'button',
            class: bahaya ? 'utama bahaya' : 'utama',
            onclick: () => {
              hasil = true;
              d.close();
            },
          },
          ya,
        ),
      ),
    ]);
    d.addEventListener('close', () => ok(hasil));
  });
}
export function isian(judul, awal, ya) {
  return new Promise(ok => {
    let hasil = null;
    const i = el('input', { type: 'text', maxlength: '60', autocomplete: 'off', 'aria-label': judul });
    i.value = awal;
    const d = dialog(
      'tanya',
      el(
        'form',
        {
          onsubmit: e => {
            e.preventDefault();
            hasil = i.value.trim() || null;
            d.close();
          },
        },
        el('h2', {}, judul),
        i,
        el(
          'div',
          { class: 'tombol' },
          el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'),
          el('button', { class: 'utama' }, ya),
        ),
      ),
    );
    d.addEventListener('close', () => ok(hasil));
    i.focus();
    i.select();
  });
}

// Pesan "wajib diisi" bawaan browser mengikuti bahasa browser, jadi bisa berbahasa Inggris.
document.addEventListener(
  'invalid',
  e => {
    const i = e.target;
    i.setCustomValidity('');
    if (i.validity.valueMissing) i.setCustomValidity('Isi dulu bagian ini.');
    else if (i.validity.typeMismatch) i.setCustomValidity('Tulis alamat email yang lengkap.');
  },
  true,
);
document.addEventListener('input', e => e.target.setCustomValidity?.(''), true);
document.addEventListener(
  'click',
  e => {
    for (const i of e.target.closest?.('button')?.form?.elements || []) i.setCustomValidity?.('');
  },
  true,
);

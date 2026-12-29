// Cari di dalam catatan yang sedang terbuka. Hasilnya diwarnai tanpa mengubah isi catatan (CSS Custom Highlight).
import { $ } from './ui.js';

const bisa = typeof Highlight === 'function' && !!CSS.highlights;
const MAKS = 2000;
let editor;
let temuan = [];
let kini = -1;
let pewaktu;

/** Bandingkan tanpa beda huruf besar-kecil, dengan panjang teks yang tetap supaya posisinya tidak bergeser. */
const kecil = s => {
  const k = s.toLowerCase();
  return k.length === s.length
    ? k
    : [...s]
        .map(c => {
          const x = c.toLowerCase();
          return x.length === c.length ? x : c;
        })
        .join('');
};

function cari() {
  const q = kecil($('#cari-dalam').value.trim());
  temuan = [];
  if (q)
    for (const b of editor.el.children) {
      const s = kecil(b.textContent);
      for (let i = s.indexOf(q); i >= 0 && temuan.length < MAKS; i = s.indexOf(q, i + q.length))
        temuan.push([b, i, i + q.length]);
    }
}
function warnai(lompat) {
  if (bisa) {
    CSS.highlights.set('cari', new Highlight(...temuan.filter((_, i) => i !== kini).map(t => editor.rentang(...t))));
    CSS.highlights.set('cari-kini', new Highlight(...(kini >= 0 ? [editor.rentang(...temuan[kini])] : [])));
  }
  const ada = $('#cari-dalam').value.trim();
  $('#cari-jumlah').textContent = !ada
    ? ''
    : temuan.length
      ? `${kini + 1} dari ${temuan.length}${temuan.length === MAKS ? '+' : ''}`
      : 'Tidak ada';
  $('#cari-naik').disabled = $('#cari-turun').disabled = temuan.length < 2;
  if (lompat && kini >= 0) {
    const r = editor.rentang(...temuan[kini], true).getBoundingClientRect();
    const k = $('#kertas');
    const w = k.getBoundingClientRect();
    if (r.top < w.top + 24 || r.bottom > w.bottom - 48) k.scrollTop += r.top - w.top - k.clientHeight / 3;
  }
}
function ke(n) {
  if (temuan.length) {
    kini = (n + temuan.length) % temuan.length;
    warnai(true);
  }
}
function ulang(lompat) {
  const lama = temuan[kini];
  cari();
  // Saat isi berubah, tetap di temuan yang sama; saat kata dicari baru, mulai dari yang pertama.
  const i = !lompat && lama ? temuan.findIndex(t => t[0] === lama[0] && t[1] >= lama[1]) : 0;
  kini = temuan.length ? Math.max(0, i) : -1;
  warnai(lompat);
}

export const cariTerbuka = () => !$('#cari-bilah').hidden;
export function bukaCari(kata, fokus = true) {
  $('#cari-bilah').hidden = false;
  if (kata !== undefined) $('#cari-dalam').value = kata;
  if (fokus) $('#cari-dalam').select();
  ulang(true);
}
export function tutupCari(kembali) {
  if (!cariTerbuka()) return;
  const t = temuan[kini];
  $('#cari-bilah').hidden = true;
  temuan = [];
  kini = -1;
  if (bisa) {
    CSS.highlights.delete('cari');
    CSS.highlights.delete('cari-kini');
  }
  if (kembali && editor.aktif) editor.fokus(t && { b: [...editor.el.children].indexOf(t[0]), o: t[2] });
}
/** Isi catatan berubah selagi bilah cari terbuka. */
export function segarkanCari() {
  if (cariTerbuka()) {
    clearTimeout(pewaktu);
    pewaktu = setTimeout(() => cariTerbuka() && ulang(false), 150);
  }
}

export function siapkanCari(e) {
  editor = e;
  $('#cari-dalam').addEventListener('input', () => ulang(true));
  $('#cari-dalam').addEventListener('keydown', x => {
    if (x.key === 'Enter') {
      x.preventDefault();
      ke(kini + (x.shiftKey ? -1 : 1));
    } else if (x.key === 'Escape') {
      x.preventDefault();
      tutupCari(true);
    }
  });
  for (const [id, n] of [
    ['#cari-naik', -1],
    ['#cari-turun', 1],
  ]) {
    $(id).addEventListener('mousedown', x => x.preventDefault());
    $(id).addEventListener('click', () => ke(kini + n));
  }
  $('#cari-tutup').addEventListener('click', () => tutupCari());
  addEventListener('keydown', x => {
    if (
      (x.ctrlKey || x.metaKey) &&
      !x.shiftKey &&
      !x.altKey &&
      x.key.toLowerCase() === 'f' &&
      document.body.dataset.layar === 'catatan' &&
      !document.querySelector('dialog[open]')
    ) {
      x.preventDefault();
      bukaCari();
    }
  });
}

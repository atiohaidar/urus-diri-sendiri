// Riwayat Check-in Maghrib: yang sudah ditulis, terbaru di atas.
import { semua } from './simpan.js';
import { alamatFoto } from './sinkron.js';
import { el, dialog, dariTgl, geser, fmt } from './ui.js';

const tanggal = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const terisi = isi => !!(isi?.berhasil?.trim() || isi?.hambatan?.trim() || isi?.besok?.trim());
export const idFoto = isi => Object.keys(isi?.foto || {}).sort();

export function gambarFoto(id, kelas) {
  const g = el('img', { alt: 'Foto hari ini', class: kelas });
  alamatFoto(id).then(u => { g.src = u; }, () => { g.alt = 'Foto belum bisa dimuat'; });
  return g;
}

/** Prioritas yang ditetapkan untuk besoknya: tugas bertanggal besok, atau daftar dari aplikasi lama. */
function rencana(h, isi) {
  if (isi.rencana) return isi.rencana.split('\n');
  const b = geser(h, 1);
  return [...semua.values()].filter(r => r.jenis === 'tugas' && r.isi.tanggal === b).sort((x, y) => x.isi.dibuat - y.isi.dibuat).map(r => r.isi.teks);
}

export function bukaRiwayat() {
  const data = [...semua.values()].filter(r => r.jenis === 'hari' && (terisi(r.isi) || r.isi.kerja || idFoto(r.isi).length)).sort((a, b) => a.id < b.id ? 1 : -1);
  const daftar = el('div', { class: 'riwayat' }), lagi = el('button', { type: 'button', class: 'garis', onclick: () => tambah() }, 'Lihat yang lebih lama');
  const d = dialog('lembaran', el('div', { class: 'aturan' }, el('header', {}, el('h1', {}, 'Riwayat check-in'), el('button', { type: 'button', class: 'polos', onclick: () => d.close() }, 'Selesai')), daftar, lagi));
  let n = 0;
  function tambah() {
    daftar.append(...data.slice(n, n += 30).map(({ id, isi }) => {
      const h = id.slice(5), r = rencana(h, isi), bagian = (t, x) => x?.trim() && [el('dt', {}, t), el('dd', {}, x.trim())];
      return el('article', {},
        el('a', { href: '#/hari/' + h, onclick: () => d.close() }, tanggal(dariTgl(h))),
        el('dl', {}, bagian('Kemenangan', isi.berhasil), bagian('Hambatan', isi.hambatan), bagian('Prioritas besoknya', r.join('\n')), bagian('Perubahan kecil', isi.besok), bagian('Yang selesai hari itu', isi.kerja)),
        idFoto(isi).length > 0 && el('div', { class: 'foto-hari' }, idFoto(isi).map(f => gambarFoto(f))),
        (isi.tautan || '').split('\n').filter(u => /^https?:\/\//.test(u)).map(u => el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', class: 'tautan' }, 'Buka foto lama')));
    }));
    lagi.hidden = n >= data.length;
  }
  tambah();
  if (!data.length) daftar.append(el('p', {}, 'Belum ada. Check-in pertamamu akan muncul di sini.'));
}

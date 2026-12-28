// Halaman "Hari ini": tugas, rutin, dan Check-in Maghrib. Satu halaman per tanggal.
import { semua, tulis, hapus, idBaru, saatUbah } from './simpan.js';
import { catatanBaru, simpanGambar, terakhir } from './catatan.js';
import { status, saatStatus } from './sinkron.js';
import { bukaRiwayat, gambarFoto, idFoto, terisi } from './riwayat.js';
import { Naskah } from './naskah.js';
import { $, el, ikon, tgl, dariTgl, geser, fmt, dialog, tanya, kabar } from './ui.js';

const panjang = fmt({ weekday: 'long', day: 'numeric', month: 'long' }), tahun = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'], URUT = [1, 2, 3, 4, 5, 6, 0];
const TANYA = [
  ['berhasil', 'Kemenangan hari ini', 'Apa yang kamu syukuri?'],
  ['hambatan', 'Hambatan', 'Apa yang menahanmu?'],
  ['besok', 'Satu perubahan kecil', 'Apa yang 1% lebih baik?'],
];
const ALASAN = ['Malas', 'Lelah', 'Sakit', 'Sibuk', 'Distraksi'], MAKS_FOTO = 3, JAM_CEKIN = 17;

let tandaiAlasan = () => {}, hari = tgl(), naskah = null, kolom = {}, terbuka = false;
const idHari = h => 'hari-' + h;
const isiHari = h => semua.get(idHari(h))?.isi || {};
const jenis = j => [...semua.values()].filter(r => r.jenis === j);

const terjadwal = (isi, h) => h >= isi.mulai && !(isi.arsip && h >= isi.arsip) && (!isi.hari?.length || isi.hari.includes(dariTgl(h).getDay()));

/** Berapa kali berturut-turut dijalankan. Hari ini yang belum dicentang tidak memutusnya. */
function beruntun(r, h) {
  let n = 0;
  for (let i = 0, d = h; i < 1000 && d >= r.isi.mulai; i++, d = geser(d, -1)) {
    if (!terjadwal(r.isi, d)) continue;
    if (isiHari(d).cek?.[r.id]) n++; else if (d !== h) break;
  }
  return n;
}

function tugasHari(h) {
  const kini = tgl();
  return jenis('tugas').filter(({ isi }) => isi.selesai ? isi.selesai === h : h === kini ? isi.tanggal <= h : isi.tanggal === h)
    .sort((a, b) => (a.isi.selesai ? 1 : 0) - (b.isi.selesai ? 1 : 0) || a.isi.dibuat - b.isi.dibuat);
}

function centang(id, label, on, saat, ...ekor) {
  const c = el('input', { type: 'checkbox', 'data-k': id }); c.checked = on;
  c.addEventListener('change', () => saat(c.checked));
  return el('li', {}, el('label', {}, c, el('span', {}, label)), ...ekor);
}

/** Sesudah jam 17, ajak menutup hari. */
const waktunya = () => hari === tgl() && new Date().getHours() >= JAM_CEKIN && localStorage.cekin !== 'sembunyi';
const jam = fmt({ hour: '2-digit', minute: '2-digit' }), pendek = fmt({ weekday: 'short', day: 'numeric' });
const namaPendek = h => { const k = tgl(); return h === k ? 'Hari ini' : h === geser(k, 1) ? 'Besok' : h === geser(k, -1) ? 'Kemarin' : pendek(dariTgl(h)); };

function gambarCekin(tugas, rutin, cek) {
  const depan = hari > tgl(), sudah = terisi(isiHari(hari));
  $('#h-cekin').hidden = depan || localStorage.cekin === 'sembunyi';
  // Tetap di tempat sesudah diisi, supaya halaman tidak melompat selagi menulis dan jelas sudah selesai.
  $('#h-ajak').hidden = !waktunya() || $('#h-cekin').hidden;
  $('#h-ajak').toggleAttribute('data-sudah', sudah);
  $('#h-ajak span').replaceChildren(el('b', {}, sudah ? 'Check-in hari ini sudah tersimpan' : 'Check-in Maghrib'), sudah ? 'Masih bisa ditambah kapan saja.' : 'Luangkan waktu sebentar untuk menutup harimu.');
  $('#h-simpan').textContent = sudah ? 'Tersimpan otomatis, ' + jam(new Date(isiHari(hari).diubah || Date.now())) : 'Tidak perlu menekan simpan. Isi seperlunya saja.';
  const selesai = tugas.filter(r => r.isi.selesai).length, jalan = rutin.filter(r => cek[r.id]).length;
  $('#h-capaian').textContent = [tugas.length && `${selesai} dari ${tugas.length} tugas`, rutin.length && `${jalan} dari ${rutin.length} rutin`].filter(Boolean).join(' dan ') + ' selesai.';
  $('#h-capaian').hidden = !tugas.length && !rutin.length;
  $('#h-rencana').replaceChildren(...jenis('tugas').filter(r => r.isi.tanggal === geser(hari, 1)).sort((a, b) => a.isi.dibuat - b.isi.dibuat).map(r =>
    el('li', {}, el('span', {}, r.isi.teks), el('button', { type: 'button', class: 'ikon-btn', 'aria-label': 'Ubah prioritas ' + r.isi.teks, onclick: () => ubahTugas(r.id) }, ikon('lain')))));
  const foto = idFoto(isiHari(hari)), wadah = $('#h-foto');
  if (wadah.dataset.isi !== hari + foto) {
    wadah.dataset.isi = hari + foto;
    wadah.replaceChildren(...foto.map(id => el('button', { type: 'button', 'aria-label': 'Lihat foto', onclick: () => lihatFoto(id) }, gambarFoto(id))));
  }
  $('#h-foto-tambah').hidden = foto.length >= MAKS_FOTO;
}
const ubahFoto = (h, f) => { const isi = isiHari(h), foto = { ...isi.foto }; f(foto); return tulis(idHari(h), 'hari', { ...isi, foto }); };
function lihatFoto(id) {
  const h = hari, d = dialog('lihat-foto', [gambarFoto(id), el('div', { class: 'tombol' },
    el('button', { type: 'button', class: 'polos bahaya', onclick: () => { d.close(); ubahFoto(h, f => { delete f[id]; }); kabar('Foto dilepas.', 'Urungkan', () => ubahFoto(h, f => { f[id] = 1; })); } }, 'Buang'),
    el('span', { class: 'sela' }), el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Tutup'))]);
}
async function tambahFoto(files) {
  const h = hari, sisa = MAKS_FOTO - idFoto(isiHari(h)).length;
  if (files.length > sisa) kabar(`Paling banyak ${MAKS_FOTO} foto per hari.`);
  const id = await simpanGambar(files.slice(0, sisa));
  if (id.length) await ubahFoto(h, f => id.forEach(i => { f[i] = 1; }));
}

function gambar() {
  const wadah = $('#hari');
  if (wadah.hidden) return;
  const kini = tgl(), fokus = document.activeElement?.dataset?.k, atas = wadah.scrollTop;
  $('#h-nama').textContent = hari === kini ? 'Hari ini' : hari === geser(kini, -1) ? 'Kemarin' : hari === geser(kini, 1) ? 'Besok' : (hari.slice(0, 4) === kini.slice(0, 4) ? panjang : tahun)(dariTgl(hari));
  $('#h-tanggal').textContent = (hari.slice(0, 4) === kini.slice(0, 4) ? panjang : tahun)(dariTgl(hari));
  $('#h-tanggal').hidden = $('#h-tanggal').textContent === $('#h-nama').textContent;
  $('#h-kini').hidden = hari === kini || hari === geser(kini, 1) || hari === geser(kini, -1);
  $('#h-lalu span').textContent = namaPendek(geser(hari, -1)); $('#h-nanti span').textContent = namaPendek(geser(hari, 1));
  const kecil = isiHari(geser(hari, -1)).besok?.trim();
  $('#h-kecil').hidden = !kecil;
  if (kecil) $('#h-kecil').replaceChildren(el('span', {}, hari > kini ? 'Niat yang kamu tulis untuk besok' : 'Niat dari kemarin'), kecil);

  const tugas = tugasHari(hari);
  $('#h-tugas').replaceChildren(...tugas.map(r => centang(r.id, r.isi.teks, !!r.isi.selesai,
    on => tulis(r.id, 'tugas', { ...semua.get(r.id).isi, selesai: on ? hari : null }),
    !r.isi.selesai && r.isi.tanggal < hari && el('small', {}, 'dari ' + fmt({ day: 'numeric', month: 'short' })(dariTgl(r.isi.tanggal))),
    el('button', { type: 'button', class: 'ikon-btn', 'aria-label': 'Ubah tugas ' + r.isi.teks, onclick: () => ubahTugas(r.id) }, ikon('lain')))));

  $('#h-tanpa-alarm').hidden = hari <= kini;
  const cek = isiHari(hari).cek || {};
  const rutin = jenis('rutin').filter(r => terjadwal(r.isi, hari)).sort((a, b) => (a.isi.jam || '99').localeCompare(b.isi.jam || '99') || a.isi.nama.localeCompare(b.isi.nama, 'id'));
  $('#h-rutin').replaceChildren(...rutin.map(r => {
    const n = beruntun(r, hari);
    return centang(r.id, r.isi.nama, !!cek[r.id], on => {
      const isi = isiHari(hari), c = { ...isi.cek };
      if (on) c[r.id] = 1; else delete c[r.id];
      tulis(idHari(hari), 'hari', { ...isi, cek: c });
    }, r.isi.jam && el('time', {}, r.isi.jam), n > 1 && el('small', { title: 'Berturut-turut' }, n + '×'),
    el('button', { type: 'button', class: 'ikon-btn', 'aria-label': 'Ubah rutin ' + r.isi.nama, onclick: () => ubahRutin(r.id) }, ikon('lain')));
  }));
  $('#h-rutin-kosong').hidden = rutin.length > 0;
  gambarCekin(tugas, rutin, cek);
  const kartu = hari === kini ? terakhir(3) : [];
  $('#h-terakhir').replaceChildren(...kartu); $('#h-bagian-catatan').hidden = !kartu.length;
  $('#baru-cepat').hidden = hari !== kini;
  $('#h-aman').hidden = status.kode !== 'lokal' || hari !== kini || ![...semua.values()].some(r => r.id !== 'c-selamat-datang');
  wadah.scrollTop = atas;
  if (fokus) wadah.querySelector(`[data-k="${CSS.escape(fokus)}"]`)?.focus({ preventScroll: true });
}

function ubahTugas(id) {
  const r = semua.get(id), i = el('input', { type: 'text', 'aria-label': 'Tugas', maxlength: '500' }), t = el('input', { type: 'date', 'aria-label': 'Tanggal' });
  i.value = r.isi.teks; t.value = r.isi.tanggal;
  const d = dialog('tanya', el('form', { onsubmit: e => {
    e.preventDefault(); d.close();
    if (i.value.trim() && semua.has(id)) tulis(id, 'tugas', { ...semua.get(id).isi, teks: i.value.trim(), tanggal: t.value || r.isi.tanggal });
    if (t.value && t.value !== r.isi.tanggal) kabar(`Dipindah ke ${panjang(dariTgl(t.value))}.`, 'Lihat', () => ke(t.value));
  } }, el('h2', {}, 'Ubah tugas'), i, el('label', { class: 'isian' }, 'Untuk tanggal', t), el('p', { class: 'redup' }, 'Muncul di halaman tanggal itu, tanpa alarm.'), el('div', { class: 'tombol' },
    el('button', { type: 'button', class: 'polos bahaya', onclick: () => { d.close(); hapusTugas(id); } }, 'Hapus'), el('span', { class: 'sela' }), el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'), el('button', { class: 'utama' }, 'Simpan'))));
}
function hapusTugas(id) {
  const { jenis: j, isi } = semua.get(id);
  hapus([id]);
  kabar('Tugas dihapus.', 'Urungkan', () => tulis(idBaru('t'), j, isi));
}

function ubahRutin(id) {
  const lama = semua.get(id)?.isi;
  const nama = el('input', { type: 'text', 'aria-label': 'Nama rutin', maxlength: '120', placeholder: 'Misalnya: baca 10 halaman', required: true }), jam = el('input', { type: 'time', 'aria-label': 'Jam' });
  nama.value = lama?.nama || ''; jam.value = lama?.jam || '';
  const ingat = window.urusAndroid?.ingatRutin(lama);
  const pilih = new Set(lama?.hari?.length ? lama.hari : URUT);
  const tombol = URUT.map(h => el('button', { type: 'button', 'aria-pressed': String(pilih.has(h)), onclick: e => { if (pilih.has(h)) pilih.delete(h); else pilih.add(h); e.currentTarget.setAttribute('aria-pressed', String(pilih.has(h))); } }, HARI[h]));
  const d = dialog('tanya', el('form', { onsubmit: e => {
    e.preventDefault();
    if (!nama.value.trim() || !pilih.size) return;
    d.close();
    const dasar = semua.get(id)?.isi || { mulai: hari < tgl() ? hari : tgl() };
    tulis(id || idBaru('r'), 'rutin', { ...dasar, nama: nama.value.trim(), jam: jam.value, hari: pilih.size === 7 ? [] : [...pilih].sort(), ...ingat?.nilai() });
  } }, el('h2', {}, lama ? 'Ubah rutin' : 'Rutin baru'), nama, el('label', { class: 'isian' }, 'Jam, boleh kosong', jam), el('div', { class: 'pilih-hari', role: 'group', 'aria-label': 'Hari' }, tombol),
  el('button', { type: 'button', class: 'garis', onclick: () => { pilih.clear(); [1, 2, 3, 4, 5].forEach(h => pilih.add(h)); URUT.forEach((h, i) => tombol[i].setAttribute('aria-pressed', String(pilih.has(h)))); } }, 'Hari kerja saja'),
  ingat?.unsur || el('p', { class: 'redup' }, 'Jam hanya untuk mengurutkan. Urus Diri belum bisa membunyikan alarm, jadi untuk obat dan janji penting tetap pasang alarm HP.'),
  el('div', { class: 'tombol' }, lama && el('button', { type: 'button', class: 'polos bahaya', onclick: async () => {
    d.close();
    if (await tanya(`Berhenti dari “${lama.nama}”?`, 'Centang di hari-hari sebelumnya tetap tersimpan.', 'Berhentikan') && semua.has(id)) tulis(id, 'rutin', { ...semua.get(id).isi, arsip: tgl() });
  } }, 'Berhentikan'), el('span', { class: 'sela' }), el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'), el('button', { class: 'utama' }, 'Simpan'))));
  if (!lama) nama.focus();
}

const setinggiIsi = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };

export function bukaHari(h) {
  tutupHari();
  terbuka = true; hari = h || tgl();
  $('#hari').hidden = false; $('#hari').scrollTop = 0;
  const pasang = isi => { for (const [k] of TANYA) if (kolom[k].value !== (isi[k] || '')) { const t = kolom[k], p = t.selectionStart; t.value = isi[k] || ''; if (document.activeElement === t) t.setSelectionRange(p, p); setinggiIsi(t); } tandaiAlasan(); };
  naskah = new Naskah({
    id: idHari(hari), jenis: 'hari',
    baca: () => Object.fromEntries(TANYA.map(([k]) => [k, kolom[k].value]).filter(([k, v]) => v || naskah?.lihat[k])),
    pasang, sibuk: () => Object.values(kolom).some(t => t.susun),
  });
  pasang(naskah.lihat);
  Object.values(kolom).forEach(setinggiIsi); tandaiAlasan();
  $('#h-tugas-baru').value = $('#h-rencana-baru').value = '';
  gambar();
}
export function tutupHari() {
  if (!terbuka) return;
  terbuka = false; naskah.simpan(); naskah.tutup = true; $('#hari').hidden = true;
}
const ke = h => { location.replace(h === tgl() ? '#/hari' : '#/hari/' + h); };

export function siapkanHari() {
  const tugasBaru = el('input', { type: 'text', id: 'h-tugas-baru', placeholder: 'Tambah tugas', maxlength: '500', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'Tambah tugas' });
  const pilihTanggal = el('input', { type: 'date', 'aria-label': 'Pilih tanggal', tabindex: '-1', onchange: e => e.target.value && ke(e.target.value) });
  const rencanaBaru = el('input', { type: 'text', id: 'h-rencana-baru', placeholder: 'Tugas paling penting besok', maxlength: '500', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'Tambah prioritas besok' });
  const pilihFoto = el('input', { type: 'file', id: 'h-foto-pilih', accept: 'image/*', multiple: true, hidden: true, onchange: e => { tambahFoto([...e.target.files]); e.target.value = ''; } });
  const tanyaan = Object.fromEntries(TANYA.map(([k, t, contoh]) => {
    const a = el('textarea', { rows: '1', id: 'h-' + k, maxlength: '20000', placeholder: contoh });
    a.addEventListener('input', () => { setinggiIsi(a); naskah.ketik(); tandaiAlasan(); });
    a.addEventListener('compositionstart', () => { a.susun = true; });
    a.addEventListener('compositionend', () => { a.susun = false; naskah.samakan(); });
    kolom[k] = a;
    return [k, el('label', {}, t, a)];
  }));
  const kata = teks => new RegExp(`(^|[,.\\s]\\s*)${teks}(?=$|[,.\\s])`, 'i');
  // Ditekan lagi, alasannya dilepas.
  const alasan = teks => {
    const a = kolom.hambatan, v = a.value;
    a.value = kata(teks).test(v) ? v.replace(kata(teks), '').replace(/^[,\s]+/, '') : v.trim() ? v.trimEnd() + ', ' + teks.toLowerCase() : teks;
    a.dispatchEvent(new Event('input'));
  };
  tandaiAlasan = () => document.querySelectorAll('.alasan button').forEach(b => b.setAttribute('aria-pressed', String(kata(b.textContent).test(kolom.hambatan.value))));
  $('#hari').append(el('div', { class: 'hari-isi' },
    el('header', { class: 'hari-kepala' },
      el('button', { type: 'button', class: 'hari-judul', 'aria-label': 'Pilih tanggal', onclick: () => { pilihTanggal.value = hari; try { pilihTanggal.showPicker(); } catch { pilihTanggal.focus(); } } }, el('h1', { id: 'h-nama' }), el('span', { id: 'h-tanggal' }), pilihTanggal),
      el('button', { type: 'button', class: 'ikon-btn hp buka-atur', 'aria-label': 'Pengaturan' }, el('span', { class: 'ket' }), ikon('atur'), el('span', { class: 'titik' })),
      el('nav', { class: 'hari-pindah', 'aria-label': 'Pindah hari' },
        el('button', { type: 'button', id: 'h-lalu', onclick: () => ke(geser(hari, -1)) }, ikon('kembali'), el('span')),
        el('button', { type: 'button', id: 'h-kini', onclick: () => ke(tgl()) }, 'Hari ini'),
        el('button', { type: 'button', id: 'h-nanti', onclick: () => ke(geser(hari, 1)) }, el('span'), ikon('lanjut')))),
    el('button', { type: 'button', class: 'tulis-cepat', id: 'baru-cepat', onclick: catatanBaru }, ikon('tulis'), 'Tulis catatan'),
    el('button', { type: 'button', class: 'ajak', id: 'h-ajak', hidden: true, onclick: () => { $('#h-cekin').scrollIntoView({ block: 'start' }); kolom.berhasil.focus({ preventScroll: true }); } },
      el('span'), ikon('lanjut')),
    el('p', { class: 'niat', id: 'h-kecil', hidden: true }),
    el('div', { id: 'h-bagian-catatan', class: 'terakhir' }, el('div', { class: 'judul-baris' }, el('h2', {}, 'Catatan terakhir'), el('a', { class: 'polos', href: '#/catatan' }, 'Lihat semua')), el('div', { id: 'h-terakhir' })),
    el('div', { class: 'aman', id: 'h-aman', hidden: true }, el('p', {}, el('b', {}, 'Sudah tersimpan, tapi baru di perangkat ini.'), ' Kalau hilang atau rusak, tulisanmu ikut hilang. Dengan akun, ada salinannya dan bisa dibuka dari laptop atau HP lain.'), el('div', { class: 'tombol kiri' }, el('a', { class: 'garis', href: '#/daftar' }, 'Buat akun'), el('a', { class: 'polos', href: '#/masuk' }, 'Masuk'))),
    el('div', { class: 'dua' }, el('div', {},
    el('section', {}, el('h2', {}, 'Tugas'), el('ul', { class: 'cek', id: 'h-tugas' }),
      el('form', { class: 'tambah', onsubmit: e => {
        e.preventDefault();
        const teks = tugasBaru.value.trim(); if (!teks) return;
        tugasBaru.value = '';
        const id = idBaru('t');
        tulis(id, 'tugas', { teks, tanggal: hari, selesai: null, dibuat: Date.now() });
        kabar(`Dicatat untuk ${namaPendek(hari) === 'Hari ini' ? 'hari ini' : panjang(dariTgl(hari))}, tanpa alarm.`, 'Ganti tanggal', () => semua.has(id) && ubahTugas(id));
      } }, ikon('tambah'), tugasBaru), el('p', { class: 'redup', id: 'h-tanpa-alarm' }, 'Muncul di Hari ini pada tanggalnya. Belum ada bunyi pengingat, jadi untuk yang penting pasang juga alarm HP.')),
    el('section', {}, el('div', { class: 'judul-baris' }, el('h2', {}, 'Rutin'), el('button', { type: 'button', class: 'polos', onclick: () => ubahRutin() }, 'Tambah')),
      el('ul', { class: 'cek', id: 'h-rutin' }), el('p', { class: 'redup', id: 'h-rutin-kosong' }, 'Hal yang ingin kamu lakukan berulang, misalnya olahraga atau baca buku.'))),
    el('section', { class: 'cekin', id: 'h-cekin' },
      el('div', { class: 'judul-baris' }, el('h2', {}, 'Check-in Maghrib'), el('button', { type: 'button', class: 'polos', onclick: () => { naskah.simpan(); bukaRiwayat(); } }, 'Riwayat')),
      el('p', { class: 'redup' }, 'Catatan singkat untuk menutup hari, biasanya sesudah Maghrib: apa yang berhasil, apa yang menghambat, dan rencana besok.'),
      el('p', { class: 'redup', id: 'h-simpan', role: 'status' }),
      el('p', { class: 'redup', id: 'h-capaian' }),
      tanyaan.berhasil, tanyaan.hambatan,
      el('div', { class: 'alasan', role: 'group', 'aria-label': 'Tambah hambatan' }, ALASAN.map(t => el('button', { type: 'button', onclick: () => alasan(t) }, t))),
      el('h3', {}, 'Prioritas besok', el('small', {}, 'Cukup tiga. Besok muncul di Tugas.')),
      el('ol', { id: 'h-rencana' }),
      el('form', { class: 'tambah', onsubmit: e => {
        e.preventDefault();
        const teks = rencanaBaru.value.trim(); if (!teks) return;
        rencanaBaru.value = '';
        tulis(idBaru('t'), 'tugas', { teks, tanggal: geser(hari, 1), selesai: null, dibuat: Date.now() });
      } }, ikon('tambah'), rencanaBaru),
      tanyaan.besok,
      el('h3', {}, 'Foto hari ini', el('small', {}, 'Boleh kosong, paling banyak tiga.')),
      el('div', { class: 'foto-baris' }, el('div', { class: 'foto-hari', id: 'h-foto' }), el('button', { type: 'button', class: 'garis', id: 'h-foto-tambah', onclick: () => pilihFoto.click() }, 'Tambah foto'), pilihFoto)))));
  saatStatus(() => { if (terbuka) gambar(); });
  saatUbah(ids => {
    if (!terbuka) return;
    if (ids.includes(idHari(hari))) naskah.samakan();
    gambar();
  });
  addEventListener('ubah-tampilan', gambar);
  let kini = tgl();
  // Lewat tengah malam selagi terbuka: pindah ke hari yang baru.
  const cek = () => { if (tgl() !== kini) { const lama = kini; kini = tgl(); if (terbuka && hari === lama) bukaHari(); } else if (terbuka && $('#h-ajak').hidden === waktunya()) gambar(); };
  // Lebar layar atau huruf yang baru selesai dimuat mengubah jumlah baris.
  const ukurUlang = () => { if (terbuka) Object.values(kolom).forEach(setinggiIsi); };
  addEventListener('resize', ukurUlang); document.fonts?.addEventListener('loadingdone', ukurUlang);
  setInterval(cek, 30_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) naskah?.simpan(); else cek(); });
  addEventListener('pagehide', () => naskah?.simpan());
}

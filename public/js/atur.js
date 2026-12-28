// Pengaturan: akun, tampilan, impor, ekspor.
import { idFoto } from './riwayat.js';
import * as s from './simpan.js';
import { status, saatStatus, keluar, amankan, kirimDulu, jadwal } from './sinkron.js';
import { dariHtml, dariPolos } from './teks.js';
import { $, el, dialog, tanya, kabar, tgl, fmt } from './ui.js';

export const TEKS_STATUS = {
  lokal: () => 'Hanya di perangkat ini', jalan: () => 'Menyinkronkan…', beres: n => n ? `${n} belum terkirim` : 'Tersinkron',
  offline: n => n ? `Offline, ${n} menunggu dikirim` : 'Offline, tetap bisa dipakai', masuk: () => 'Perlu masuk lagi', gagal: n => n ? `${n} belum terkirim, dicoba lagi` : 'Server bermasalah, dicoba lagi',
};

const jam = fmt({ hour: '2-digit', minute: '2-digit' });
/** Penjelasan status yang bisa dijadikan pegangan, bukan hanya satu kata. */
function rinci() {
  const n = [...s.semua.values()].filter(r => r.jenis === 'catatan').length;
  return { jalan: 'Sedang mengirim ke server…', beres: status.belum ? `${status.belum} perubahan belum sampai di server.` : `Semua sudah ada di server, termasuk ${n} catatan. Dicek jam ${jam(new Date(status.saat || Date.now()))}.`,
    offline: status.belum ? `Sedang offline. ${status.belum} perubahan aman di perangkat ini dan dikirim sendiri begitu ada internet.` : 'Sedang offline. Semua tetap bisa dipakai.',
    masuk: 'Perlu masuk lagi supaya bisa mengirim ke server. Tulisan di perangkat ini tetap ada.' }[status.kode] || TEKS_STATUS[status.kode](status.belum);
}

/** Kode pemulihan hanya ditampilkan sekali; server cuma menyimpan sidik jarinya. */
export function tampilKode(kode, email, judul, ganti) {
  const kabarServer = el('p', { role: 'status' }), lepas = saatStatus(() => { kabarServer.textContent = rinci(); });
  const isi = `Kode pemulihan Urus Diri\nEmail: ${email}\nKode: ${kode}\n\nPakai kode ini kalau lupa kata sandi. Jangan diberikan ke siapa pun.\n`;
  const d = dialog('tanya', [el('h2', {}, judul), kabarServer, ganti && el('p', {}, el('b', {}, 'Ini kode baru. Kode yang lama tidak berlaku lagi, coret saja.')), el('p', {}, 'Simpan kode ini di luar HP ini, misalnya ditulis di kertas. Kalau lupa kata sandi, hanya kode ini yang bisa membuka akunmu lagi.'), el('code', { class: 'kode' }, kode),
    el('div', { class: 'tombol' }, el('button', { type: 'button', class: 'garis', onclick: () => navigator.clipboard.writeText(isi).then(() => kabar('Kode disalin.'), () => kabar('Tidak bisa menyalin. Tulis kodenya di kertas.')) }, 'Salin'),
      el('button', { type: 'button', class: 'utama', onclick: () => d.close() }, 'Sudah saya simpan'))]);
  d.addEventListener('close', lepas);
}
export const bidangSandi = (teks, jenis) => {
  const i = el('input', { type: 'password', autocomplete: jenis, placeholder: teks, 'aria-label': teks, required: true });
  const b = el('button', { type: 'button', class: 'polos', onclick: () => { const buka = i.type === 'password'; i.type = buka ? 'text' : 'password'; b.textContent = buka ? 'Tutup' : 'Lihat'; i.focus(); } }, 'Lihat');
  return { i, wadah: el('div', { class: 'sandi' }, i, b) };
};
export const pesanGalat = x => x.name === 'TypeError' || x.name === 'TimeoutError' ? 'Server tidak terjangkau. Cek internet lalu coba lagi.' : x.message;

/** Ganti kata sandi, atau minta kode pemulihan baru. */
function bukaAman(ganti) {
  const lama = bidangSandi('Kata sandi sekarang', 'current-password'), baru = bidangSandi('Kata sandi baru, minimal 8 huruf', 'new-password');
  const galat = el('p', { class: 'galat', role: 'alert', hidden: true }), kirim = el('button', { class: 'utama' }, ganti ? 'Ganti' : 'Buat kode');
  const d = dialog('tanya', el('form', { onsubmit: async e => {
    e.preventDefault(); kirim.disabled = true; galat.hidden = true;
    try {
      const kode = await amankan(lama.i.value, ganti ? baru.i.value : undefined);
      d.close();
      if (kode) tampilKode(kode, s.meta.akun.email, 'Kode pemulihan baru', true); else kabar('Kata sandi diganti. Perangkat lain perlu masuk lagi.');
    } catch (x) { galat.textContent = pesanGalat(x); galat.hidden = false; } finally { kirim.disabled = false; }
  } }, el('h2', {}, ganti ? 'Ganti kata sandi' : 'Kode pemulihan baru'), !ganti && el('p', {}, 'Kode yang lama tidak berlaku lagi.'), lama.wadah, ganti && baru.wadah, galat,
  el('div', { class: 'tombol' }, el('button', { type: 'button', class: 'garis', onclick: () => d.close() }, 'Batal'), kirim)));
}

export function bukaAturan() {
  const isi = el('div', { class: 'aturan' });
  const d = dialog('lembaran', isi);
  const ket = el('span', { role: 'status' });
  d.addEventListener('close', saatStatus(() => { ket.textContent = s.meta.akun ? rinci() : ''; }));
  gambar();
  function gambar() {
    const akun = s.meta.akun, perlu = !akun || status.kode === 'masuk';
    isi.replaceChildren(
      el('header', {}, el('h1', {}, 'Pengaturan'), el('button', { type: 'button', class: 'polos', onclick: () => d.close() }, 'Selesai')),
      el('section', {}, el('h2', {}, 'Akun'),
        akun && el('p', {}, el('b', {}, akun.email), el('br'), ket),
        akun && !perlu && el('p', {}, 'Untuk membukanya di laptop atau HP lain, buka ', el('b', {}, location.host), ' lalu masuk dengan email yang sama.'),
        akun && s.meta.titip > 0 && el('p', {}, `${s.meta.titip} tulisan yang dibuat tanpa akun disimpan terpisah di perangkat ini, dan muncul lagi setelah kamu keluar. `,
          el('button', { type: 'button', class: 'polos', onclick: async e => { e.currentTarget.disabled = true; await s.bawaTitipan(); jadwal(); gambar(); kabar('Sudah dibawa ke akun ini.'); } }, 'Bawa ke akun ini')),
        !akun && el('p', {}, 'Belum masuk. Tulisanmu hanya ada di perangkat ini.'),
        perlu && el('div', { class: 'tombol kiri' }, el('a', { class: 'utama', href: '#/masuk' }, akun ? 'Masuk lagi' : 'Masuk'), !akun && el('a', { class: 'garis', href: '#/daftar' }, 'Buat akun')),
        el('div', { class: 'tombol kiri' }, akun && !perlu && el('button', { type: 'button', class: 'garis', onclick: () => bukaAman(true) }, 'Ganti kata sandi'), akun && !perlu && el('button', { type: 'button', class: 'garis', onclick: () => bukaAman(false) }, 'Kode pemulihan'),
        akun && el('button', { type: 'button', class: 'garis', onclick: async e => {
          const t = e.currentTarget; t.disabled = true;
          const n = await kirimDulu(), nanti = s.meta.titip ? ` ${s.meta.titip} tulisan tanpa akun yang disimpan terpisah akan muncul lagi.` : '';
          t.disabled = false;
          if (!await tanya('Keluar dari akun?', n ? `${n} perubahan BELUM terkirim ke server dan akan hilang. ${status.kode === 'masuk' ? 'Masuk lagi dulu' : 'Sambungkan internet dulu'} kalau masih dibutuhkan.` : 'Catatan akun ini dibersihkan dari perangkat ini. Salinannya aman di server.' + nanti, n ? 'Tetap keluar' : 'Keluar', n > 0)) return;
          await keluar(); location.href = '/';
        } }, 'Keluar'))),
      el('section', {}, el('h2', {}, 'Tampilan'), el('div', { class: 'tiga', role: 'group', 'aria-label': 'Tema' }, [['sistem', 'Ikut perangkat'], ['terang', 'Terang'], ['gelap', 'Gelap']].map(([k, t]) =>
        el('button', { type: 'button', 'aria-pressed': String((localStorage.tema || 'sistem') === k), onclick: () => { window.pasangTema(k); gambar(); } }, t))),
        el('label', { class: 'pilih' }, el('input', { type: 'checkbox', checked: localStorage.cekin !== 'sembunyi', onchange: e => { localStorage.cekin = e.target.checked ? 'tampil' : 'sembunyi'; dispatchEvent(new Event('ubah-tampilan')); } }), 'Tampilkan Check-in Maghrib di Hari ini')),
      el('section', {}, el('h2', {}, 'Tulisanmu disimpan di mana'), el('ul', { class: 'poin' },
        el('li', {}, 'Selalu di perangkat ini. Kalau punya akun, salinannya juga ada di server aplikasi ini.'),
        el('li', {}, 'Tidak ada iklan, dan isinya tidak dikirim ke layanan lain.'),
        el('li', {}, 'Tanpa akun, siapa pun yang memegang perangkat ini bisa membacanya, seperti buku catatan. Di server, orang lain butuh kata sandi atau kode pemulihanmu. Pengelola server secara teknis masih bisa, kecuali catatan yang kamu kunci.'),
        el('li', {}, 'Yang rahasia bisa dikunci dari menu ⋯ di catatannya.'),
        el('li', {}, 'Bisa kamu ambil semua kapan saja lewat “Unduh cadangan” di bawah.'))),
      el('section', {}, el('h2', {}, 'Pindahan'), el('p', {}, 'Bisa memuat cadangan Urus Diri (lama dan baru) serta file .txt, .md, dan .html.'),
        el('div', { class: 'tombol kiri' },
          el('button', { type: 'button', class: 'garis', onclick: () => { const i = el('input', { type: 'file', multiple: true, accept: '.json,.txt,.md,.markdown,.html,.htm' }); i.onchange = async () => { await impor([...i.files]); d.close(); }; i.click(); } }, 'Impor file'),
          el('button', { type: 'button', class: 'garis', onclick: ekspor }, 'Unduh cadangan'))));
  }
}

// ---------- ekspor & impor ----------
const keB64 = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });

async function ekspor() {
  const rekaman = [...s.semua.values()].map(({ id, jenis, isi }) => ({ id, jenis, isi })), foto = {};
  for (const r of rekaman) for (const i of [...[...(r.isi.teks || '').matchAll(/^!\[\]\(foto:([\w-]+)\)$/gm)].map(m => m[1]), ...idFoto(r.isi)]) { const b = await s.bacaFoto(i); if (b) foto[i] = await keB64(b); }
  const u = URL.createObjectURL(new Blob([JSON.stringify({ aplikasi: 'urus-diri', versi: 2, rekaman, foto })], { type: 'application/json' }));
  el('a', { href: u, download: `urus-diri-${tgl()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(u), 60_000);
}

async function impor(files) {
  let n = 0, gagal = 0;
  for (const f of files) {
    try {
      const teks = await f.text();
      if (/\.json$/i.test(f.name)) { const j = JSON.parse(teks); n += j.aplikasi === 'urus-diri' ? await imporBaru(j) : await imporLama(j); }
      else {
        const isi = /\.html?$/i.test(f.name) ? dariHtml(teks) : dariPolos(teks).trim(), nama = f.name.replace(/\.\w+$/, '');
        const pertama = isi.split('\n')[0].replace(/^# /, '');
        const jadi = pertama.trim() === nama.trim() ? pertama + isi.slice(isi.split('\n')[0].length) : nama + '\n' + isi;
        await s.tulis(s.idBaru('c'), 'catatan', { teks: jadi, dibuat: f.lastModified, diubah: f.lastModified }); n++;
      }
    } catch (e) { console.warn(f.name, e); gagal++; }
  }
  kabar(`${n} data masuk${gagal ? `, ${gagal} file tidak terbaca` : ''}.`);
}

async function imporBaru(j) {
  let n = 0;
  for (const [id, data] of Object.entries(j.foto || {})) if (/^[\w-]{1,64}$/.test(id) && /^data:image\/(jpeg|png|webp);base64,/.test(data) && !await s.bacaFoto(id)) await s.simpanFoto(id, await (await fetch(data)).blob(), true);
  for (const r of j.rekaman || []) {
    if (!/^[\w-]{1,64}$/.test(r.id) || !['catatan', 'folder', 'tugas', 'rutin', 'hari'].includes(r.jenis) || !r.isi || s.semua.has(r.id)) continue;
    await s.tulis(r.id, r.jenis, r.isi); n++;
  }
  return n;
}

const denganKet = (teks, ket) => ket?.trim() ? `${teks} (${ket.trim().replace(/\s*\n\s*/g, ' ')})` : teks;
/** Cadangan dari aplikasi lama. ID-nya diturunkan dari ID lama, jadi mengimpor dua kali tidak menggandakan. */
export async function imporLama(j) {
  if (!Array.isArray(j.notes) && !Array.isArray(j.priorities) && !Array.isArray(j.habits)) throw new Error('Bukan cadangan Urus Diri.');
  let n = 0;
  const id = (a, x) => (a + String(x).replace(/[^\w-]/g, '')).slice(0, 64), ms = x => Date.parse(x) || Date.now(), hidup = a => (a || []).filter(x => x && !x.deletedAt);
  const taruh = async (i, jenis, isi) => { if (s.semua.has(i)) return; await s.tulis(i, jenis, isi); n++; };
  const map = new Map(s.semua.size ? [...s.semua.values()].filter(r => r.jenis === 'folder').map(r => [r.isi.nama, r.id]) : []);
  for (const c of hidup(j.notes)) {
    if (c.category && !map.has(c.category)) { const f = s.idBaru('f'); map.set(c.category, f); await s.tulis(f, 'folder', { nama: c.category }); }
    const isi = c.isEncrypted ? 'Catatan ini terkunci di aplikasi lama. Buka kuncinya di sana, lalu impor lagi.' : dariHtml(c.content || '');
    await taruh(id(c.isEncrypted ? 'lk-' : 'l-', c.id), 'catatan', { teks: [c.title?.trim(), isi].filter(Boolean).join('\n'), dibuat: ms(c.createdAt), diubah: ms(c.updatedAt), ...(c.category && { folder: map.get(c.category) }) });
  }
  for (const t of hidup(j.priorities)) await taruh(id('l-', t.id), 'tugas', { teks: denganKet(t.text, t.completionNote), tanggal: t.scheduledFor?.slice(0, 10) || tgl(new Date(ms(t.updatedAt))), selesai: t.completed ? tgl(new Date(ms(t.updatedAt))) : null, dibuat: ms(t.updatedAt) });
  const cek = new Map(), hari = new Map();
  for (const l of hidup(j.habitLogs)) if (l.completed) cek.set(l.date, { ...cek.get(l.date), [id('l-', l.habitId)]: 1 });
  const awal = [...cek.keys()].sort()[0];
  for (const h of hidup(j.habits)) {
    const buat = new Date(ms(h.createdAt)), mulai = tgl(buat);
    await taruh(id('l-', h.id), 'rutin', { nama: h.name, jam: '', mulai: awal && awal < mulai ? awal : mulai, hari: h.frequency === 'specific_days' ? h.specificDays || [] : h.frequency === 'weekly' ? [buat.getDay()] : [], ...(h.isArchived && { arsip: tgl() }) });
  }
  for (const r of hidup(j.routines)) await taruh(id('l-', r.id), 'rutin', { nama: r.activity, jam: /^\d\d:\d\d/.exec(r.startTime || '')?.[0] || '', mulai: tgl(), hari: [] });
  // Aplikasi lama bisa menyimpan beberapa check-in untuk hari yang sama: gabungkan, jangan saling menimpa.
  const satukan = (...x) => [...new Set(x.flatMap(t => String(t || '').split('\n')).map(t => t.trimEnd()).filter(t => t.trim()))].join('\n');
  for (const r of hidup(j.reflections)) {
    const h = tgl(new Date(ms(r.date))), d = hari.get(h) || {}, baris = a => (a || []).filter(x => typeof x === 'string' && x.trim()).join('\n');
    const kerja = [...(r.todayPriorities || []).filter(x => x?.completed).map(x => denganKet(x.text, x.completionNote)), ...(r.todayRoutines || []).filter(x => x?.completedAt).map(x => denganKet(x.activity, x.completionNote))];
    const rencana = satukan(d.rencana, baris(r.priorities)), tautan = satukan(d.tautan, baris((r.images || []).filter(x => /^https?:\/\//.test(x)))), beres = satukan(d.kerja, baris(kerja));
    hari.set(h, { berhasil: satukan(d.berhasil, r.winOfDay), hambatan: satukan(d.hambatan, r.hurdle), besok: satukan(d.besok, r.smallChange), ...(rencana && { rencana }), ...(tautan && { tautan }), ...(beres && { kerja: beres }) });
  }
  for (const h of new Set([...cek.keys(), ...hari.keys()])) if (/^\d{4}-\d\d-\d\d$/.test(h)) await taruh('hari-' + h, 'hari', { ...hari.get(h), cek: cek.get(h) || {} });
  const ket = [...hidup(j.routines).map(r => [r.activity, r.description, r.startTime && [r.startTime, r.endTime].filter(Boolean).join('–')]), ...hidup(j.habits).map(h => [h.name, h.description, h.frequency === 'every_n_days' && `tiap ${h.intervalDays} hari`])].filter(x => x[1]?.trim() || x[2]);
  if (ket.length) await taruh('l-keterangan-rutin', 'catatan', { teks: ['Keterangan rutin dari aplikasi lama', ...ket.map(([nama, isi, jam]) => `- ${[nama, jam].filter(Boolean).join(', ')}${isi?.trim() ? ': ' + dariPolos(isi).replace(/\s*\n\s*/g, ' ').trim() : ''}`)].join('\n'), dibuat: Date.now(), diubah: Date.now() });
  for (const l of hidup(j.logs)) if (l.content?.trim()) await taruh(id('l-', l.id), 'catatan', { teks: dariPolos(l.content), dibuat: ms(l.timestamp), diubah: ms(l.timestamp) });
  return n;
}

// Halaman "Tanya": obrolan tentang diri sendiri. Hanya ada di memori halaman ini, tidak pernah disimpan.
import { semua, tulis, idBaru, saatUbah, meta } from './simpan.js';
import { Obrolan } from './ai-kerja.js';
import { aiNyala, muatAi, pakaiAi, bukaAturAi, bacaHari } from './ai-atur.js';
import { contohTanya, cocokDitandai } from './ai-data.js';
import { saatStatus } from './sinkron.js';
import { bacaBaris, bacaGaya, dariPolos } from './teks.js';
import { $, el, ikon, kabar } from './ui.js';

const MAKS = 4000;

let obrolan = null;
let kunciObrolan = '';
let butir = [];
let henti = null;
let terbuka = false;
let pesan = '';

// ---------- jawaban sebagai teks aman ----------
// Semuanya lewat el(), jadi jawaban AI tidak bisa memasang HTML, gambar, atau tautan keluar.
const NOMOR = /\[(\d{1,4}(?:\s*,\s*\d{1,4})*)\]/;
// Nomor dari alat bisa meloncat (3, 8, 12); di layar diurutkan 1, 2, 3 per jawaban.
const tautan = (n, s) =>
  el('a', { class: 'rujuk', href: s.ke, title: s.judul, 'aria-label': `Sumber: ${s.judul}` }, String(n));
function sebaris(isi, sumber, dipakai) {
  return bacaGaya(isi).flatMap(({ s, b, i }) => {
    const simpul = s.split(new RegExp(NOMOR.source, 'g')).flatMap((x, k) => {
      if (k % 2 === 0) return x ? [x] : [];
      return x.split(',').map(n => {
        const no = +n;
        const sb = sumber(no);
        if (!sb) return `[${n.trim()}]`;
        dipakai?.has(no) || dipakai?.set(no, sb);
        return tautan(dipakai ? [...dipakai.keys()].indexOf(no) + 1 : no, sb);
      });
    });
    return b || i ? [el(b ? 'b' : 'i', {}, simpul)] : simpul;
  });
}
/** @returns {Map} sumber yang benar-benar disebut: nomor -> { judul, ke } */
function pasangJawaban(wadah, teks, sumber) {
  const dipakai = new Map();
  const hasil = [];
  let daftar = null;
  for (const b of dariPolos(teks).split('\n').map(bacaBaris)) {
    if (b.t === 'f') continue;
    const jenis = { l: 'ul', c: 'ul', n: 'ol' }[b.t];
    const isi = sebaris(b.isi, sumber, dipakai);
    if (!jenis) {
      if (b.isi.trim()) {
        daftar = null;
        hasil.push(el(b.t === 'j' ? 'h3' : 'p', {}, isi));
      }
      continue;
    }
    if (daftar?.tagName.toLowerCase() !== jenis) hasil.push((daftar = el(jenis)));
    daftar.append(
      el(
        'li',
        { 'data-lv': b.lv ? String(b.lv) : undefined, class: b.t === 'c' && 'kotak' },
        b.t === 'c' && (b.on ? '☑ ' : '☐ '),
        isi,
      ),
    );
  }
  wadah.replaceChildren(...hasil);
  return dipakai;
}
const tanpaNomor = (teks, sumber) =>
  teks.replace(new RegExp('[ \\t]*' + NOMOR.source, 'g'), (m, n) => (n.split(',').some(x => sumber(+x)) ? '' : m));

async function simpanCatatan(judul, isi) {
  const kini = Date.now();
  const id = idBaru('c');
  await tulis(id, 'catatan', {
    teks: judul.replace(/\s+/g, ' ').trim() + '\n' + dariPolos(isi),
    dibuat: kini,
    diubah: kini,
  });
  kabar('Disimpan jadi catatan.');
  return id;
}
/** Tombol yang menyimpan sekali, lalu berubah menjadi tautan ke catatannya. */
function tombolSimpan(b, kelas, teks, judul, isi) {
  if (b.id) return el('a', { class: 'polos', href: '#/catatan/' + b.id }, 'Buka catatannya');
  const t = el(
    'button',
    {
      type: 'button',
      class: kelas,
      onclick: async () => {
        if (b.sedang) return;
        b.sedang = t.disabled = true;
        b.id = await simpanCatatan(judul, isi());
        t.replaceWith(tombolSimpan(b, kelas, teks, judul, isi));
      },
    },
    teks,
  );
  return t;
}

// ---------- gambar ----------
const KERJA = {
  cari: x => (x.kata ? `Mencari “${String(x.kata).slice(0, 40)}”…` : 'Melihat catatan terbaru…'),
  baca: () => 'Membaca…',
  lihat_hari: () => 'Melihat hari-harimu…',
};
function gambarJawaban(b) {
  const sumber = n => b.o.pembaca.sumber(n);
  const isi = el('div', { class: 'ob-isi' });
  const dipakai = pasangJawaban(isi, b.teks, sumber);
  b.kotak.replaceChildren(
    isi,
    ...(b.usul || []).map(u =>
      el(
        'div',
        { class: 'ob-usul' },
        el('b', {}, u.judul || 'Catatan baru'),
        el(
          'div',
          { class: 'ob-isi' },
          (() => {
            const w = el('div');
            pasangJawaban(w, u.isi, () => null);
            return [...w.childNodes];
          })(),
        ),
        tombolSimpan(u, 'garis', 'Simpan jadi catatan', u.judul || 'Catatan baru', () => u.isi),
      ),
    ),
    b.jalan
      ? el('p', { class: 'ob-kerja' }, b.kerja || 'Berpikir…')
      : b.galat
        ? el(
            'div',
            { class: 'ob-galat', role: 'alert' },
            el('p', {}, b.galat.message),
            ['kunci', 'model', 'saldo'].includes(b.galat.jenis)
              ? el('button', { type: 'button', class: 'garis', onclick: () => bukaAturAi() }, 'Buka pengaturan AI')
              : b === butir.at(-1) &&
                  !['besar', 'penuh', 'tolak'].includes(b.galat.jenis) &&
                  el(
                    'button',
                    { type: 'button', class: 'garis', onclick: () => ulangi(b) },
                    b.galat.jenis === 'batal' ? 'Tanyakan lagi' : 'Coba lagi',
                  ),
          )
        : '',
  );
  if (b.jalan || b.galat) return;
  const s = [...dipakai];
  const tutup = cocokDitandai(semua, b.tanya);
  b.kotak.append(
    ...[
      s.length > 0 &&
        el(
          'div',
          { class: 'ob-sumber' },
          el('span', {}, 'Dari catatanmu'),
          s.map(([, x], i) => el('a', { href: x.ke }, el('i', {}, String(i + 1)), el('span', {}, x.judul))),
        ),
      tutup.length > 0 &&
        el(
          'p',
          { class: 'ob-tutup' },
          'Kamu tandai rahasia, jadi judul dan isinya tidak dikirim ke AI: ',
          tutup.flatMap((x, i) => [i ? ', ' : '', el('a', { href: x.ke }, x.judul)]),
          '.',
        ),
      !b.usul?.length &&
        tombolSimpan(
          b,
          'polos',
          'Jadikan catatan',
          b.tanya.slice(0, 120),
          () => tanpaNomor(b.teks, sumber) + (s.length ? '\n\nDari: ' + s.map(([, x]) => x.judul).join(', ') : ''),
        ),
    ].filter(Boolean),
  );
}
const diBawah = () => {
  const g = $('#ob-gulir');
  return g.scrollHeight - g.scrollTop - g.clientHeight < 80;
};
const keBawah = () => {
  const g = $('#ob-gulir');
  g.scrollTop = g.scrollHeight;
};

function gambar() {
  const nyala = aiNyala();
  const w = $('#ob-butir');
  const contoh = nyala && !butir.length ? contohTanya(semua, bacaHari()) : [];
  $('#ob-baru').hidden = !butir.length;
  $('#ob-form').hidden = !nyala;
  $('#ob-teks').placeholder = butir.length ? 'Tanya lagi' : 'Tanya tentang dirimu';
  if (!butir.length) {
    w.replaceChildren(
      el(
        'div',
        { class: 'ob-awal' },
        pesan && el('p', { class: 'awas', role: 'status' }, pesan),
        ...(nyala
          ? [
              el('h2', {}, 'Mau tahu apa tentang dirimu?'),
              el(
                'p',
                {},
                contoh.length
                  ? 'Ketuk salah satu, atau tulis sendiri di bawah.'
                  : 'Belum banyak yang bisa dibaca. Tulis satu catatan atau isi Check-in dulu, lalu tanya lagi di sini.',
              ),
              contoh.length > 0 &&
                el(
                  'div',
                  { class: 'ob-contoh' },
                  contoh.map(t => el('button', { type: 'button', class: 'garis', onclick: () => kirim(t) }, t)),
                ),
              el('p', { class: 'kecil' }, 'Jawabannya diambil dari catatanmu. Obrolan ini tidak disimpan.'),
            ].filter(Boolean)
          : [
              el('h2', {}, 'AI belum menyala'),
              el('p', {}, 'Dengan kunci API milikmu sendiri, kamu bisa bertanya tentang isi catatanmu.'),
              el('button', { type: 'button', class: 'utama', onclick: () => bukaAturAi() }, 'Siapkan AI'),
            ]),
      ),
    );
  } else w.replaceChildren(...butir.flatMap(b => [el('p', { class: 'ob-tanya' }, b.tanya), b.kotak]));
  tombolKirim();
}
function tombolKirim() {
  const t = $('#ob-kirim');
  t.textContent = henti ? 'Berhenti' : 'Kirim';
  t.disabled = !henti && !$('#ob-teks').value.trim();
}

// ---------- bertanya ----------
export function obrolanBaru(alasan = '') {
  henti?.abort();
  henti = null;
  obrolan = null;
  butir = [];
  pesan = alasan;
  if (terbuka) gambar();
}
const ulangi = b => {
  butir.splice(butir.indexOf(b), 1);
  gambar();
  kirim(b.tanya);
};

async function kirim(teks) {
  teks = teks.trim().slice(0, MAKS);
  if (!teks || henti) return;
  const h = (henti = new AbortController());
  pesan = '';
  const obrolanIni = { tanya: teks, teks: '', jalan: true, kotak: el('div', { class: 'ob-jawab' }) };
  $('#ob-teks').value = '';
  tinggi();
  try {
    const ai = await pakaiAi();
    if (h.signal.aborted) return;
    if (!ai) {
      henti = null;
      $('#ob-teks').value = teks;
      return obrolanBaru();
    }
    // Riwayat hanya cocok untuk model yang membuatnya, dan hanya untuk pemilik catatan yang sama.
    const kunci = JSON.stringify([ai.id, ai.model, ai.kunci, ai.hari, meta.akun?.id]);
    if (!obrolan || kunciObrolan !== kunci) {
      if (obrolan) {
        butir = [];
        kabar('Pengaturan AI berubah, jadi obrolannya dimulai baru.');
      }
      obrolan = new Obrolan({ id: ai.id, kunci: ai.kunci, model: ai.model }, semua, ai.hari);
      kunciObrolan = kunci;
    }
    obrolanIni.o = obrolan;
    butir.push(obrolanIni);
    gambarJawaban(obrolanIni);
    gambar();
    keBawah();
    let bingkai = 0;
    const segarkan = () => {
      bingkai ||= requestAnimationFrame(() => {
        bingkai = 0;
        if (!obrolanIni.jalan) return;
        const ikut = diBawah();
        gambarJawaban(obrolanIni);
        if (ikut) keBawah();
      });
    };
    obrolanIni.teks = await obrolan.tanya(teks, {
      signal: h.signal,
      saat: {
        teks: t => {
          obrolanIni.teks = t;
          obrolanIni.kerja = t && 'Menulis…';
          segarkan();
        },
        kerja: (nama, x) => {
          obrolanIni.kerja = KERJA[nama]?.(x);
          segarkan();
        },
        usul: u => {
          (obrolanIni.usul ||= []).push(u);
          segarkan();
        },
      },
    });
  } catch (e) {
    if (!e.jenis) console.error(e);
    obrolanIni.galat = e.jenis
      ? e
      : Object.assign(new Error('Ada yang salah di aplikasi ini. Coba lagi.'), { jenis: 'lain' });
  }
  if (henti === h) henti = null;
  obrolanIni.jalan = false;
  if (!butir.includes(obrolanIni)) return; // obrolannya sudah dibersihkan sementara itu
  if (obrolanIni.galat?.jenis === 'berubah') return obrolanBaru(obrolanIni.galat.message);
  const ikut = terbuka && diBawah();
  gambarJawaban(obrolanIni);
  tombolKirim();
  if (ikut) keBawah();
  $('#ob-kabar').textContent = obrolanIni.galat ? '' : 'Jawaban sudah selesai.';
}

const tinggi = () => {
  const t = $('#ob-teks');
  t.style.height = 'auto';
  t.style.height = Math.min(160, t.scrollHeight + 2) + 'px';
  tombolKirim();
};

export function bukaTanya() {
  terbuka = true;
  $('#tanya').hidden = false;
  const g = $('#ob-gulir');
  const atas = +g.dataset.atas || 0;
  gambar();
  g.scrollTop = atas;
  if (matchMedia('(min-width: 860px)').matches) $('#ob-teks').focus();
}
export function tutupTanya() {
  if (!terbuka) return;
  terbuka = false;
  $('#ob-gulir').dataset.atas = $('#ob-gulir').scrollTop;
  $('#tanya').hidden = true;
}

export function siapkanTanya() {
  $('#tanya').replaceChildren(
    el(
      'header',
      { class: 'ob-kepala' },
      el('h1', {}, 'Tanya'),
      el('span', { class: 'sela' }),
      el(
        'button',
        {
          type: 'button',
          class: 'polos',
          id: 'ob-baru',
          onclick: () => {
            obrolanBaru();
            $('#ob-teks').focus();
          },
        },
        'Obrolan baru',
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'ikon-btn',
          id: 'ob-atur',
          'aria-label': 'Pengaturan AI',
          title: 'Pengaturan AI',
          onclick: () => bukaAturAi(),
        },
        ikon('atur'),
      ),
    ),
    el('div', { class: 'ob-gulir', id: 'ob-gulir' }, el('div', { class: 'ob-lebar', id: 'ob-butir' })),
    el('p', { class: 'sr', role: 'status', id: 'ob-kabar' }),
    el(
      'form',
      {
        class: 'ob-form',
        id: 'ob-form',
        onsubmit: e => {
          e.preventDefault();
          if (henti) henti.abort();
          else kirim($('#ob-teks').value);
        },
      },
      el(
        'div',
        { class: 'ob-lebar' },
        el('textarea', {
          id: 'ob-teks',
          rows: '1',
          maxlength: String(MAKS),
          'aria-label': 'Pertanyaanmu',
          enterkeyhint: 'send',
          oninput: tinggi,
          // Di laptop Enter mengirim, di HP Enter membuat baris baru karena tombol kirimnya sudah dekat jempol.
          onkeydown: e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover)').matches) {
              e.preventDefault();
              if (!henti) kirim(e.target.value);
            }
          },
        }),
        el('button', { class: 'utama', id: 'ob-kirim' }, 'Kirim'),
      ),
    ),
  );
  addEventListener('ubah-ai', () => {
    if (!aiNyala()) obrolanBaru();
    else if (terbuka) gambar();
  });
  // Ganti akun: obrolan dan kunci milik yang sebelumnya tidak boleh terbawa.
  let akun = meta.akun?.id;
  saatStatus(() => {
    if (akun === meta.akun?.id) return;
    akun = meta.akun?.id;
    obrolanBaru();
    muatAi().then(() => terbuka && gambar(), console.error);
  });
  // Catatan yang isinya sudah tampil di obrolan lalu dikunci, dibuang, atau ditandai: jangan tertinggal di sini.
  saatUbah(() => {
    if (obrolan && !obrolan.pembaca.masihBoleh)
      obrolanBaru('Ada catatan yang tidak boleh dibaca AI lagi, jadi obrolan tadi dibersihkan.');
  });
}

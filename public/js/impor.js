// Memasukkan catatan dari luar: file teks, satu folder penuh, ZIP dari iCloud, dan cadangan Urus Diri.
import * as simpanan from './simpan.js';
import { simpanGambar } from './catatan.js';
import { dariHtml, dariPolos } from './teks.js';
import { el, dialog, kabar, tgl } from './ui.js';

const TULISAN = /\.(txt|text|md|markdown|html?)$/i;
const GAMBAR = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
const MAKS = 300_000;
const nama = j => j.slice(j.lastIndexOf('/') + 1);
const wadah = j => j.slice(0, Math.max(0, j.lastIndexOf('/')));
const tanpaAkhiran = n => n.replace(/\.\w+$/, '');
const huruf = t =>
  t
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
const ukuran = t => new Blob([JSON.stringify(t)]).size;

/** File .txt lama dari Windows sering bukan UTF-8; tanpa ini hurufnya jadi tanda tanya. */
export function keTeks(b) {
  const u = new Uint8Array(b);
  if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(u);
  if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(u);
  if (u.subarray(0, 4000).includes(0)) throw new Error('Bukan file teks.');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(u);
  } catch {
    return new TextDecoder('windows-1252').decode(u);
  }
}

/** Baca daftar isi ZIP. Isinya baru dibongkar saat dibutuhkan, jadi ZIP besar tidak memenuhi memori. */
export async function bacaZip(blob, awal = '', dalam = 0) {
  const ekor = Math.max(0, blob.size - 65_557);
  const e = new DataView(await blob.slice(ekor).arrayBuffer());
  let i = e.byteLength - 22;
  while (i >= 0 && e.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error('ZIP rusak atau belum selesai diunduh.');
  const jumlah = e.getUint16(i + 10, true);
  const besar = e.getUint32(i + 12, true);
  const mulai = e.getUint32(i + 16, true);
  if (jumlah === 0xffff || mulai === 0xffffffff)
    throw new Error('ZIP terlalu besar. Buka dulu ZIP-nya, lalu pilih foldernya.');
  const d = new DataView(await blob.slice(mulai, mulai + besar).arrayBuffer());
  const hasil = [];
  for (let k = 0, n = 0; n < jumlah; n++) {
    if (k + 46 > d.byteLength || d.getUint32(k, true) !== 0x02014b50)
      throw new Error('ZIP rusak atau belum selesai diunduh.');
    const tanda = d.getUint16(k + 8, true);
    const cara = d.getUint16(k + 10, true);
    const jam = d.getUint16(k + 12, true);
    const hari = d.getUint16(k + 14, true);
    const padat = d.getUint32(k + 20, true);
    const asli = d.getUint32(k + 24, true);
    const pn = d.getUint16(k + 28, true);
    const px = d.getUint16(k + 30, true);
    const pk = d.getUint16(k + 32, true);
    const letak = d.getUint32(k + 42, true);
    const jalur = awal + keTeks(d.buffer.slice(k + 46, k + 46 + pn)).replace(/\\/g, '/');
    let waktu = new Date(
      1980 + (hari >> 9),
      ((hari >> 5) & 15) - 1,
      hari & 31,
      jam >> 11,
      (jam >> 5) & 63,
      (jam & 31) * 2,
    ).getTime();
    for (let x = k + 46 + pn; x + 9 <= k + 46 + pn + px; x += 4 + d.getUint16(x + 2, true))
      if (d.getUint16(x, true) === 0x5455 && d.getUint8(x + 4) & 1) waktu = d.getInt32(x + 5, true) * 1000;
    k += 46 + pn + px + pk;
    if (jalur.endsWith('/')) continue;
    const ambil = async () => {
      if (tanda & 1) throw new Error('ZIP memakai kata sandi.');
      if (asli > 60_000_000 || (cara && cara !== 8)) throw new Error('File di dalam ZIP tidak bisa dibuka.');
      const h = new DataView(await blob.slice(letak, letak + 30).arrayBuffer());
      const m = letak + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      const isi = blob.slice(m, m + padat);
      return cara ? new Response(isi.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : isi;
    };
    if (/\.zip$/i.test(jalur) && dalam < 2)
      hasil.push(...(await bacaZip(await ambil(), jalur.replace(/\.zip$/i, '/'), dalam + 1)));
    else hasil.push({ jalur, waktu, ambil });
  }
  return hasil;
}

/** Pilah file yang dipilih. Dari iCloud, tiap catatan punya folder sendiri berisi satu .txt dan fotonya. */
export async function pilah(files) {
  const semua = [];
  const rusak = [];
  for (const f of files) {
    if (!/\.zip$/i.test(f.name)) {
      semua.push({ jalur: f.webkitRelativePath || f.name, waktu: f.lastModified, ambil: async () => f });
      continue;
    }
    try {
      semua.push(...(await bacaZip(f)));
    } catch (e) {
      rusak.push(`${f.name}: ${e.message}`);
    }
  }
  const pakai = semua.filter(x => !/(^|\/)(\.|__MACOSX\/)/.test(x.jalur));
  const gambar = new Map(pakai.filter(x => GAMBAR.test(x.jalur)).map(x => [x.jalur, x]));
  const tulisan = pakai.filter(x => TULISAN.test(x.jalur));
  const cadangan = pakai.filter(x => /\.json$/i.test(x.jalur));
  const isiWadah = new Map();
  for (const t of tulisan) isiWadah.set(wadah(t.jalur), (isiWadah.get(wadah(t.jalur)) || 0) + 1);
  const catatan = tulisan.map(t => {
    const w = wadah(t.jalur);
    const cap = /[-_ ](\d{4}-\d\d-\d\dT\d\d[:_-]?\d\d[:_-]?\d\dZ)$/.exec(nama(w));
    const n = huruf(tanpaAkhiran(nama(t.jalur)));
    const sendiri = !!w && isiWadah.get(w) === 1 && !!n && huruf(cap ? nama(w).slice(0, cap.index) : nama(w)) === n;
    return {
      ...t,
      map: sendiri ? wadah(w) : w,
      foto: sendiri ? [...gambar.keys()].filter(g => wadah(g) === w).sort() : [],
      ...(sendiri &&
        cap && { waktu: Date.parse(cap[1].replace(/T(\d\d)\D?(\d\d)\D?(\d\d)Z/, 'T$1:$2:$3Z')) || t.waktu }),
    };
  });
  // Folder pembungkus yang sama untuk semuanya ("Notes", "Unduhan") tidak ada gunanya dijadikan folder.
  const potong = catatan.map(c => c.map.split('/'));
  let sama = 0;
  if (potong.length) while (potong.every(p => p[sama] !== undefined && p[sama] === potong[0][sama])) sama++;
  catatan.forEach((c, i) => {
    c.map = potong[i].slice(sama).filter(Boolean).join(' / ').slice(0, 80);
  });
  return { catatan, gambar, cadangan, rusak, lain: pakai.length - tulisan.length - gambar.size - cadangan.length };
}

/** Ada batas panjang satu catatan supaya bisa disinkronkan; yang lebih panjang dibagi, bukan dipotong. */
export function bagi(judul, isi) {
  if (ukuran(isi) <= MAKS) return [judul + (isi ? '\n' + isi : '')];
  const bagian = [];
  let kini = [];
  let n = 0;
  for (let b of isi.split('\n').flatMap(b => (b.length > 50_000 ? b.match(/[^]{1,50000}/gu) : [b]))) {
    const u = ukuran(b);
    if (n + u > MAKS && kini.length) {
      bagian.push(kini);
      kini = [];
      n = 0;
    }
    kini.push(b);
    n += u;
  }
  bagian.push(kini);
  return bagian.map((b, i) => `${judul} (${i + 1} dari ${bagian.length})\n${b.join('\n')}`);
}

const sidik = async t =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))]
    .slice(0, 16)
    .map(x => x.toString(16).padStart(2, '0'))
    .join('');

/** ID diturunkan dari isinya, jadi memasukkan file yang sama dua kali tidak menggandakan. */
export async function masukkan({ catatan, gambar, cadangan, rusak }, maju = () => {}) {
  const hasil = { masuk: 0, sudah: 0, foto: 0, fotoGagal: 0, gagal: [...rusak], id: [] };
  const map = new Map([...simpanan.semua.values()].filter(r => r.jenis === 'folder').map(r => [r.isi.nama, r.id]));
  let urut = 0;
  const satu = async c => {
    maju(urut++);
    try {
      const mentah = keTeks(await (await c.ambil()).arrayBuffer());
      const nm = tanpaAkhiran(nama(c.jalur)).trim();
      const id = 'i-' + (await sidik([c.map, nm, mentah].join('\n')));
      if (simpanan.semua.has(id)) {
        hasil.sudah++;
        return;
      }
      const dipakai = [];
      const tempat = j => {
        dipakai.push(j);
        return `\n\uE000${dipakai.length - 1}\uE000\n`;
      };
      const cari = alamat => {
        let a = alamat;
        try {
          a = decodeURIComponent(alamat);
        } catch {}
        const u = [...wadah(c.jalur).split('/'), ...a.split('/')]
          .reduce((r, x) => (x === '..' ? r.pop() : x && x !== '.' && r.push(x), r), [])
          .join('/');
        return gambar.has(u) && u;
      };
      const html = /\.html?$/i.test(c.jalur);
      let isi = html
        ? dariHtml(mentah)
        : dariPolos(
            mentah.replace(/!\[[^\]\n]*\]\(<?([^)>\n]+?)>?(?: "[^"\n]*")?\)/g, (m, a) => {
              const g = cari(a);
              return g ? tempat(g) : m;
            }),
          );
      for (const g of c.foto) if (!dipakai.includes(g)) isi = isi.trimEnd() + tempat(g).trimEnd();
      isi = isi.replace(/\n{3,}/g, '\n\n').trim();
      const ganti = new Map();
      for (const [i, g] of dipakai.entries()) {
        const b = await gambar
          .get(g)
          .ambil()
          .catch(() => null);
        const [f] = b ? await simpanGambar([b], true) : [];
        if (f) {
          hasil.foto++;
          ganti.set(i, `![](foto:${f})`);
        } else {
          hasil.fotoGagal++;
          ganti.set(i, `[foto ${nama(g)} tidak bisa dibawa]`);
        }
      }
      isi = isi.replace(/^\uE000(\d+)\uE000$/gm, (_, i) => ganti.get(+i));
      const baris = isi.split('\n');
      const kepala = baris[0].replace(/^# /, '');
      const a = huruf(kepala);
      const b = huruf(nm);
      const samaJudul = a && b && !kepala.startsWith('![](foto:') && (a === b || (b.length >= 12 && a.startsWith(b)));
      const bagian = bagi(samaJudul ? kepala : nm, samaJudul ? baris.slice(1).join('\n') : isi);
      if (c.map && !map.has(c.map)) {
        const f = simpanan.idBaru('f');
        map.set(c.map, f);
        await simpanan.tulis(f, 'folder', { nama: c.map });
        hasil.id.push(f);
      }
      const waktu = Math.min(c.waktu || Date.now(), Date.now());
      // Bagian pertama ditulis paling akhir: kalau terputus di tengah, mengulang akan melengkapinya.
      for (const [i, teks] of [...bagian.entries()].reverse()) {
        const x = i ? `${id}-${i + 1}` : id;
        await simpanan.tulis(x, 'catatan', {
          teks,
          dibuat: waktu,
          diubah: waktu,
          ...(c.map && { folder: map.get(c.map) }),
        });
        hasil.id.push(x);
      }
      hasil.masuk++;
    } catch (e) {
      console.warn(c.jalur, e);
      hasil.gagal.push(nama(c.jalur));
    }
  };
  // Beberapa sekaligus: menunggu disk satu per satu membuat ribuan file terasa lama.
  const antre = catatan.values();
  await Promise.all(
    Array.from({ length: 16 }, async () => {
      for (const c of antre) await satu(c);
    }),
  );
  for (const c of cadangan) {
    try {
      const j = JSON.parse(keTeks(await (await c.ambil()).arrayBuffer()));
      hasil.cadangan = (hasil.cadangan || 0) + (j.aplikasi === 'urus-diri' ? await imporBaru(j) : await imporLama(j));
    } catch (e) {
      console.warn(c.jalur, e);
      hasil.gagal.push(nama(c.jalur));
    }
  }
  return hasil;
}

export function bukaImpor() {
  const tempat = el('div', { class: 'impor' });
  const lembar = dialog('tanya', [tempat]);
  const isi = (...x) => tempat.replaceChildren(...x.flat().filter(Boolean));
  const tombol = (teks, kelas, onclick) => el('button', { type: 'button', class: kelas, onclick }, teks);
  const pilih = folder => {
    const i = el('input', {
      type: 'file',
      multiple: true,
      ...(!folder && { accept: '.zip,.txt,.text,.md,.markdown,.html,.htm,.json,text/plain,application/zip' }),
    });
    if (folder) i.webkitdirectory = true;
    i.onchange = () => periksa([...i.files]);
    i.click();
  };
  async function periksa(files) {
    if (!files.length) return;
    isi(el('h2', {}, 'Membaca file…'));
    const p = await pilah(files);
    const n = p.catatan.length;
    const map = new Set(p.catatan.map(c => c.map).filter(Boolean)).size;
    if (!n && !p.cadangan.length)
      return isi(
        el('h2', {}, 'Tidak ada catatan di situ'),
        el('p', {}, p.rusak[0] || 'Yang bisa dibaca: ZIP dari iCloud, .txt, .md, .html, dan cadangan Urus Diri.'),
        el(
          'div',
          { class: 'tombol' },
          tombol('Tutup', 'garis', () => lembar.close()),
          tombol('Pilih lagi', 'utama', awal),
        ),
      );
    isi(
      el('h2', {}, n ? `Ketemu ${n} catatan` : 'Ketemu cadangan'),
      n
        ? el('p', {}, map ? `Folder ikut dibawa (${map}). ` : '', 'Catatan yang sudah kamu punya tidak diubah.')
        : el('p', {}, 'Data yang sudah kamu punya tidak ditimpa.'),
      n &&
        el(
          'ul',
          { class: 'poin' },
          p.catatan.slice(0, 4).map(c => el('li', {}, tanpaAkhiran(nama(c.jalur)))),
          n > 4 && el('li', {}, `dan ${n - 4} lainnya`),
        ),
      p.lain > 0 && el('p', { class: 'kecil' }, `${p.lain} file jenis lain dilewati.`),
      p.rusak.map(x => el('p', { class: 'galat' }, x)),
      el(
        'div',
        { class: 'tombol' },
        tombol('Batal', 'garis', () => lembar.close()),
        tombol('Masukkan', 'utama', () => jalan(p)),
      ),
    );
  }
  async function jalan(p) {
    const ket = el('p', { role: 'status' });
    const n = p.catatan.length;
    isi(el('h2', {}, 'Memasukkan…'), ket, el('p', { class: 'kecil' }, 'Jangan tutup aplikasinya dulu.'));
    const h = await masukkan(p, i => {
      ket.textContent = `${i + 1} dari ${n}`;
    });
    const total = h.masuk + (h.cadangan || 0);
    const teks = h.cadangan === undefined ? `${h.masuk} catatan sudah masuk` : `${total} data sudah masuk`;
    if (!lembar.open) return kabar(teks + '.');
    isi(
      el('h2', {}, total ? teks : 'Tidak ada yang baru'),
      h.sudah > 0 && el('p', {}, `${h.sudah} sudah pernah dimasukkan, jadi dilewati.`),
      h.foto > 0 && el('p', {}, `${h.foto} foto ikut dibawa.`),
      h.fotoGagal > 0 &&
        el('p', {}, `${h.fotoGagal} foto tidak bisa dibuka browser ini. Tempatnya ditandai di catatannya.`),
      h.gagal.length > 0 &&
        el(
          'div',
          { class: 'galat' },
          `${h.gagal.length} file tidak terbaca: ${h.gagal.slice(0, 5).join(', ')}${h.gagal.length > 5 ? ', dan lainnya' : ''}.`,
        ),
      el(
        'div',
        { class: 'tombol' },
        h.id.length > 0 &&
          tombol('Urungkan', 'garis', async () => {
            await simpanan.hapus(h.id);
            lembar.close();
            kabar('Dibatalkan. Catatan yang tadi masuk sudah dibuang.');
          }),
        h.masuk > 0
          ? el('a', { class: 'utama', href: '#/catatan', onclick: () => lembar.close() }, 'Lihat catatan')
          : tombol('Selesai', 'utama', () => lembar.close()),
      ),
    );
  }
  function awal() {
    const laptop = matchMedia('(min-width: 860px)').matches && 'webkitdirectory' in HTMLInputElement.prototype;
    isi(
      el('h2', {}, 'Masukkan catatan'),
      el('p', {}, 'Pilih banyak file .txt sekaligus, atau file ZIP. ZIP tidak perlu dibuka dulu.'),
      el(
        'div',
        { class: 'tombol tegak' },
        tombol('Pilih file', 'utama', () => pilih()),
        laptop && tombol('Pilih satu folder', 'garis', () => pilih(true)),
      ),
      el(
        'details',
        {},
        el('summary', {}, 'Cara mengambil dari iCloud'),
        el(
          'ol',
          {},
          el(
            'li',
            {},
            'Buka ',
            el(
              'a',
              { href: 'https://privacy.apple.com', target: '_blank', rel: 'noopener noreferrer' },
              'privacy.apple.com',
            ),
            ' lalu masuk dengan akun Apple-mu.',
          ),
          el('li', {}, 'Minta salinan data, lalu centang catatan iCloud saja.'),
          el('li', {}, 'Tunggu kabar dari Apple, paling lama sekitar 7 hari.'),
          el('li', {}, 'Unduh ZIP-nya, lalu pilih di sini.'),
        ),
        el('p', { class: 'kecil' }, 'Dari Apple, tebal, miring, dan tabel bisa tidak ikut.'),
      ),
      el(
        'div',
        { class: 'tombol' },
        tombol('Batal', 'polos', () => lembar.close()),
      ),
    );
  }
  awal();
}

async function imporBaru(j) {
  let n = 0;
  for (const [id, data] of Object.entries(j.foto || {}))
    if (/^[\w-]{1,64}$/.test(id) && /^data:image\/(jpeg|png|webp);base64,/.test(data) && !(await simpanan.bacaFoto(id)))
      await simpanan.simpanFoto(id, await (await fetch(data)).blob(), true);
  for (const r of j.rekaman || []) {
    if (
      !/^[\w-]{1,64}$/.test(r.id) ||
      !['catatan', 'folder', 'tugas', 'rutin', 'hari'].includes(r.jenis) ||
      !r.isi ||
      simpanan.semua.has(r.id)
    )
      continue;
    await simpanan.tulis(r.id, r.jenis, r.isi);
    n++;
  }
  return n;
}

const denganKet = (teks, ket) => (ket?.trim() ? `${teks} (${ket.trim().replace(/\s*\n\s*/g, ' ')})` : teks);
/** Cadangan dari aplikasi lama. ID-nya diturunkan dari ID lama, jadi mengimpor dua kali tidak menggandakan. */
export async function imporLama(berkasLama) {
  if (!Array.isArray(berkasLama.notes) && !Array.isArray(berkasLama.priorities) && !Array.isArray(berkasLama.habits))
    throw new Error('Bukan cadangan Urus Diri.');
  let jumlah = 0;
  const id = (a, x) => (a + String(x).replace(/[^\w-]/g, '')).slice(0, 64);
  const ms = x => Date.parse(x) || Date.now();
  const hidup = a => (a || []).filter(x => x && !x.deletedAt);
  const taruh = async (i, jenis, isi) => {
    if (simpanan.semua.has(i)) return;
    await simpanan.tulis(i, jenis, isi);
    jumlah++;
  };
  const map = new Map(
    simpanan.semua.size
      ? [...simpanan.semua.values()].filter(r => r.jenis === 'folder').map(r => [r.isi.nama, r.id])
      : [],
  );
  for (const c of hidup(berkasLama.notes)) {
    if (c.category && !map.has(c.category)) {
      const f = simpanan.idBaru('f');
      map.set(c.category, f);
      await simpanan.tulis(f, 'folder', { nama: c.category });
    }
    const isi = c.isEncrypted
      ? 'Catatan ini terkunci di aplikasi lama. Buka kuncinya di sana, lalu impor lagi.'
      : dariHtml(c.content || '');
    await taruh(id(c.isEncrypted ? 'lk-' : 'l-', c.id), 'catatan', {
      teks: [c.title?.trim(), isi].filter(Boolean).join('\n'),
      dibuat: ms(c.createdAt),
      diubah: ms(c.updatedAt),
      ...(c.category && { folder: map.get(c.category) }),
    });
  }
  for (const t of hidup(berkasLama.priorities))
    await taruh(id('l-', t.id), 'tugas', {
      teks: denganKet(t.text, t.completionNote),
      tanggal: t.scheduledFor?.slice(0, 10) || tgl(new Date(ms(t.updatedAt))),
      selesai: t.completed ? tgl(new Date(ms(t.updatedAt))) : null,
      dibuat: ms(t.updatedAt),
    });
  const cek = new Map();
  const hari = new Map();
  for (const l of hidup(berkasLama.habitLogs))
    if (l.completed) cek.set(l.date, { ...cek.get(l.date), [id('l-', l.habitId)]: 1 });
  const awal = [...cek.keys()].sort()[0];
  for (const h of hidup(berkasLama.habits)) {
    const buat = new Date(ms(h.createdAt));
    const mulai = tgl(buat);
    await taruh(id('l-', h.id), 'rutin', {
      nama: h.name,
      jam: '',
      mulai: awal && awal < mulai ? awal : mulai,
      hari: h.frequency === 'specific_days' ? h.specificDays || [] : h.frequency === 'weekly' ? [buat.getDay()] : [],
      ...(h.isArchived && { arsip: tgl() }),
    });
  }
  for (const r of hidup(berkasLama.routines))
    await taruh(id('l-', r.id), 'rutin', {
      nama: r.activity,
      jam: /^\d\d:\d\d/.exec(r.startTime || '')?.[0] || '',
      mulai: tgl(),
      hari: [],
    });
  // Aplikasi lama bisa menyimpan beberapa check-in untuk hari yang sama: gabungkan, jangan saling menimpa.
  const satukan = (...x) =>
    [
      ...new Set(
        x
          .flatMap(t => String(t || '').split('\n'))
          .map(t => t.trimEnd())
          .filter(t => t.trim()),
      ),
    ].join('\n');
  for (const r of hidup(berkasLama.reflections)) {
    const h = tgl(new Date(ms(r.date)));
    const d = hari.get(h) || {};
    const baris = a => (a || []).filter(x => typeof x === 'string' && x.trim()).join('\n');
    const kerja = [
      ...(r.todayPriorities || []).filter(x => x?.completed).map(x => denganKet(x.text, x.completionNote)),
      ...(r.todayRoutines || []).filter(x => x?.completedAt).map(x => denganKet(x.activity, x.completionNote)),
    ];
    const rencana = satukan(d.rencana, baris(r.priorities));
    const tautan = satukan(d.tautan, baris((r.images || []).filter(x => /^https?:\/\//.test(x))));
    const beres = satukan(d.kerja, baris(kerja));
    hari.set(h, {
      berhasil: satukan(d.berhasil, r.winOfDay),
      hambatan: satukan(d.hambatan, r.hurdle),
      besok: satukan(d.besok, r.smallChange),
      ...(rencana && { rencana }),
      ...(tautan && { tautan }),
      ...(beres && { kerja: beres }),
    });
  }
  for (const h of new Set([...cek.keys(), ...hari.keys()]))
    if (/^\d{4}-\d\d-\d\d$/.test(h)) await taruh('hari-' + h, 'hari', { ...hari.get(h), cek: cek.get(h) || {} });
  const ket = [
    ...hidup(berkasLama.routines).map(r => [
      r.activity,
      r.description,
      r.startTime && [r.startTime, r.endTime].filter(Boolean).join('–'),
    ]),
    ...hidup(berkasLama.habits).map(h => [
      h.name,
      h.description,
      h.frequency === 'every_n_days' && `tiap ${h.intervalDays} hari`,
    ]),
  ].filter(x => x[1]?.trim() || x[2]);
  if (ket.length)
    await taruh('l-keterangan-rutin', 'catatan', {
      teks: [
        'Keterangan rutin dari aplikasi lama',
        ...ket.map(
          ([nama, isi, jam]) =>
            `- ${[nama, jam].filter(Boolean).join(', ')}${
              isi?.trim()
                ? ': ' +
                  dariPolos(isi)
                    .replace(/\s*\n\s*/g, ' ')
                    .trim()
                : ''
            }`,
        ),
      ].join('\n'),
      dibuat: Date.now(),
      diubah: Date.now(),
    });
  for (const l of hidup(berkasLama.logs))
    if (l.content?.trim())
      await taruh(id('l-', l.id), 'catatan', {
        teks: dariPolos(l.content),
        dibuat: ms(l.timestamp),
        diubah: ms(l.timestamp),
      });
  return jumlah;
}

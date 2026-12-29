// Apa yang boleh dilihat AI, dan alat untuk mencarinya. Semuanya berjalan di perangkat: AI hanya menerima potongan
// yang ia minta, tidak pernah semua catatan sekaligus. Tanpa DOM, supaya bisa diuji di Node.
import { polosBaris, keluarkan } from './teks.js';
import { tgl, dariTgl, geser, fmt, terjadwal } from './tanggal.js';

/**
 * Satu-satunya pintu. Kalau ragu, jawabannya tidak: catatan terkunci (termasuk namanya), isi Sampah, yang ditandai
 * "Jangan dibaca AI", dan yang foldernya ditandai atau tidak dikenal di perangkat ini.
 */
export function boleh(r, semua, hari = true) {
  const i = r?.isi;
  if (!i) return false;
  if (['hari', 'tugas', 'rutin'].includes(r.jenis)) return !!hari;
  if (r.jenis !== 'catatan' || i.kunci || i.kunciLain || i.buang || i.tanpaAi) return false;
  if (!i.folder) return true;
  const f = semua.get(i.folder);
  return f?.jenis === 'folder' && !f.isi.tanpaAi;
}

const tanggal = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
const panjang = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const hariRapi = h => (/^\d{4}-\d\d-\d\d$/.test(h) ? tanggal(dariTgl(h)) : 'tanpa tanggal');
export const potong = (s, n) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s);
const NAMA = { catatan: 'Catatan', hari: 'Check-in', tugas: 'Tugas', rutin: 'Rutin' };

/** Isian hari yang dibaca AI, berurutan. Isian baru cukup ditambah di sini; yang lama tetap ada untuk data lama. */
const ISIAN_HARI = [
  ['Overall', 'overall'],
  ['Momen', 'momen'],
  ['Kemenangan', 'berhasil'],
  ['Hambatan', 'hambatan'],
  ['Satu perubahan kecil', 'besok'],
  ['Rencana', 'rencana'],
  ['Pekerjaan', 'kerja'],
];

/** Bentuk seragam untuk dicari: { judul, isi, hari: [tanggal], ke } */
const ingat = new WeakMap();
export function lihat(r) {
  let x = ingat.get(r.isi);
  if (x) return x;
  const i = r.isi;
  if (r.jenis === 'catatan') {
    const teks = keluarkan(i.teks || '');
    const judul =
      (i.teks || '')
        .split('\n')
        .map(b => polosBaris(b).trim())
        .find(Boolean) || 'Catatan tanpa judul';
    x = {
      judul: potong(judul, 80),
      isi: teks,
      hari: [i.dibuat, i.diubah].filter(Boolean).map(t => tgl(new Date(t))),
      ke: (i.corat ? '#/corat/' : '#/catatan/') + r.id,
    };
  } else if (r.jenis === 'hari') {
    const h = r.id.slice(5);
    x = {
      judul: 'Check-in ' + tanggal(dariTgl(h)),
      isi: ISIAN_HARI.map(([k, n]) => [k, i[n]])
        .filter(([, v]) => typeof v === 'string' && v.trim())
        .map(([k, v]) => `${k}: ${v.trim()}`)
        .join('\n'),
      hari: [h],
      ke: '#/hari/' + h,
    };
  } else if (r.jenis === 'tugas') {
    x = {
      judul: potong(i.teks || 'Tugas', 80),
      isi: `${i.teks || ''}\n${i.selesai ? 'Selesai ' + hariRapi(i.selesai) : 'Belum selesai, untuk ' + hariRapi(i.tanggal) + (i.jam ? ' jam ' + i.jam : '')}`,
      hari: [i.selesai || i.tanggal || ''],
      ke: '#/hari/' + (i.selesai || i.tanggal),
    };
  } else {
    x = {
      judul: potong(i.nama || 'Rutin', 80),
      isi: `${i.nama || ''}${i.jam ? ', jam ' + i.jam : ''}, sejak ${hariRapi(i.mulai)}${i.arsip ? ', berhenti ' + hariRapi(i.arsip) : ''}`,
      hari: [],
      ke: '#/hari',
    };
  }
  x.cari = kecil(x.isi);
  x.cariJudul = kecil(x.judul);
  ingat.set(i, x);
  return x;
}
const kecil = s =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export const kataDari = s =>
  [...new Set(kecil(s).match(/[\p{L}\p{N}]+/gu) || [])].filter(k => k.length > 1).slice(0, 24);
const jumlah = (s, k) => {
  let n = 0;
  for (let i = s.indexOf(k); i >= 0 && n < 20; i = s.indexOf(k, i + k.length)) n++;
  return n;
};

/** Contoh pertanyaan yang memang ada jawabannya di tulisan pengguna, paling banyak tiga. Disusun di perangkat, tanpa AI. */
export function contohTanya(semua, hari = true) {
  const kini = tgl();
  const ada = [...semua.values()].filter(r => boleh(r, semua, hari));
  const jenis = j => ada.filter(r => r.jenis === j);
  const hasil = [];
  const cekin = n => jenis('hari').filter(r => r.id.slice(5) > geser(kini, -n) && r.id.slice(5) <= kini);
  if (cekin(30).filter(r => r.isi.hambatan?.trim()).length > 1)
    hasil.push('Apa yang paling sering menghambatku sebulan ini?');
  const c = jenis('catatan')
    .filter(r => r.id !== 'c-selamat-datang' && (r.isi.teks || '').trim().length > 40)
    .sort((a, b) => b.isi.diubah - a.isi.diubah)[0];
  if (c) hasil.push(`Apa inti catatan “${potong(lihat(c).judul, 40)}”?`);
  if (cekin(7).some(r => lihat(r).isi) || jenis('tugas').some(r => r.isi.selesai > geser(kini, -7)))
    hasil.push('Minggu ini aku sudah ngapain saja?');
  if (jenis('tugas').some(r => !r.isi.selesai && r.isi.tanggal <= kini)) hasil.push('Tugas apa yang belum kukerjakan?');
  if (jenis('catatan').length > 4) hasil.push('Akhir-akhir ini aku banyak menulis tentang apa?');
  return hasil.slice(0, 3);
}

const UMUM = new Set(
  'yang dengan untuk dari pada tentang adalah berapa siapa kapan kenapa mengapa bagaimana gimana dimana mana catatan catatanku aku saya punya pernah sudah udah belum bisa kali saja semua sekali paling atau juga kalau ada isi apa ini itu'.split(
    ' ',
  ),
);
/** Catatan yang cocok dengan pertanyaan tapi ditandai jangan dibaca AI. Hanya untuk ditampilkan di layar, tidak pernah dikirim. */
export function cocokDitandai(semua, tanya) {
  const k = kataDari(tanya).filter(q => q.length > 2 && !UMUM.has(q));
  const perlu = Math.max(1, Math.ceil(k.length / 2));
  if (!k.length) return [];
  return [...semua.values()]
    .filter(r => r.jenis === 'catatan' && !r.isi.kunci && !r.isi.kunciLain && !r.isi.buang && !boleh(r, semua))
    .map(r => ({ id: r.id, x: lihat(r) }))
    .filter(({ x }) => k.filter(q => x.cari.includes(q)).length >= perlu)
    .slice(0, 3)
    .map(({ x }) => ({ judul: x.judul, ke: x.ke }));
}

/** Beri nilai kecocokan pada tiap { x: lihat(r) }; yang tidak memuat satu kata pun dibuang. Kata yang jarang lebih berarti. */
export function nilai(semuanya, k) {
  const berat = k.map(q => Math.log(1 + semuanya.length / (1 + semuanya.filter(({ x }) => x.cari.includes(q)).length)));
  return semuanya
    .map(d => ({
      ...d,
      nilai: k.reduce((n, q, i) => {
        const j = jumlah(d.x.cari, q);
        return j ? n + berat[i] * (1 + Math.log(j)) * (d.x.cariJudul.includes(q) ? 2 : 1) : n;
      }, 0),
    }))
    .filter(d => d.nilai);
}
/** Potongan di sekitar kata yang ketemu. */
export function cuplik(x, kata) {
  const isi = x.isi.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const bagian = [];
  let akhir = -1;
  for (const p of kata
    .map(k => x.cari.indexOf(k))
    .filter(p => p >= 0)
    .sort((a, b) => a - b)) {
    if (p < akhir || bagian.length === 3) continue;
    const a = Math.max(0, p - 70);
    const z = Math.min(isi.length, p + 150);
    bagian.push((a ? '…' : '') + isi.slice(a, z).replace(/\s+/g, ' ').trim() + (z < isi.length ? '…' : ''));
    akhir = z;
  }
  return bagian.length ? bagian.join(' ') : potong(isi.replace(/\s+/g, ' ').trim(), 160);
}

const HARI = { type: 'string', description: 'Tanggal berbentuk YYYY-MM-DD.' };
const objek = (properties, required = []) => ({ type: 'object', properties, required });
/** @returns daftar alat untuk AI. Check-in, tugas, dan rutin hanya ditawarkan kalau diizinkan. */
export const daftarAlat = hari => [
  {
    nama: 'cari',
    guna: `Cari di catatan${hari ? ', check-in harian, tugas, dan rutin' : ''} pengguna. Hasilnya daftar bernomor berisi cuplikan, yang paling cocok di atas. Pencariannya mencocokkan huruf, bukan arti, jadi isi beberapa kata sekaligus: kata dasar, sinonim, dan padanan bahasa Inggrisnya. Kosongkan kata untuk melihat yang terbaru.`,
    skema: objek({
      kata: { type: 'string', description: 'Kata-kata yang dicari, dipisah spasi.' },
      jenis: {
        type: 'string',
        enum: ['semua', 'catatan', ...(hari ? ['hari', 'tugas', 'rutin'] : [])],
        description: 'Bawaannya semua.',
      },
      dari: HARI,
      sampai: HARI,
      lewati: { type: 'integer', description: 'Lewati sekian hasil pertama, untuk melihat lanjutannya.' },
    }),
  },
  {
    nama: 'baca',
    guna: 'Baca isi lengkap dari hasil pencarian. Pakai sebelum menjawab kalau cuplikannya belum cukup.',
    skema: objek(
      {
        nomor: {
          type: 'array',
          items: { type: 'integer' },
          description: 'Nomor dari hasil pencarian, paling banyak 6.',
        },
        mulai: { type: 'integer', description: 'Mulai dari huruf ke sekian, untuk lanjutan catatan panjang.' },
      },
      ['nomor'],
    ),
  },
  ...(hari
    ? [
        {
          nama: 'lihat_hari',
          guna: 'Lihat hari-hari pengguna dalam satu rentang: semua check-in, tugas, dan berapa kali tiap rutin dijalankan. Paling cocok untuk pertanyaan tentang kebiasaan, minggu ini, atau bulan ini.',
          skema: objek({ dari: HARI, sampai: HARI }, ['dari', 'sampai']),
        },
      ]
    : []),
  {
    nama: 'usulkan_catatan',
    guna: 'Tampilkan rancangan catatan baru dengan tombol simpan. Hanya kalau pengguna meminta sesuatu dijadikan catatan. Ini tidak menyimpan apa pun: pengguna yang menekan tombolnya.',
    skema: objek(
      {
        judul: { type: 'string' },
        isi: { type: 'string', description: 'Isi catatan. Boleh memakai "- ", "1. ", "- [ ] ", "# ", dan **tebal**.' },
      },
      ['judul', 'isi'],
    ),
  },
];

const tanggalSah = s => (typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && tgl(dariTgl(s)) === s ? s : null);
const TAMPIL = 12;
const MAKS_BACA = 12_000;
const MAKS_HARI = 18_000;

/** Pembaca untuk satu obrolan. Nomor sumbernya tetap sama selama obrolan itu. */
export class Pembaca {
  constructor(semua, hari = true) {
    Object.assign(this, { semua, hari, nomor: new Map(), id: [] });
  }
  boleh(id) {
    return boleh(this.semua.get(id), this.semua, this.hari);
  }
  /** Semua yang pernah ditunjukkan ke AI masih boleh dibaca? */
  get masihBoleh() {
    return this.id.every(id => this.boleh(id));
  }
  no(id) {
    if (!this.nomor.has(id)) {
      this.id.push(id);
      this.nomor.set(id, this.id.length);
    }
    return this.nomor.get(id);
  }
  /** @returns {{ judul, ke, jenis } | null} */
  sumber(n) {
    const id = this.id[n - 1];
    if (!id || !this.boleh(id)) return null;
    const r = this.semua.get(id);
    const { judul, ke } = lihat(r);
    return { judul, ke, jenis: r.jenis };
  }

  #daftar(jenis, dari, sampai) {
    return [...this.semua.values()]
      .filter(r => r.jenis !== 'folder' && (!jenis || r.jenis === jenis) && boleh(r, this.semua, this.hari))
      .map(r => ({ r, x: lihat(r) }))
      .filter(
        ({ x }) =>
          x.isi.trim() &&
          ((!dari && !sampai) || !x.hari.length || x.hari.some(h => (!dari || h >= dari) && (!sampai || h <= sampai))),
      );
  }
  #kepala({ r, x }) {
    const f = r.jenis === 'catatan' && r.isi.folder && this.semua.get(r.isi.folder)?.isi.nama;
    return `[${this.no(r.id)}] ${NAMA[r.jenis]}: ${x.judul}${r.jenis === 'catatan' ? ` (${f ? `folder ${f}, ` : ''}diubah ${tanggal(new Date(r.isi.diubah || r.isi.dibuat || 0))})` : ''}`;
  }

  cari({ kata = '', jenis, dari, sampai, lewati }) {
    const k = kataDari(String(kata));
    const semuanya = this.#daftar(
      ['catatan', 'hari', 'tugas', 'rutin'].includes(jenis) ? jenis : null,
      tanggalSah(dari),
      tanggalSah(sampai),
    );
    const baru = d => d.x.hari.reduce((a, b) => (a > b ? a : b), '');
    let hasil;
    if (k.length) {
      hasil = nilai(semuanya, k).sort((a, b) => b.nilai - a.nilai || (baru(b) > baru(a) ? 1 : -1));
    } else hasil = semuanya.sort((a, b) => (baru(b) > baru(a) ? 1 : baru(b) < baru(a) ? -1 : 0));
    const mulai = Math.max(0, Math.trunc(+lewati) || 0);
    const tampil = hasil.slice(mulai, mulai + TAMPIL);
    if (!tampil.length)
      return hasil.length ? 'Tidak ada hasil lagi.' : 'Tidak ketemu. Coba kata lain yang artinya mirip.';
    return (
      `${hasil.length} hasil${hasil.length > tampil.length ? `, ini urutan ${mulai + 1} sampai ${mulai + tampil.length}` : ''}.\n` +
      tampil.map(d => `${this.#kepala(d)}\n${cuplik(d.x, k)}`).join('\n\n')
    );
  }

  baca({ nomor, mulai }) {
    const n = [...new Set((Array.isArray(nomor) ? nomor : [nomor]).map(Number))].slice(0, 6);
    const awal = Math.max(0, Math.trunc(+mulai) || 0);
    return n
      .map(i => {
        const id = this.id[i - 1];
        if (!id || !this.boleh(id)) return `[${i}] tidak ada. Pakai nomor dari hasil pencarian.`;
        const r = this.semua.get(id);
        const x = lihat(r);
        const isi = x.isi.slice(awal, awal + MAKS_BACA);
        const sisa = x.isi.length - awal - isi.length;
        return `${this.#kepala({ r, x })}\n${isi}${sisa > 0 ? `\n(terpotong, masih ada ${sisa} huruf; lanjutkan dengan mulai=${awal + isi.length})` : ''}`;
      })
      .join('\n\n');
  }

  lihat_hari({ dari, sampai }) {
    if (!this.hari) return 'Pengguna tidak mengizinkan ini dibaca.';
    let a = tanggalSah(dari);
    let z = tanggalSah(sampai);
    if (!a || !z) return 'Tanggalnya harus berbentuk YYYY-MM-DD.';
    if (a > z) [a, z] = [z, a];
    if (geser(z, -366) > a) a = geser(z, -366);
    const kini = tgl();
    const rutin = this.#daftar('rutin');
    const tugas = this.#daftar('tugas', a, z);
    const baris = [];
    for (const { r } of rutin) {
      let jadwal = 0;
      let jalan = 0;
      for (let h = a; h <= z && h <= kini; h = geser(h, 1))
        if (terjadwal(r.isi, h)) {
          jadwal++;
          if (this.semua.get('hari-' + h)?.isi.cek?.[r.id]) jalan++;
        }
      if (jadwal) baris.push(`[${this.no(r.id)}] Rutin ${r.isi.nama}: ${jalan} dari ${jadwal} kali`);
    }
    const hasil = [`${panjang(dariTgl(a))} sampai ${panjang(dariTgl(z))}.`, ...baris];
    let huruf = 0;
    let h = z;
    for (; h >= a; h = geser(h, -1)) {
      const r = this.semua.get('hari-' + h);
      const x = r && lihat(r);
      const t = tugas.filter(d => d.x.hari[0] === h);
      if (!x?.isi && !t.length) continue;
      const isi =
        `\n${panjang(dariTgl(h))}` +
        (x?.isi ? `\n[${this.no(r.id)}] Check-in\n${x.isi}` : '') +
        t
          .map(({ r }) => `\n[${this.no(r.id)}] Tugas ${r.isi.selesai ? 'selesai' : 'belum selesai'}: ${r.isi.teks}`)
          .join('');
      hasil.push(isi);
      huruf += isi.length;
      if (huruf > MAKS_HARI) {
        if (h > a) hasil.push(`\n(terpotong; untuk yang lebih lama, lihat lagi ${a} sampai ${geser(h, -1)})`);
        break;
      }
    }
    if (hasil.length === 1) hasil.push('Belum ada check-in, tugas, atau rutin di rentang ini.');
    return hasil.join('\n');
  }
}

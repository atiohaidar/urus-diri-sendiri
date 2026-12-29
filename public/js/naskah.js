// Penghubung antara layar yang sedang diketik dan penyimpanan.
// `lihat` adalah isi yang sudah tampil di layar; perubahan dari perangkat lain digabung terhadapnya.
import { semua, tulis } from './simpan.js';
import { kanon, gabungIsi } from './gabung.js';
import { kabar } from './ui.js';
import { jadwal } from './sinkron.js';
import { acak, bukaIsi, salin } from './kunci.js';
import { polosBaris } from './teks.js';

export class Naskah {
  /** @param {{id:string, jenis:string, awal?:object, baca:()=>object, pasang:(isi:object)=>void, sibuk?:()=>boolean}} o */
  constructor(o) {
    Object.assign(this, o);
    this.lihat = semua.get(o.id)?.isi || o.awal || {};
    this.kotor = false;
    this.jalan = 0;
  }
  ketik() {
    this.kotor = true;
    clearTimeout(this.pewaktu);
    this.pewaktu = setTimeout(() => this.simpan(), this.jeda?.() || 250);
  }
  async simpan() {
    clearTimeout(this.pewaktu);
    if (!this.kotor) return;
    this.kotor = false;
    const dulu = this.lihat;
    const isi = { ...dulu, ...this.baca(), diubah: Date.now() };
    this.lihat = isi;
    this.jalan++;
    try {
      await tulis(this.id, this.jenis, isi, semua.has(this.id) ? dulu : undefined);
      this.gagal = false;
    } catch (e) {
      console.error(e);
      if (this.lihat === isi) this.lihat = dulu;
      this.kotor = true;
      if (!this.gagal) kabar('Belum tersimpan. Penyimpanan perangkat mungkin penuh. Salin dulu tulisanmu.');
      this.gagal = true;
      this.pewaktu = setTimeout(() => this.simpan(), 3000);
    } finally {
      this.jalan--;
    }
    this.samakan();
  }
  /** Masukkan perubahan dari luar ke layar, tanpa menghapus yang sedang diketik. */
  samakan() {
    if (this.jalan || this.sibuk?.() || this.tutup) return;
    const luar = semua.get(this.id)?.isi;
    if (!luar || kanon(luar) === kanon(this.lihat)) return;
    if (luar.kunci) {
      // baru saja dikunci di tab atau perangkat lain
      if (this.kotor) this.simpan();
      else this.gantiRupa?.();
      return;
    }
    const layar = { ...this.lihat, ...this.baca() };
    const jadi = gabungIsi(this.lihat, layar, luar);
    this.lihat = luar;
    this.pasang(jadi);
    if (kanon({ ...jadi, diubah: 0 }) !== kanon({ ...luar, diubah: 0 })) this.ketik();
  }
}

/** Naskah untuk catatan terkunci: yang tampil isi aslinya, yang disimpan acakannya. */
export class NaskahKunci extends Naskah {
  /** `o.bukaan` adalah hasil bukaIsi dari isi yang sekarang tersimpan (`o.tersimpan`). */
  constructor(o) {
    super(o);
    this.rahasia = true;
    this.kunciku = salin();
    this.lihat = o.bukaan.isi;
    this.sisa = o.bukaan.sisa;
    this.antre = Promise.resolve();
  }
  async segel(isi) {
    const { teks, corat: _, ...lain } = isi;
    const kunci = await acak(this.id, teks, this.tersimpan.kunci, this.kunciku);
    const nama = isi.ikut
      ? teks
          .split('\n')
          .map(b => polosBaris(b).trim())
          .find(Boolean)
          ?.slice(0, 120)
      : this.tersimpan.teks;
    return { ...lain, teks: nama || 'Catatan terkunci', kunci, ...(this.sisa.length && { kunciLain: this.sisa }) };
  }
  simpan() {
    clearTimeout(this.pewaktu);
    if (!this.kotor) return this.antre;
    this.kotor = false;
    const dulu = this.lihat;
    const isi = { ...dulu, ...this.baca(), diubah: Date.now() }; // layar dibaca sekarang juga
    this.lihat = isi;
    this.jalan++;
    return (this.antre = this.antre
      .then(async () => {
        try {
          const baru = await this.segel(isi);
          await tulis(this.id, this.jenis, baru, this.tersimpan);
          this.tersimpan = baru;
          this.gagal = false;
        } catch (e) {
          console.error(e);
          if (this.lihat === isi) this.lihat = dulu;
          this.kotor = true;
          if (!this.gagal) kabar('Belum tersimpan. Penyimpanan perangkat mungkin penuh. Salin dulu tulisanmu.');
          this.gagal = true;
          this.pewaktu = setTimeout(() => this.simpan(), 3000);
        } finally {
          this.jalan--;
        }
      })
      .then(() => this.samakan()));
  }
  async samakan() {
    if (this.jalan || this.sibuk?.() || this.tutup) return;
    const luar = semua.get(this.id)?.isi;
    if (!luar || kanon(luar) === kanon(this.tersimpan)) return;
    if (!luar.kunci) {
      if (this.kotor) this.simpan();
      else this.gantiRupa?.();
      return;
    }
    let b;
    try {
      b = await bukaIsi(this.id, luar, this.kunciku);
    } catch {
      if (this.kotor) this.simpan();
      else this.gantiRupa?.();
      return;
    }
    // Selagi membuka, mungkin sudah ada ketikan atau versi yang lebih baru lagi.
    if (this.jalan || this.sibuk?.() || this.tutup) return;
    if (semua.get(this.id)?.isi !== luar) return this.samakan();
    const layar = { ...this.lihat, ...this.baca() };
    const jadi = gabungIsi(this.lihat, layar, b.isi);
    this.tersimpan = luar;
    this.lihat = b.isi;
    this.sisa = b.sisa;
    this.pasang(jadi);
    if (kanon({ ...jadi, diubah: 0 }) !== kanon({ ...b.isi, diubah: 0 })) this.ketik();
    else if (b.digabung) this.rapikan();
  }
  /**
   * Simpan hasil gabungan, tapi cukup dari satu perangkat. Acakannya selalu berbeda walau isinya sama, jadi kalau semua
   * perangkat menyimpan bersamaan, mereka bentrok lagi tanpa henti. Tiap perangkat menunggu acak, lalu mengecek dulu
   * apakah sudah dirapikan yang lain. Selama menunggu tidak ada yang hilang: kedua versi masih tersimpan.
   */
  rapikan() {
    clearTimeout(this.rapi);
    const jarak = 5000 * 2 ** Math.min((this.coba = (this.coba ?? -1) + 1), 4);
    // Tulisan yang dibuat sebelum perangkatnya tahu catatan ini dikunci masih terbaca: kunci sekarang juga.
    const terbaca =
      !this.coba && (semua.get(this.id)?.isi.kunciLain || []).some(x => !x.kunci || (x.dasar && !x.dasar.kunci));
    this.rapi = setTimeout(
      () => {
        jadwal(); // ambil kabar terbaru dulu
        this.rapi = setTimeout(
          async () => {
            if (this.tutup || this.kotor) return; // kalau sedang mengetik, simpanannya sekalian merapikan
            if (this.jalan || this.sibuk?.() || !navigator.onLine) return this.rapikan();
            if ((semua.get(this.id)?.isi.kunciLain || []).length <= this.sisa.length) return;
            this.kotor = true;
            await this.simpan();
            jadwal();
          },
          terbaca ? 0 : 1000,
        );
      },
      terbaca ? 0 : Math.random() * jarak,
    );
  }
}

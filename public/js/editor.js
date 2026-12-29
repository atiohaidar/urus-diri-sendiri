// Editor catatan. Tiap baris adalah satu <div data-t>, jadi isinya selalu bisa dibaca balik dengan pasti.
// Operasi yang mengubah susunan baris (Enter, hapus lintas baris, tempel) ditangani sendiri;
// ketikan biasa dibiarkan ke browser supaya papan ketik HP, saran kata, dan aksara lain tetap normal.
import { gabungTeks } from './gabung.js';
import { bacaBaris, tulisBaris, bacaGaya, tulisGaya, dariPolos, dariHtml, keluarkan } from './teks.js';

const DAFTAR = new Set(['c', 'l', 'n']);

export class Editor {
  /** @param {{saatUbah:Function, saatFoto:(f:File[])=>void, alamatFoto:(id:string)=>Promise<string>, saatPosisi:Function}} opsi */
  constructor(akar, opsi) {
    this.el = akar;
    this.opsi = opsi;
    this.susun = false; // sedang menyusun kata (IME)
    this.lampau = [];
    this.depan = [];
    this.luarnya = [];
    this.lewat = 0;
    // Catatan bisa ribuan baris. Hanya baris yang berubah yang dibaca ulang; sisanya diambil dari ingatan.
    this.ingat = new WeakMap();
    this.berubah = new Set();
    this.pantau = new MutationObserver(r => this.#catat(r));
    this.pantau.observe(akar, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-t', 'data-lv', 'data-on', 'data-foto', 'style'],
    });
    akar.addEventListener('beforeinput', e => this.#sebelum(e));
    akar.addEventListener('input', e => this.#sesudah(e));
    akar.addEventListener('keydown', e => {
      this.ketikan = Date.now();
      this.#tombol(e);
    });
    akar.addEventListener('compositionstart', () => {
      this.susun = true;
    });
    akar.addEventListener('compositionend', () => {
      this.susun = false;
      this.#sesudah({});
      opsi.saatSelesaiSusun?.();
    });
    akar.addEventListener('paste', e => this.#tempel(e));
    akar.addEventListener('copy', e => this.#salin(e));
    akar.addEventListener('cut', e => {
      if (this.#salin(e)) this.#ubah(() => this.#buangPilihan());
    });
    akar.addEventListener('drop', e => {
      const f = [...(e.dataTransfer?.files || [])].filter(x => x.type.startsWith('image/'));
      e.preventDefault();
      if (f.length) opsi.saatFoto(f);
    });
    // Mengetuk kotak ceklis tidak memunculkan papan ketik.
    akar.addEventListener('pointerdown', e => {
      this.ketuk = this.#kotak(e);
    });
    akar.addEventListener('mousedown', e => {
      if (this.#kotak(e)) e.preventDefault();
    });
    akar.addEventListener('click', e => {
      const b = this.#kotak(e);
      if (b && b === this.ketuk && this.aktif) {
        e.preventDefault();
        this.#ubah(() => b.toggleAttribute('data-on'));
        return;
      }
      const f = e.target.closest?.('[data-t=f]');
      if (f) this.#pilihFoto(f);
    });
    document.addEventListener('selectionchange', () => {
      const b = this.nanti?.length && this.#baris(getSelection().anchorNode);
      if (b?.classList?.contains('nanti')) this.#pastikan(b);
      // Menunggu jeda: menyegarkan tombol di setiap huruf membuat ketikan tersendat di HP lambat.
      clearTimeout(this.tundaPosisi);
      this.tundaPosisi = setTimeout(() => {
        if (this.el.contains(document.activeElement)) opsi.saatPosisi?.();
      }, 120);
    });
  }

  get aktif() {
    return this.el.contentEditable === 'true';
  }
  set aktif(v) {
    this.el.contentEditable = String(v);
  }

  // ---------- isi ----------
  pasang(teks) {
    this.el.replaceChildren(...teks.split('\n').map(b => this.#blokIngat(b)));
    this.lampau = [];
    this.depan = [];
    this.luarnya = [];
    this.lewat = 0;
    this.catatan = teks;
    this.waktu = 0;
    this.posisi = null;
    this.#kosong();
    this.#susul();
  }
  /** Catatan panjang tampil bertahap supaya cepat terbuka. Semua barisnya sudah ada di halaman, hanya belum ditata. */
  #susul() {
    clearTimeout(this.pewaktuSusul);
    const anak = this.el.children;
    this.nanti = [];
    this.ketikan = 0;
    for (let i = 150; i < anak.length; i++) {
      anak[i].classList.add('nanti');
      this.nanti.push(anak[i]);
    }
    // Mengalah selagi orang mengetik.
    const lanjut = () => {
      if (Date.now() - this.ketikan > 500) this.tampilkan(40);
      if (this.nanti.length) this.pewaktuSusul = setTimeout(lanjut, 30);
    };
    if (this.nanti.length) this.pewaktuSusul = setTimeout(lanjut, 120);
  }
  /** Tata sekian baris lagi. false kalau semuanya sudah tampil. */
  tampilkan(n = Infinity) {
    const s = this.nanti?.splice(0, n) || [];
    s.forEach(b => b.classList.remove('nanti'));
    return s.length > 0;
  }
  #pastikan(b) {
    while (b.classList.contains('nanti') && this.tampilkan(300));
  }

  teks() {
    this.#catat(this.pantau.takeRecords());
    const hasil = [];
    for (let b = this.el.firstElementChild; b; b = b.nextElementSibling) {
      let s = this.ingat.get(b);
      if (s === undefined) this.ingat.set(b, (s = this.#barisDari(b)));
      hasil.push(s);
    }
    return hasil.join('\n');
  }
  #catat(rekaman) {
    for (const r of rekaman) {
      if (r.target === this.el) {
        r.addedNodes.forEach(n => this.berubah.add(n));
        continue;
      }
      const b = this.#baris(r.target);
      if (b) {
        this.ingat.delete(b);
        this.berubah.add(b);
      }
    }
  }

  /** Ganti ke teks baru tanpa mengganggu kursor: hanya baris yang berbeda yang disentuh. */
  terap(teks, diam) {
    const lama = this.teks();
    if (lama === teks) return;
    const p = document.activeElement === this.el ? this.kursor() : null;
    const a = lama.split('\n');
    const b = teks.split('\n');
    const anak = [...this.el.children];
    let x = 0;
    while (x < a.length && x < b.length && a[x] === b[x]) x++;
    let y = 0;
    while (y < a.length - x && y < b.length - x && a[a.length - 1 - y] === b[b.length - 1 - y]) y++;
    const lamaTeks = p && anak[p.b]?.textContent;
    const baru = b.slice(x, b.length - y).map(s => this.#blokIngat(s));
    anak.slice(x, a.length - y).forEach(n => n.remove());
    if (x) this.el.children[x - 1].after(...baru);
    else this.el.prepend(...baru);
    if (!diam) this.catatan = teks;
    this.#kosong();
    if (!p) return;
    if (p.b >= a.length - y)
      p.b += b.length - a.length; // baris di bawah perubahan
    else if (p.b >= x) {
      // Kursor ada di daerah yang berubah: cari baris yang paling mirip, lalu geser sesuai sisipan sebelum kursor.
      const calon = [...this.el.children].slice(x, b.length - y).map(n => n.textContent);
      const depan = lamaTeks.slice(0, p.o);
      const belakang = lamaTeks.slice(p.o);
      let i = calon.findIndex(s => s.startsWith(depan) && depan);
      if (i < 0) {
        i = calon.findIndex(s => s.endsWith(belakang) && belakang);
        if (i >= 0) p.o = calon[i].length - belakang.length;
      }
      p.b = i >= 0 ? x + i : Math.min(p.b, b.length - 1);
    }
    this.keKursor(p);
  }

  #blokIngat(baris) {
    const d = this.#blok(bacaBaris(baris));
    this.ingat.set(d, baris);
    return d;
  }
  #blok({ t, lv = 0, on, isi }) {
    const d = document.createElement('div');
    d.dataset.t = t;
    if (lv) d.dataset.lv = lv;
    if (on) d.dataset.on = '';
    if (t === 'f') {
      d.contentEditable = 'false';
      d.dataset.foto = isi;
      const img = document.createElement('img');
      img.alt = 'Foto';
      img.decoding = 'async';
      this.opsi.alamatFoto(isi).then(
        u => {
          img.src = u;
        },
        () => {
          d.dataset.gagal = '';
        },
      );
      d.append(img);
      return d;
    }
    for (const g of bacaGaya(isi)) {
      let n = document.createTextNode(g.s);
      for (const T of [g.i && 'i', g.b && 'b'])
        if (T) {
          const w = document.createElement(T);
          w.append(n);
          n = w;
        }
      d.append(n);
    }
    if (!d.textContent) d.replaceChildren(document.createElement('br'));
    return d;
  }

  #barisDari(b) {
    if (b.dataset.t === 'f') return tulisBaris({ t: 'f', isi: b.dataset.foto });
    const bagian = [];
    const jalan = (n, tb, i) => {
      if (n.nodeType === 3) {
        const s = n.data.replace(/\u00a0/g, ' ').replace(/[\n\u200b]/g, '');
        const z = bagian.at(-1);
        if (z && z.b === tb && z.i === i) z.s += s;
        else if (s) bagian.push({ s, b: tb, i });
      } else if (n.nodeType === 1) {
        const w = n.style.fontWeight;
        const nb = w ? w === 'bold' || +w >= 600 : tb || /^(B|STRONG)$/.test(n.tagName);
        const ni = i || /^(I|EM)$/.test(n.tagName);
        n.childNodes.forEach(c => jalan(c, nb, ni));
      }
    };
    b.childNodes.forEach(c => jalan(c, false, false));
    return tulisBaris({ t: b.dataset.t || 'p', lv: +b.dataset.lv || 0, on: 'on' in b.dataset, isi: tulisGaya(bagian) });
  }

  #kosong() {
    this.el.toggleAttribute(
      'data-kosong',
      this.el.children.length <= 1 && !this.el.textContent && this.el.firstElementChild?.dataset.t === 'p',
    );
  }

  // ---------- kursor ----------
  #baris(n) {
    while (n && n.parentNode !== this.el) n = n.parentNode;
    return n;
  }
  #nomor(b) {
    let i = 0;
    while ((b = b.previousElementSibling)) i++;
    return i;
  }
  #titik(n, o) {
    if (n === this.el) {
      const b = this.el.children[Math.min(o, this.el.children.length - 1)];
      return b && { b: this.#nomor(b), o: o >= this.el.children.length ? b.textContent.length : 0 };
    }
    const b = this.#baris(n);
    if (!b) return null;
    const r = document.createRange();
    r.setStart(b, 0);
    r.setEnd(n, o);
    return { b: this.#nomor(b), o: r.toString().length };
  }
  /** { b, o } awal pilihan dan { b2, o2 } akhirnya, atau null. */
  kursor() {
    const s = getSelection();
    if (!s.rangeCount) return null;
    const r = s.getRangeAt(0);
    if (!this.el.contains(r.startContainer) || !this.el.contains(r.endContainer)) return null;
    const a = this.#titik(r.startContainer, r.startOffset);
    const z = r.collapsed ? a : this.#titik(r.endContainer, r.endOffset);
    return a && z && { b: a.b, o: a.o, b2: z.b, o2: z.o };
  }
  #simpul(b, o) {
    const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    let n;
    let z = null;
    while ((n = w.nextNode())) {
      if (o <= n.length) return [n, o];
      o -= n.length;
      z = n;
    }
    return z ? [z, z.length] : [b, 0];
  }
  rentang(b, o, o2, tampak) {
    if (tampak) this.#pastikan(b);
    const r = document.createRange();
    r.setStart(...this.#simpul(b, o));
    r.setEnd(...this.#simpul(b, o2));
    return r;
  }
  keKursor(p, tampak) {
    const anak = this.el.children;
    const a = anak[Math.min(p.b, anak.length - 1)];
    if (!a) return;
    this.#pastikan(a);
    const z = p.b2 === undefined || (p.b2 === p.b && p.o2 === p.o) ? null : anak[Math.min(p.b2, anak.length - 1)];
    const awal = this.#simpul(a, p.o);
    getSelection().setBaseAndExtent(...awal, ...(z ? this.#simpul(z, p.o2) : awal));
    if (tampak) a.scrollIntoView({ block: 'nearest' });
  }
  fokus(p) {
    this.el.focus({ preventScroll: !p });
    const akhir = this.el.children.length - 1;
    this.keKursor(p || { b: akhir, o: this.el.lastElementChild?.textContent.length || 0 }, true);
  }

  /** Ruang kosong di bawah tulisan diketuk: mulai baris baru, supaya ketikan tidak menempel di kata terakhir. */
  fokusBawah(y) {
    const z = this.el.lastElementChild;
    if (z?.textContent && y > z.getBoundingClientRect().bottom)
      z.after(this.#blok({ t: DAFTAR.has(z.dataset.t) ? z.dataset.t : 'p', lv: +z.dataset.lv || 0, isi: '' }));
    this.fokus();
  }

  // ---------- perubahan ----------
  /** Bungkus perubahan susunan: catat untuk urungkan, lalu kabari. */
  #ubah(f) {
    this.#rekam(true);
    f();
    if (!this.el.children.length) this.el.append(this.#blok({ t: 'p', isi: '' }));
    this.#berubah(true);
  }
  #berubah(batas) {
    this.#kosong();
    const teks = this.teks();
    if (teks === this.catatan) return;
    this.#rekam(batas);
    this.catatan = teks;
    this.posisi = this.kursor();
    this.opsi.saatUbah();
  }
  /** Simpan keadaan sebelumnya. Ketikan beruntun jadi satu langkah urungkan. */
  #rekam(batas) {
    const kini = Date.now();
    if (batas || kini - this.waktu > 900) {
      if (this.lampau.at(-1)?.teks !== this.catatan) this.lampau.push(this.#langkah(this.posisi));
      let huruf = 0;
      let i = this.lampau.length;
      while (i > 0 && this.lampau.length - i < 200 && (huruf += this.lampau[i - 1].teks.length) < 12e6) i--;
      if (i) this.lampau.splice(0, Math.min(i, this.lampau.length - 1));
    }
    this.waktu = batas ? 0 : kini;
    this.depan = [];
  }
  #langkah(p) {
    return { teks: this.catatan, p, ke: this.lewat + this.luarnya.length };
  }
  /** Isi baru dari perangkat atau tab lain. Diingat, supaya mengurungkan ketikan sendiri tidak ikut menghapusnya. */
  luar(teks) {
    const dulu = this.teks();
    if (dulu === teks) return;
    if (this.lampau.length || this.depan.length) this.luarnya.push([dulu, teks]);
    else {
      this.lewat += this.luarnya.length;
      this.luarnya = [];
    }
    let huruf = 0;
    let i = this.luarnya.length;
    while (i > 0 && this.luarnya.length - i < 100 && (huruf += this.luarnya[i - 1][0].length) < 6e6) i--;
    this.lewat += i;
    this.luarnya.splice(0, i);
    this.terap(teks);
  }
  /** Ambil satu langkah, ditambah semua yang datang dari luar sesudahnya. Kalau terlalu lama untuk ditelusuri, berhenti di situ. */
  #ambil(dari) {
    const x = dari.pop();
    if (!x) return;
    if (x.ke < this.lewat) {
      dari.length = 0;
      return;
    }
    return {
      ...x,
      teks: this.luarnya.slice(x.ke - this.lewat).reduce((t, [dulu, baru]) => gabungTeks(dulu, t, baru), x.teks),
    };
  }
  /** Ganti seluruh isi, dan tetap bisa diurungkan. */
  ganti(teks) {
    this.#ubah(() => this.terap(teks, true));
  }
  urung(arah = -1) {
    const [dari, ke] = arah < 0 ? [this.lampau, this.depan] : [this.depan, this.lampau];
    let x;
    do x = this.#ambil(dari);
    while (x && x.teks === this.catatan);
    if (!x) return;
    ke.push(this.#langkah(this.kursor()));
    this.terap(x.teks);
    if (x.p) this.keKursor(x.p, true);
    this.posisi = x.p;
    this.waktu = 0;
    this.opsi.saatUbah();
  }

  #isiKosong(b) {
    if (b.dataset.t !== 'f' && !b.textContent) b.replaceChildren(document.createElement('br'));
  }

  #buangPilihan() {
    const p = this.kursor();
    if (!p || (p.b === p.b2 && p.o === p.o2)) return p;
    const a = this.el.children[p.b];
    const z = this.el.children[p.b2];
    const r = document.createRange();
    if (a === z) {
      if (a.dataset.t === 'f') this.#keParagraf(a);
      else {
        r.setStart(...this.#simpul(a, p.o));
        r.setEnd(...this.#simpul(a, p.o2));
        r.deleteContents();
      }
    } else {
      const ekor = document.createDocumentFragment();
      if (z.dataset.t !== 'f') {
        r.setStart(...this.#simpul(z, p.o2));
        r.setEnd(z, z.childNodes.length);
        ekor.append(r.extractContents());
      }
      while (a.nextSibling !== z) a.nextSibling.remove();
      z.remove();
      if (a.dataset.t === 'f') {
        this.#keParagraf(a);
        a.replaceChildren(ekor);
      } else {
        r.setStart(...this.#simpul(a, p.o));
        r.setEnd(a, a.childNodes.length);
        r.deleteContents();
        a.append(ekor);
      }
      a.querySelectorAll('br').forEach(x => x.remove());
    }
    this.#isiKosong(a);
    const q = { b: p.b, o: a.dataset.t === 'f' ? 0 : p.o };
    this.keKursor(q);
    return q;
  }
  #keParagraf(b) {
    if (b.dataset.t === 'f') {
      b.removeAttribute('contenteditable');
      delete b.dataset.foto;
      b.replaceChildren(document.createElement('br'));
    }
    b.dataset.t = 'p';
    delete b.dataset.on;
    delete b.dataset.lv;
  }

  #enter() {
    this.#ubah(() => {
      const p = this.#buangPilihan();
      if (!p) return;
      const a = this.el.children[p.b];
      const t = a.dataset.t;
      if (t === 'f') {
        const n = this.#blok({ t: 'p', isi: '' });
        a.after(n);
        return this.keKursor({ b: p.b + 1, o: 0 }, true);
      }
      if (DAFTAR.has(t) && !a.textContent) {
        // Enter di butir kosong: keluar dari daftar
        if (+a.dataset.lv) this.#dalam(a, -1);
        else this.#keParagraf(a);
        return this.keKursor(p);
      }
      const n = this.#blok({ t: DAFTAR.has(t) ? t : 'p', lv: +a.dataset.lv || 0, isi: '' });
      const r = document.createRange();
      r.setStart(...this.#simpul(a, p.o));
      r.setEnd(a, a.childNodes.length);
      const ekor = r.extractContents();
      if (ekor.textContent) n.replaceChildren(ekor);
      if (p.o === 0 && 'on' in a.dataset) {
        n.dataset.on = '';
        delete a.dataset.on;
      }
      a.after(n);
      a.normalize();
      n.normalize();
      this.#isiKosong(a);
      this.keKursor({ b: p.b + 1, o: 0 }, true);
    });
  }

  #dalam(b, d) {
    const lv = Math.max(0, Math.min(3, (+b.dataset.lv || 0) + d));
    if (lv) b.dataset.lv = lv;
    else delete b.dataset.lv;
  }

  /** Hapus mundur di awal baris. true kalau sudah ditangani. */
  #mundur(p) {
    const a = this.el.children[p.b];
    const s = a.previousElementSibling;
    if (a.dataset.t === 'f') {
      this.#ubah(() => {
        this.#keParagraf(a);
        this.keKursor({ b: p.b, o: 0 });
      });
      return true;
    }
    if (p.o > 0) return false;
    if (a.dataset.t !== 'p') {
      this.#ubah(() => {
        if (+a.dataset.lv) this.#dalam(a, -1);
        else this.#keParagraf(a);
        this.keKursor(p);
      });
      return true;
    }
    if (!s) return true;
    if (s.dataset.t === 'f') {
      this.#ubah(() => {
        s.remove();
        this.keKursor({ b: p.b - 1, o: 0 });
      });
      return true;
    }
    this.#satukan(s, a, p.b - 1);
    return true;
  }
  #satukan(s, a, b) {
    this.#ubah(() => {
      const o = s.textContent.length;
      if (!o) s.replaceChildren();
      if (a.textContent) s.append(...a.childNodes);
      a.remove();
      s.normalize();
      this.#isiKosong(s);
      this.keKursor({ b, o });
    });
  }

  #sebelum(kejadian) {
    const jenis = kejadian.inputType;
    if (jenis === 'historyUndo' || jenis === 'historyRedo') {
      kejadian.preventDefault();
      this.urung(jenis === 'historyUndo' ? -1 : 1);
      return;
    }
    if (jenis === 'insertParagraph' || jenis === 'insertLineBreak') {
      kejadian.preventDefault();
      this.#enter();
      return;
    }
    if (jenis === 'formatBold' || jenis === 'formatItalic') return;
    if (
      /^format|^insertFromDrop|^deleteByDrag|^insertOrderedList|^insertUnorderedList|^insertHorizontalRule/.test(jenis)
    ) {
      kejadian.preventDefault();
      return;
    }
    const kursor = this.kursor();
    if (!kursor) return;
    const lintas = kursor.b !== kursor.b2;
    const barisAwal = this.el.children[kursor.b];
    if (jenis.startsWith('delete')) {
      if (lintas) {
        kejadian.preventDefault();
        this.#ubah(() => this.#buangPilihan());
        return;
      }
      if (kursor.o !== kursor.o2) return;
      if (/Backward/.test(jenis)) {
        if (this.#mundur(kursor)) kejadian.preventDefault();
        return;
      }
      if (/Forward/.test(jenis) && kursor.o >= barisAwal.textContent.length) {
        kejadian.preventDefault();
        const n = barisAwal.nextElementSibling;
        if (!n) return;
        if (n.dataset.t === 'f') this.#ubah(() => n.remove());
        else if (barisAwal.dataset.t !== 'f') this.#satukan(barisAwal, n, kursor.b);
      }
      return;
    }
    if (jenis === 'insertText' && kejadian.cancelable && kejadian.data && (lintas || barisAwal.dataset.t === 'f')) {
      // Safari membatalkan ketikan kalau susunan baris berubah di tengah jalan, jadi hurufnya ditulis sendiri.
      kejadian.preventDefault();
      this.#ubah(() => {
        let q;
        if (barisAwal.dataset.t === 'f' && !lintas) {
          barisAwal.after(this.#blok({ t: 'p', isi: '' }));
          q = { b: kursor.b + 1, o: 0 };
        } else q = this.#buangPilihan();
        const b = this.el.children[q.b];
        const [n, o] = this.#simpul(b, q.o);
        if (n.nodeType === 3) n.insertData(o, kejadian.data);
        else b.replaceChildren(kejadian.data);
        this.keKursor({ b: q.b, o: q.o + kejadian.data.length }, true);
      });
      return;
    }
    if (jenis.startsWith('insert') && (lintas || barisAwal.dataset.t === 'f')) {
      // Mengetik di atas pilihan beberapa baris: buang dulu pilihannya, lalu biarkan browser menulis.
      if (barisAwal.dataset.t === 'f' && !lintas) {
        const n = this.#blok({ t: 'p', isi: '' });
        barisAwal.after(n);
        this.keKursor({ b: kursor.b + 1, o: 0 });
      } else this.#buangPilihan();
    }
  }

  #sesudah(e) {
    if (this.susun) return;
    this.#rapikan();
    if (e.inputType === 'insertText' || e.inputType === undefined || e.inputType === 'insertCompositionText')
      this.#pintas();
    this.#berubah(false);
  }

  #rapi(n) {
    return n.nodeType === 1 && !!n.dataset.t && (n.dataset.t === 'f' || !n.querySelector('div,p,ul,ol,li,img'));
  }
  /** Beberapa papan ketik HP menyisipkan elemen sendiri; kembalikan ke bentuk satu baris satu div. */
  #rapikan() {
    this.#catat(this.pantau.takeRecords());
    const beda = [...this.berubah].filter(n => n.parentNode === this.el);
    this.berubah.clear();
    if (this.el.firstChild && beda.every(n => this.#rapi(n))) return;
    const anak = [...this.el.childNodes];
    if (anak.length && anak.every(n => this.#rapi(n))) return;
    const p = this.kursor();
    for (const n of anak) {
      if (n.nodeType === 1 && n.dataset.t === 'f') continue;
      if (n.nodeType === 1 && /^(DIV|P)$/.test(n.tagName)) {
        const t = n.dataset.t || 'p';
        let z = n;
        for (const c of [...n.querySelectorAll('div,p,li')]) {
          const d = this.#blok({ t, isi: '' });
          d.replaceChildren(...c.childNodes);
          c.remove();
          this.#isiKosong(d);
          z.after(d);
          z = d;
        }
        if (!n.dataset.t) {
          const d = this.#blok({ t, isi: '' });
          d.replaceChildren(...n.childNodes);
          this.#isiKosong(d);
          n.replaceWith(d);
        } else this.#isiKosong(n);
      } else if (n.textContent || n.nodeName === 'BR') {
        const d = this.#blok({ t: 'p', isi: '' });
        n.replaceWith(d);
        if (n.textContent) d.replaceChildren(n);
      } else n.remove();
    }
    if (!this.el.children.length) this.el.append(this.#blok({ t: 'p', isi: '' }));
    this.keKursor(p || { b: 0, o: 0 });
  }

  /** "- ", "[] ", "1. ", "# " di awal baris langsung jadi daftar atau judul. */
  #pintas() {
    const p = this.kursor();
    if (!p || p.b !== p.b2 || p.o !== p.o2) return;
    const a = this.el.children[p.b];
    if (!a || !['p', 'l'].includes(a.dataset.t)) return;
    const m = /^(?:([-*•])|(\[ ?\])|(1[.)])|(#))[ \u00a0]/.exec(a.textContent);
    if (!m || p.o !== m[0].length || (a.dataset.t === 'l' && !m[2])) return;
    this.#berubah(false);
    this.#rekam(true);
    const r = document.createRange();
    r.setStart(a, 0);
    r.setEnd(...this.#simpul(a, p.o));
    r.deleteContents();
    a.dataset.t = m[1] ? 'l' : m[2] ? 'c' : m[3] ? 'n' : 'j';
    this.#isiKosong(a);
    this.keKursor({ b: p.b, o: 0 });
  }

  #tombol(e) {
    if (e.isComposing) return;
    const m = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (m && k === 'z') {
      e.preventDefault();
      this.urung(e.shiftKey ? 1 : -1);
    } else if (m && k === 'y') {
      e.preventDefault();
      this.urung(1);
    } else if (m && k === 'u') e.preventDefault();
    else if (m && !e.shiftKey && !e.altKey && (k === 'b' || k === 'i')) {
      e.preventDefault();
      document.execCommand(k === 'b' ? 'bold' : 'italic');
    } else if (m && e.key === 'Enter') {
      const p = this.kursor();
      const a = p && this.el.children[p.b];
      if (a?.dataset.t === 'c') {
        e.preventDefault();
        this.#ubah(() => a.toggleAttribute('data-on'));
      }
    } else if (e.key === 'Tab' && !m && !e.altKey) {
      const p = this.kursor();
      if (!p) return;
      const b = [...this.el.children].slice(p.b, p.b2 + 1).filter(x => DAFTAR.has(x.dataset.t));
      if (b.length) {
        e.preventDefault();
        this.#ubah(() => b.forEach(x => this.#dalam(x, e.shiftKey ? -1 : 1)));
      }
    }
  }

  // ---------- perintah tombol ----------
  /** Ubah jenis baris yang dipilih; ditekan lagi, kembali ke teks biasa. */
  jenis(t) {
    if (!this.kursor()) this.fokus();
    const p = this.kursor();
    if (!p) return;
    const b = [...this.el.children].slice(p.b, p.b2 + 1).filter(x => x.dataset.t !== 'f');
    const semua = b.every(x => x.dataset.t === t);
    this.#ubah(() => {
      for (const x of b) {
        delete x.dataset.on;
        if (!DAFTAR.has(t) || semua) delete x.dataset.lv;
        x.dataset.t = semua ? 'p' : t;
      }
      this.keKursor(p);
    });
  }
  tebal() {
    this.el.focus();
    document.execCommand('bold');
  }
  keadaan() {
    const p = this.kursor();
    const b = p && this.el.children[p.b];
    return { t: b?.dataset.t, tebal: !!p && this.#tebalKah(p, b), tautan: b && this.#tautan(b, p.o) };
  }
  /** Baris judul memang tampil tebal; yang dihitung hanya tebal yang dipasang sendiri. */
  #tebalKah(p, b) {
    if (p.b && b.dataset.t !== 'j') return document.queryCommandState('bold');
    const n = getSelection().anchorNode;
    return !!(n.nodeType === 1 ? n : n.parentElement).closest('#editor b, #editor strong');
  }
  #tautan(b, o) {
    for (const m of b.textContent.matchAll(/\bhttps?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/g))
      if (o >= m.index && o <= m.index + m[0].length) return m[0];
    return null;
  }

  sisipFoto(ids) {
    this.sisip(ids.map(id => tulisBaris({ t: 'f', isi: id })).join('\n') + '\n');
  }
  /**
   * Taruh ucapan persis seperti terdengar. Dengan `p` di kursor itu, tanpa `p` di baris baru paling bawah.
   * Yang di bawah tidak menyentuh pilihan, supaya papan ketik HP tidak ikut muncul.
   */
  ucapan(s, p) {
    s = s.replace(/\s+/g, ' ').trim();
    if (!s) return;
    this.#ubah(() => {
      if (p) {
        this.keKursor(p);
        const k = this.#buangPilihan();
        const b = k && this.el.children[k.b];
        if (b && b.dataset.t !== 'f') {
          const isi = b.textContent;
          const depan = /\S$/.test(isi.slice(0, k.o)) ? ' ' : '';
          const belakang = /^[\p{L}\p{N}]/u.test(isi.slice(k.o)) ? ' ' : '';
          const r = document.createRange();
          r.setStart(...this.#simpul(b, k.o));
          r.collapse(true);
          r.insertNode(document.createTextNode(depan + s + belakang));
          b.normalize();
          b.querySelectorAll('br').forEach(x => x.remove());
          return this.keKursor({ b: k.b, o: k.o + depan.length + s.length }, true);
        }
      }
      const z = this.el.lastElementChild;
      const t = DAFTAR.has(z?.dataset.t) ? z.dataset.t : 'p';
      const baru = this.#blok({ t, lv: +z?.dataset.lv || 0, isi: tulisGaya([{ s }]) });
      if (z && z.dataset.t !== 'f' && !z.textContent) z.replaceWith(baru);
      else this.el.append(baru);
      this.tampilkan();
      baru.scrollIntoView({ block: 'nearest' });
    });
  }
  /** Sisipkan teks berformat di kursor. */
  sisip(teks) {
    if (!this.kursor()) this.fokus();
    this.#ubah(() => {
      const p = this.#buangPilihan();
      const baris = teks.split('\n').map(bacaBaris);
      if (!p) return;
      let a = this.el.children[p.b];
      if (baris.length === 1 && baris[0].t === 'p' && a.dataset.t !== 'f') {
        const x = this.#blok(baris[0]);
        const n = x.textContent.length;
        if (!n) return;
        const r = document.createRange();
        r.setStart(...this.#simpul(a, p.o));
        r.collapse(true);
        const f = document.createDocumentFragment();
        f.append(...x.childNodes);
        r.insertNode(f);
        a.querySelectorAll('br').forEach(b => b.remove());
        return this.keKursor({ b: p.b, o: p.o + n }, true);
      }
      const baru = baris.map(b => this.#blok(b));
      if (a.dataset.t === 'f') {
        a.after(...baru);
      } else {
        const r = document.createRange();
        r.setStart(...this.#simpul(a, p.o));
        r.setEnd(a, a.childNodes.length);
        const ekor = r.extractContents();
        const z = baru.at(-1);
        a.after(...baru);
        if (ekor.textContent) {
          if (z.dataset.t === 'f') {
            const t = this.#blok({ t: 'p', isi: '' });
            t.replaceChildren(ekor);
            z.after(t);
          } else {
            z.querySelectorAll('br').forEach(b => b.remove());
            z.dataset.sela = z.textContent.length;
            z.append(ekor);
          }
        }
        // Tempelan di baris kosong menggantikannya; di tengah kalimat, baris pertamanya menyambung.
        if (!a.textContent) a.remove();
        else if (baru[0].dataset.t === 'p' && baru.length > 1) {
          a.append(...baru[0].childNodes);
          a.querySelectorAll('br').forEach(b => b.remove());
          baru.shift().remove();
        }
      }
      const z = baru.at(-1);
      const o = z.dataset.sela ?? z.textContent.length;
      delete z.dataset.sela;
      this.keKursor({ b: [...this.el.children].indexOf(z), o: +o }, true);
    });
  }

  #tempel(e) {
    const d = e.clipboardData;
    e.preventDefault();
    const foto = [...d.files].filter(f => f.type.startsWith('image/'));
    const html = d.getData('text/html');
    const polos = d.getData('text/plain');
    if (foto.length && !polos.trim()) return this.opsi.saatFoto(foto);
    const teks = (html && dariHtml(html)) || dariPolos(polos);
    if (teks) this.sisip(teks);
  }
  #salin(e) {
    const p = this.kursor();
    if (!p || (p.b === p.b2 && p.o === p.o2)) return false;
    e.preventDefault();
    const wadah = document.createElement('div');
    wadah.append(getSelection().getRangeAt(0).cloneContents());
    if (p.b === p.b2) {
      e.clipboardData.setData('text/plain', getSelection().toString());
      e.clipboardData.setData('text/html', wadah.innerHTML);
      return true;
    }
    e.clipboardData.setData('text/plain', keluarkan([...wadah.children].map(b => this.#barisDari(b)).join('\n')));
    wadah.querySelectorAll('img').forEach(i => i.remove());
    e.clipboardData.setData('text/html', wadah.innerHTML);
    return true;
  }

  #kotak(e) {
    const b = e.target.closest?.('[data-t=c]');
    return b &&
      this.el.contains(b) &&
      e.clientX - b.getBoundingClientRect().left < parseFloat(getComputedStyle(b).paddingLeft)
      ? b
      : null;
  }
  #pilihFoto(f) {
    if (!this.aktif) return;
    const r = document.createRange();
    r.selectNode(f);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }
}

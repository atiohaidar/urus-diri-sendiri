// Format catatan: teks biasa per baris, mirip Markdown.
//   "# judul"  "- butir"  "1. nomor"  "- [ ] ceklis"  "- [x] selesai"  "![](foto:id)"  **tebal**  *miring*
// Baris pertama catatan adalah judulnya, tanpa tanda apa pun.

const POLA = /^( *)(?:(- \[([ xX])\] ?)|(- )|(\d+\. ))/;

/** @returns {{t:'p'|'j'|'c'|'l'|'n'|'f', lv:number, on:boolean, isi:string}} */
export function bacaBaris(b) {
  const f = /^!\[\]\(foto:([\w-]+)\)$/.exec(b);
  if (f) return { t: 'f', lv: 0, on: false, isi: f[1] };
  if (b.startsWith('# ')) return { t: 'j', lv: 0, on: false, isi: b.slice(2) };
  const m = POLA.exec(b);
  if (!m) return { t: 'p', lv: 0, on: false, isi: b };
  return {
    t: m[2] ? 'c' : m[4] ? 'l' : 'n',
    lv: Math.min(3, m[1].length >> 1),
    on: !!m[3]?.trim(),
    isi: b.slice(m[0].length),
  };
}

const TANDA = { p: () => '', j: () => '# ', c: b => (b.on ? '- [x] ' : '- [ ] '), l: () => '- ', n: () => '1. ' };
export function tulisBaris(b) {
  if (b.t === 'f') return `![](foto:${b.isi})`;
  let isi = b.isi;
  // Paragraf yang kebetulan diawali tanda di atas diberi garis miring supaya tidak berubah jenis.
  if (b.t === 'p') isi = isi.replace(/^( *)(?=# |- |\d+\. |!\[\]\(foto:)/, '$1\\');
  if (b.t === 'l') isi = isi.replace(/^\[/, '\\[');
  return '  '.repeat(b.lv || 0) + TANDA[b.t](b) + isi;
}

/** Potong teks jadi bagian { s, b, i } (tebal, miring). */
export function bacaGaya(isi) {
  const hasil = [];
  let b = false;
  let i = false;
  let s = '';
  const dorong = () => {
    if (s) hasil.push({ s, b, i });
    s = '';
  };
  for (let k = 0; k < isi.length; k++) {
    const c = isi[k];
    if (c === '\\' && k + 1 < isi.length) s += isi[++k];
    else if (c === '*') {
      let n = 1;
      while (n < 3 && isi[k + 1] === '*') {
        n++;
        k++;
      }
      dorong();
      if (n & 2) b = !b;
      if (n & 1) i = !i;
    } else s += c;
  }
  dorong();
  return hasil;
}
export function tulisGaya(bagian) {
  let r = '';
  let b = false;
  let i = false;
  const pindah = (nb, ni) => {
    r += '*'.repeat((nb !== b ? 2 : 0) + (ni !== i ? 1 : 0));
    b = nb;
    i = ni;
  };
  for (const x of bagian)
    if (x.s) {
      pindah(!!x.b, !!x.i);
      r += x.s.replace(/[\\*]/g, '\\$&');
    }
  pindah(false, false);
  return r;
}

export const polosBaris = b => {
  const x = bacaBaris(b);
  return x.t === 'f'
    ? ''
    : bacaGaya(x.isi)
        .map(g => g.s)
        .join('');
};

/** Teks untuk dibagikan atau disalin ke aplikasi lain. */
export const keluarkan = teks =>
  teks
    .split('\n')
    .map(b => {
      const x = bacaBaris(b);
      const isi = polosBaris(b);
      const dalam = '  '.repeat(x.lv);
      return x.t === 'f' ? '[foto]' : dalam + ({ c: x.on ? '[x] ' : '[ ] ', l: '• ', n: '- ' }[x.t] || '') + isi;
    })
    .join('\n');

/** Teks polos dari luar (tempelan atau file) menjadi format catatan. */
export function dariPolos(teks) {
  return teks
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\t/g, '  ')
    .split('\n')
    .map(b => {
      const m = /^( *)(?:[-*•◦‣]\s+)?(?:\[([ xX]?)\]|([☐☑✓✔]))\s*(.*)$/.exec(b);
      if (m && !/^\(/.test(m[4]))
        return tulisBaris({
          t: 'c',
          lv: Math.min(3, m[1].length >> 1),
          on: /[xX☑✓✔]/.test(m[2] || m[3] || ''),
          isi: gayaLuar(m[4]),
        });
      const l = /^( *)(?:[-*•◦‣]|(\d+)[.)])\s+(.*)$/.exec(b);
      if (l) return tulisBaris({ t: l[2] ? 'n' : 'l', lv: Math.min(3, l[1].length >> 1), isi: gayaLuar(l[3]) });
      const j = /^#{1,6} (.*)$/.exec(b);
      if (j) return tulisBaris({ t: 'j', isi: gayaLuar(j[1]) });
      return tulisBaris({ t: 'p', isi: gayaLuar(b) });
    })
    .join('\n');
}
const luput = s => s.replace(/[\\*]/g, '\\$&');
/** Pertahankan **tebal** dari Markdown; tanda bintang lain dianggap huruf biasa. */
const gayaLuar = s =>
  s
    .split(/(\*\*[^*\s](?:[^*]*[^*\s])?\*\*)/)
    .map((x, i) => (i % 2 ? '**' + luput(x.slice(2, -2)) + '**' : luput(x)))
    .join('');

const BLOK =
  /^(P|DIV|LI|H[1-6]|BLOCKQUOTE|PRE|TR|UL|OL|TABLE|TBODY|SECTION|ARTICLE|HEADER|FOOTER|MAIN|FIGURE|DL|DT|DD|HR)$/;
/** HTML (tempelan dari iCloud, Word, web, atau catatan aplikasi lama) menjadi format catatan. */
export function dariHtml(html) {
  const dok = new DOMParser().parseFromString(html, 'text/html'); // tidak menjalankan skrip
  const baris = [];
  let kini = null;
  const mulai = x => {
    kini = null;
    if (x) baris.push((kini = { lv: 0, on: false, bagian: [], ...x }));
  };
  const jalan = (n, g, daftar) => {
    if (n.nodeType === 3) {
      const s = g.pre ? n.data : n.data.replace(/[\s\u00a0]+/g, ' ');
      if (!kini && !s.trim()) return;
      if (!kini) mulai({ t: 'p' });
      s.split('\n').forEach((x, i) => {
        if (i) mulai({ t: 'p' });
        kini.bagian.push({ s: x, b: g.b, i: g.i });
      });
      return;
    }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|HEAD|TEMPLATE|BUTTON|SVG)$/i.test(n.tagName)) return;
    const T = n.tagName;
    const w = n.style?.fontWeight;
    if (T === 'BR') {
      if (kini && !kini.bagian.length) return;
      mulai({ t: 'p' });
      return;
    }
    if (T === 'INPUT') {
      if (n.type === 'checkbox' && kini) {
        kini.t = 'c';
        kini.on = n.hasAttribute('checked');
      }
      return;
    }
    const g2 = {
      ...g,
      b: w ? w === 'bold' || +w >= 600 : g.b || /^(B|STRONG)$/.test(T),
      i: g.i || /^(I|EM)$/.test(T) || n.style?.fontStyle === 'italic',
      pre: g.pre || T === 'PRE',
    };
    if (/^H[1-6]$/.test(T)) g2.b = false;
    const blok = BLOK.test(T);
    if (n.dataset?.t === 'f') {
      mulai({ t: 'f', isi: n.dataset.foto });
      kini = null;
      return;
    }
    if (n.dataset?.t) mulai({ t: n.dataset.t, lv: +n.dataset.lv || 0, on: 'on' in n.dataset });
    else if (T === 'LI') {
      const cek =
        n.dataset.list === 'checked' || n.dataset.list === 'unchecked' || n.getAttribute('role') === 'checkbox';
      const lv = +(/ql-indent-(\d)/.exec(n.className)?.[1] || Math.max(0, daftar.length - 1));
      mulai({
        t: cek ? 'c' : n.dataset.list === 'bullet' ? 'l' : daftar.at(-1) === 'OL' ? 'n' : 'l',
        lv: Math.min(3, lv),
        on: n.dataset.list === 'checked' || n.getAttribute('aria-checked') === 'true',
      });
    } else if (/^H[1-6]$/.test(T)) mulai({ t: 'j' });
    else if (T === 'P' || T === 'TR' || T === 'DIV') {
      if (!(kini && !kini.bagian.length)) mulai(T === 'P' ? { t: 'p' } : null);
    } else if (T === 'TD' || T === 'TH') {
      if (kini?.bagian.length) kini.bagian.push({ s: ' | ' });
    }
    const d2 = T === 'UL' || T === 'OL' ? [...daftar, T] : daftar;
    for (const c of n.childNodes) jalan(c, g2, d2);
    if (blok) kini = null;
  };
  for (const c of dok.body.childNodes) jalan(c, {}, []);
  return baris
    .map(b => {
      if (b.t === 'f') return b.isi ? tulisBaris(b) : '';
      if (b.bagian.length) {
        b.bagian[0].s = b.bagian[0].s.trimStart();
        b.bagian.at(-1).s = b.bagian.at(-1).s.trimEnd();
      }
      return tulisBaris({ ...b, isi: tulisGaya(b.bagian) });
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Rapikan tulisan dengan AI: hasilnya diperlihatkan dulu, dan baru mengganti isi catatan kalau tombolnya ditekan.
import { rapikan, MAKS_RAPIKAN } from './ai-kerja.js';
import { pakaiAi, olehAi, bukaAturAi } from './ai-atur.js';
import { keluarkan } from './teks.js';
import { el, dialog, kabar } from './ui.js';

/** ambil(): isi catatan saat ini, atau null kalau tidak boleh lagi. ganti(teks, asli): pasang hasilnya, false kalau batal. */
export async function bukaRapikan(ambil, ganti) {
  const asli = ambil();
  if (!asli?.trim()) return kabar('Belum ada tulisan untuk dirapikan.');
  if (asli.length > MAKS_RAPIKAN)
    return kabar('Catatan ini terlalu panjang untuk dirapikan sekaligus. Pecah dulu jadi beberapa catatan.');
  const ai = await pakaiAi();
  if (!ai) return bukaAturAi();
  const henti = new AbortController();
  const wadah = el('div', { class: 'versi' });
  const lembar = dialog(
    'lembaran',
    el(
      'div',
      { class: 'aturan' },
      el(
        'header',
        {},
        el('h1', {}, 'Rapikan tulisan'),
        el('button', { type: 'button', class: 'polos', onclick: () => lembar.close() }, 'Batal'),
      ),
      wadah,
    ),
  );
  lembar.addEventListener('close', () => henti.abort());
  jalan();

  async function jalan() {
    const pre = el('pre', { 'aria-busy': 'true' });
    const ket = el('p', { role: 'status' }, `Dikirim ke ${olehAi(ai.id)}, sedang dirapikan…`);
    let t = '';
    pre.hidden = true;
    wadah.replaceChildren(ket, pre);
    try {
      const h = await rapikan(ai, asli, {
        signal: henti.signal,
        saatTeks: x => {
          t += x;
          pre.hidden = false;
          pre.textContent = t;
          pre.scrollTop = pre.scrollHeight;
        },
      });
      if (h.teks === asli)
        return wadah.replaceChildren(el('p', {}, 'Tulisannya sudah rapi. Tidak ada yang perlu diubah.'));
      hasil(h);
    } catch (e) {
      if (e.jenis === 'batal') return;
      if (!e.jenis) console.error(e);
      wadah.replaceChildren(
        el('p', { class: 'galat', role: 'alert' }, e.jenis ? e.message : 'Ada yang salah di aplikasi ini. Coba lagi.'),
        el('p', {}, 'Catatanmu tidak berubah.'),
        el(
          'div',
          { class: 'tombol kiri' },
          ['kunci', 'model', 'saldo'].includes(e.jenis)
            ? el(
                'button',
                {
                  type: 'button',
                  class: 'garis',
                  onclick: () => {
                    lembar.close();
                    bukaAturAi();
                  },
                },
                'Buka pengaturan AI',
              )
            : el('button', { type: 'button', class: 'garis', onclick: jalan }, 'Coba lagi'),
        ),
      );
    }
  }
  function hasil(h) {
    const pre = el('pre', {}, keluarkan(h.teks));
    const pilih = [
      ['Hasilnya', h.teks],
      ['Yang sekarang', asli],
    ].map(([n, isi], i) =>
      el(
        'button',
        {
          type: 'button',
          'aria-pressed': String(!i),
          onclick: e => {
            pilih.forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
            pre.textContent = keluarkan(isi);
            pre.scrollTop = 0;
          },
        },
        n,
      ),
    );
    wadah.replaceChildren(
      el('p', {}, 'Periksa dulu. Catatanmu belum berubah.'),
      (h.susut &&
        el('p', { class: 'awas' }, 'Hasilnya jauh lebih pendek dari tulisanmu, jadi mungkin ada isi yang hilang.')) ||
        '',
      el('div', { class: 'dua-pilihan', role: 'group', 'aria-label': 'Bandingkan' }, pilih),
      pre,
      el(
        'div',
        { class: 'tombol kiri' },
        el(
          'button',
          {
            type: 'button',
            class: 'utama',
            onclick: async () => {
              const kini = ambil();
              lembar.close();
              if (kini === asli && (await ganti(h.teks, asli)) !== false) return;
              kabar(
                kini === null
                  ? 'Catatan ini tidak boleh dibaca AI lagi, jadi tidak diganti.'
                  : 'Catatannya berubah selagi dirapikan, jadi tidak diganti. Coba rapikan lagi.',
              );
            },
          },
          'Ganti dengan ini',
        ),
        el('button', { type: 'button', class: 'garis', onclick: () => lembar.close() }, 'Jangan'),
      ),
    );
  }
}

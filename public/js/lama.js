// Penambal untuk Safari 14 dan 15 (iPad dan iPhone yang belum diperbarui). Di browser baru tidak melakukan apa-apa.
(() => {
  const tambah = (p, nama, f) => {
    if (!p[nama]) Object.defineProperty(p, nama, { value: f, writable: true, configurable: true });
  };
  const at = function (n) {
    n = Math.trunc(n) || 0;
    return this[n < 0 ? this.length + n : n];
  };
  tambah(Array.prototype, 'at', at);
  tambah(String.prototype, 'at', at);
  tambah(Array.prototype, 'findLastIndex', function (f, ini) {
    for (let i = this.length - 1; i >= 0; i--) if (f.call(ini, this[i], i, this)) return i;
    return -1;
  });
  tambah(Array.prototype, 'findLast', function (f, ini) {
    return this[this.findLastIndex(f, ini)];
  });
  tambah(AbortSignal, 'timeout', ms => {
    const a = new AbortController();
    setTimeout(() => a.abort(), ms);
    return a.signal;
  });
  tambah(HTMLFormElement.prototype, 'requestSubmit', function () {
    const b = document.createElement('button');
    b.hidden = true;
    this.append(b);
    b.click();
    b.remove();
  });
  tambah(window, 'createImageBitmap', async berkas => {
    const alamat = URL.createObjectURL(berkas);
    try {
      const g = new Image();
      g.src = alamat;
      await g.decode();
      g.close = () => {};
      return g;
    } finally {
      URL.revokeObjectURL(alamat);
    }
  });

  if (window.HTMLDialogElement && HTMLDialogElement.prototype.showModal) return;
  const gaya = document.createElement('style');
  gaya.textContent =
    'dialog{display:block;position:fixed;top:0;right:0;bottom:0;left:0;margin:auto;width:fit-content;height:fit-content;' +
    'max-height:calc(100% - 38px);overflow:auto}dialog:not([open]){display:none}' +
    '.tirai-dialog{position:fixed;top:0;right:0;bottom:0;left:0;background:rgba(28,29,27,.32)}';
  document.head.append(gaya); // sebelum gaya.css, jadi gaya.css tetap menang
  const terbuka = [];
  const buat = document.createElement.bind(document);
  document.createElement = (nama, opsi) => {
    const d = buat(nama, opsi);
    if (String(nama).toLowerCase() !== 'dialog') return d;
    const tirai = buat('div');
    tirai.className = 'tirai-dialog';
    tirai.addEventListener('click', () => d.close());
    Object.defineProperty(d, 'open', {
      get: () => d.hasAttribute('open'),
      set: v => d.toggleAttribute('open', !!v),
    });
    let asal;
    d.showModal = () => {
      asal = document.activeElement;
      terbuka.push(d);
      tirai.style.zIndex = 100 + terbuka.length * 2;
      d.style.zIndex = 101 + terbuka.length * 2;
      d.setAttribute('role', 'dialog');
      d.setAttribute('aria-modal', 'true');
      d.before(tirai);
      d.open = true;
      const f = d.querySelector('[autofocus]') || d.querySelector('button, input, textarea, select, a[href]');
      if (f) f.focus();
    };
    d.close = () => {
      if (!d.open) return;
      d.open = false;
      tirai.remove();
      terbuka.splice(terbuka.indexOf(d), 1);
      if (asal && asal.isConnected) asal.focus({ preventScroll: true });
      setTimeout(() => d.dispatchEvent(new Event('close')));
    };
    return d;
  };
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !terbuka.length) return;
    e.preventDefault();
    terbuka[terbuka.length - 1].close();
  });
})();

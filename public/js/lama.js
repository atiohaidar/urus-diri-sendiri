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

  // Kalau aplikasi gagal mulai, tampilkan sebabnya; tanpa ini halamannya cuma terlihat bertombol mati.
  // Dengan alamat /?cek, setiap ketukan dan galat ikut ditampilkan.
  const cek = /[?&]cek\b/.test(location.search);
  const catat = [];
  let papan;
  const tampil = () => {
    if (!document.body) return;
    if (!papan) {
      papan = document.createElement('pre');
      papan.style.cssText =
        'position:fixed;left:8px;right:8px;bottom:80px;z-index:9999;margin:0;padding:10px;border-radius:8px;' +
        'background:#1c1d1b;color:#fff;font:12px/1.5 monospace;white-space:pre-wrap;word-break:break-word;pointer-events:none';
    }
    if (!papan.isConnected) document.body.append(papan);
    papan.textContent = [
      window.sudahJalan ? 'Aplikasi: jalan' : 'Aplikasi belum bisa mulai. Coba muat ulang, atau kirim foto layar ini.',
      navigator.userAgent,
      ...catat.slice(-8),
    ].join('\n');
  };
  const tambahCatat = t => {
    catat.push(t);
    if (cek) tampil();
  };
  addEventListener(
    'error',
    e =>
      tambahCatat(
        'GALAT ' +
          (e.message || 'gagal memuat ' + (e.target.src || e.target.href)) +
          ' ' +
          (e.filename || '') +
          ':' +
          (e.lineno || ''),
      ),
    true,
  );
  addEventListener('unhandledrejection', e =>
    tambahCatat('GALAT ' + ((e.reason && (e.reason.stack || e.reason.message)) || e.reason)),
  );
  if (cek) {
    for (const j of ['touchstart', 'touchend', 'touchcancel', 'click'])
      addEventListener(
        j,
        e => {
          const t = e.target.closest ? e.target.closest('button, a, dialog') || e.target : e.target;
          tambahCatat(j + ' ' + (t.tagName || '') + ' ' + (t.id || t.getAttribute?.('class') || ''));
        },
        { capture: true, passive: true },
      );
    if (window.caches)
      caches
        .keys()
        .then(k => tambahCatat('Simpanan: ' + k.join(', ')))
        .catch(() => {});
    setInterval(tampil, 1000);
  }
  setTimeout(() => {
    if (!window.sudahJalan && !document.querySelector('.macet')) tampil();
    const t = setInterval(() => {
      if (!window.sudahJalan) return;
      clearInterval(t);
      if (!cek && papan) papan.remove();
    }, 500);
  }, 8000);

  // Di sebagian iPad, sentuhan sampai ke tombol tetapi Safari tidak pernah mengirim kliknya. Ketukan singkat yang
  // tidak bergeser langsung dijadikan klik; preventDefault mencegah klik kedua dari Safari.
  if (/iPad|Macintosh/.test(navigator.userAgent) && 'ontouchstart' in window) {
    let awal = null;
    const sasaran = t => {
      if (!t.closest) return null;
      if (t.tagName === 'DIALOG') return t;
      const x = t.closest('button, a[href], summary, label, input, textarea, select, [contenteditable=true]');
      if (!x || x.disabled) return null;
      if (x.matches('button, a[href], summary')) return x;
      const i = x.tagName === 'LABEL' ? x.control : x;
      return i && /^(checkbox|radio)$/.test(i.type) && !i.disabled ? i : null; // kolom tulis tetap diurus Safari
    };
    addEventListener(
      'touchstart',
      e => {
        const t = e.touches[0];
        awal = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, saat: Date.now(), ke: sasaran(e.target) } : null;
      },
      { capture: true, passive: true },
    );
    addEventListener(
      'touchmove',
      e => {
        const t = e.touches[0];
        if (awal && Math.hypot(t.clientX - awal.x, t.clientY - awal.y) > 12) awal = null;
      },
      { capture: true, passive: true },
    );
    addEventListener('touchcancel', () => (awal = null), { capture: true, passive: true });
    addEventListener(
      'touchend',
      e => {
        const a = awal;
        awal = null;
        if (!a || !a.ke || !a.ke.isConnected || !e.cancelable || Date.now() - a.saat > 600) return;
        e.preventDefault();
        const fokus = document.activeElement;
        if (fokus && fokus.matches('input, textarea') && !a.ke.closest('form')) fokus.blur();
        a.ke.click();
      },
      { capture: true, passive: false },
    );
  }

  if (window.HTMLDialogElement && HTMLDialogElement.prototype.showModal) return;

  // iPadOS 14.6: IndexedDB bisa menggantung saat halaman baru dibuka, sampai "dibangunkan" berulang kali.
  window.bangunkanDb = () =>
    new Promise(ok => {
      if (!indexedDB.databases) return ok();
      let n = 0;
      const coba = () => {
        if (++n > 50) selesai();
        else indexedDB.databases().then(selesai, selesai);
      };
      const t = setInterval(coba, 100);
      const selesai = () => {
        clearInterval(t);
        ok();
      };
      coba();
    });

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

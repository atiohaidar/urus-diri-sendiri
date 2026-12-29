// Dipasang sebelum halaman digambar supaya tidak berkedip.
(() => {
  const gelap = matchMedia('(prefers-color-scheme: dark)');
  window.pasangTema = pilihan => {
    try {
      if (pilihan) localStorage.tema = pilihan;
    } catch {
      /* penyimpanan diblokir */
    }
    let t;
    try {
      t = localStorage.tema;
    } catch {
      /* sama */
    }
    const g = t === 'gelap' || (t !== 'terang' && gelap.matches);
    document.documentElement.dataset.theme = g ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]').content = g ? '#222320' : '#FCFCFA';
  };
  window.pasangTema();
  gelap.addEventListener('change', () => window.pasangTema());
})();

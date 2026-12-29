// Halaman izin yang dibuka aplikasi AI di browser. Berdiri sendiri: tidak memakai gaya.css maupun skrip aplikasinya,
// karena service worker bisa memberi versi lama. Hanya tema.js yang dipakai, supaya terang atau gelapnya sama.

import { acak } from './umum.js';

const GANTI = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const amankan = s => String(s ?? '').replace(/[&<>"']/g, c => GANTI[c]);

// Warnanya sama dengan public/gaya.css.
const GAYA = `
:root { --bg: #F4F4F0; --surface: #FCFCFA; --bg-2: #E9E9E4; --border: #DADAD3; --text: #292925; --body: #555650; --muted: #6B6B64; --dark: #1C1D1B; --on-dark: #F4F4F0; --accent: #5E8C7C; --ok-ink: #244A3E; --hedge-bg: #F3E9CF; --hedge-ink: #6B4F17; --danger: #9B2C2C; --display: "Nunito", system-ui, sans-serif; color-scheme: light; }
:root[data-theme="dark"] { --bg: #1A1B19; --surface: #222320; --bg-2: #2B2C29; --border: #3A3B37; --text: #E6E4DC; --body: #C4C2B9; --muted: #9A988F; --dark: #E6E4DC; --on-dark: #1A1B19; --accent: #7FAE9C; --ok-ink: #A9CFC0; --hedge-bg: #3A3220; --hedge-ink: #E2C98F; --danger: #E39A8B; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--body); font: 15px/1.6 "Inter", system-ui, sans-serif; -webkit-text-size-adjust: 100%; overflow-wrap: anywhere; }
main { width: min(100%, 440px); margin: 0 auto; padding: calc(24px + env(safe-area-inset-top, 0px)) 20px calc(28px + env(safe-area-inset-bottom, 0px)); display: grid; gap: 16px; }
h1, h2, p, ul { margin: 0; padding: 0; }
h1 { font: 800 26px/1.3 var(--display); color: var(--text); }
h2 { font: 800 16px/1.4 var(--display); color: var(--text); }
b { color: var(--text); }
a { color: var(--ok-ink); font-weight: 600; }
.merek { font: 800 16px/1.4 var(--display); color: var(--muted); }
section { display: grid; gap: 8px; padding: 14px 16px; border-radius: 10px; background: var(--surface); }
ul { padding-left: 20px; } li + li { margin-top: 4px; }
.awas { padding: 12px 14px; border-radius: 10px; background: var(--hedge-bg); color: var(--hedge-ink); } .awas b { color: inherit; }
.kecil { font-size: 13px; color: var(--muted); }
.galat { color: var(--danger); }
form { display: grid; gap: 14px; }
label { display: grid; gap: 6px; font: 700 14px/1.6 var(--display); color: var(--text); }
input { width: 100%; min-height: 50px; padding: 0 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--text); font: 16px "Inter", system-ui, sans-serif; }
:is(input, button, a):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
button, .utama { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 50px; padding: 0 16px; border: 0; border-radius: 10px; font: 700 16px var(--display); text-decoration: none; cursor: pointer; }
.utama { background: var(--dark); color: var(--on-dark); }
.garis { background: var(--surface); color: var(--text); box-shadow: inset 0 0 0 1px var(--border); }
.tombol { display: grid; gap: 10px; }
`;

function halaman(judul, isi, { status = 200, pindah, kue } = {}) {
  const sekali = acak(16);
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#F4F4F0">
<meta name="robots" content="noindex">
${pindah ? `<meta http-equiv="refresh" content="0;url=${amankan(pindah)}">` : ''}
<title>${amankan(judul)}</title>
<script src="/js/tema.js" nonce="${sekali}"></script>
<style nonce="${sekali}">${GAYA}</style>
</head>
<body>
<main>
<p class="merek">Urus Diri</p>
${isi}
</main>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Nunito:wght@700;800&amp;family=Inter:wght@400;600&amp;display=swap">
</body>
</html>`;
  const kepala = new Headers({
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    // Bukan no-referrer: dengan itu browser mengirim Origin "null" dan formulirnya sendiri ikut tertolak.
    'referrer-policy': 'same-origin',
    // Sengaja tanpa Cross-Origin-Opener-Policy: aplikasi AI yang membukanya sebagai jendela kecil perlu tahu kapan selesai.
    'content-security-policy': `default-src 'none'; script-src 'nonce-${sekali}'; style-src 'nonce-${sekali}' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  });
  if (kue) kepala.append('set-cookie', kue);
  return new Response(html, { status, headers: kepala });
}

const tersembunyi = isian =>
  Object.entries(isian)
    .map(([k, v]) => `<input type="hidden" name="${amankan(k)}" value="${amankan(v)}">`)
    .join('\n');

const iniClaude = isian => /^https:\/\/claude\.(ai|com)\//.test(isian.redirect_uri);
const iniPerangkat = isian => isian.redirect_uri.startsWith('http://');

/** Namanya ditulis aplikasinya sendiri, jadi alamat tujuannya selalu ikut ditampilkan. */
function peminta({ klien, isian, situs }) {
  const dari = `<p>Diminta oleh <b>${amankan(klien.nama)}</b>, alamatnya <b>${amankan(situs)}</b>.</p>`;
  if (iniClaude(isian)) return dari;
  if (iniPerangkat(isian))
    return (
      dari +
      `\n<p class="awas">Permintaan ini datang dari program di perangkat ini. Lanjutkan hanya kalau <b>kamu sendiri yang baru saja memulainya</b>.</p>`
    );
  return (
    dari +
    `\n<p class="awas">Ini <b>bukan alamat resmi Claude</b>. Lanjutkan hanya kalau kamu kenal ${amankan(situs)} dan kamu sendiri yang memulainya.</p>`
  );
}

export function halamanMasuk(minta) {
  const { klien, isian, galat, email, status } = minta;
  return halaman(
    'Masuk ke Urus Diri',
    `<h1>Masuk dulu untuk menyambungkan</h1>
${peminta(minta)}
<p>Pakai akun Urus Diri kamu. Kata sandinya tidak diberikan ke ${amankan(klien.nama)}.</p>
<form method="post" action="/api/oauth/izin">
${tersembunyi(isian)}
${galat ? `<p class="galat" role="alert">${amankan(galat)}</p>` : ''}
<label>Email<input type="email" name="email" value="${amankan(email)}" autocomplete="username" autocapitalize="off" required></label>
<label>Kata sandi<input type="password" name="sandi" autocomplete="current-password" required></label>
<button class="utama" name="aksi" value="masuk">Masuk</button>
<button class="garis" name="aksi" value="tolak" formnovalidate>Batal</button>
</form>
<p class="kecil">Belum punya akun? Buat dulu di aplikasi Urus Diri, lalu ulangi menyambungkan.</p>`,
    { status },
  );
}

export function halamanIzin(minta) {
  const { klien, isian, akun, tanda, ganti } = minta;
  const nama = amankan(klien.nama);
  const perusahaan = iniClaude(isian) ? 'Anthropic, perusahaan pembuat Claude' : `perusahaan AI yang dipakai ${nama}`;
  return halaman(
    `Sambungkan ${klien.nama}?`,
    `<h1>Sambungkan ${nama} ke catatanmu?</h1>
${peminta(minta)}
<p>Akunmu: <b>${amankan(akun.email)}</b>. <a href="${amankan(ganti)}">Ganti akun</a></p>
<section>
<h2>Yang boleh</h2>
<ul>
<li>Mencari dan membaca catatanmu, termasuk Kolam ide</li>
<li>Menambah catatan dan tugas baru</li>
${akun.ubah ? '<li>Mengubah isi catatanmu (kamu nyalakan di Pengaturan)</li>' : ''}
${akun.hari ? '<li>Membaca cerita harian, tugas, dan rutin (kamu nyalakan di Pengaturan)</li>' : ''}
</ul>
</section>
<section>
<h2>Yang tidak bisa</h2>
<ul>
<li>${akun.ubah ? 'Menghapus catatan, dan mengubah atau menghapus tugas' : 'Mengubah atau menghapus catatan dan tugas'}</li>
<li>Melihat catatan terkunci, isi Sampah, foto, dan yang ditandai “Jangan dibaca AI”</li>
${akun.hari ? '' : '<li>Membaca cerita harian, tugas, dan rutin</li>'}
</ul>
</section>
<p class="awas">Catatan yang dibaca <b>terkirim ke ${perusahaan}</b>. Di sana berlaku aturan mereka.</p>
<form method="post" action="/api/oauth/izin">
${tersembunyi(isian)}
<input type="hidden" name="tanda" value="${amankan(tanda)}">
<div class="tombol">
<button class="utama" name="aksi" value="izinkan">Izinkan</button>
<button class="garis" name="aksi" value="tolak">Tolak</button>
</div>
</form>
<p class="kecil">Bisa diputus kapan saja di Urus Diri, Pengaturan, “Sambungkan ke Claude”.</p>`,
  );
}

/** Pindah lewat halaman, bukan jawaban 302, karena form-action 'self' juga memblokir pengalihan ke situs lain. */
export const halamanPindah = (ke, pesan, tombol, kue) =>
  halaman(
    'Urus Diri',
    `<h1>${amankan(pesan)}</h1>
<p>Kalau tidak pindah sendiri, ketuk tombol ini.</p>
<a class="utama" href="${amankan(ke)}">${amankan(tombol)}</a>`,
    { pindah: ke, kue },
  );

export const halamanGalat = (status, pesan) =>
  halaman(
    'Tidak bisa disambungkan',
    `<h1>Tidak bisa disambungkan</h1>
<p role="alert">${amankan(pesan)}</p>
<p class="kecil">Tidak ada izin yang diberikan. Halaman ini boleh ditutup.</p>`,
    { status },
  );

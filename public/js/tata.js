// Menata simpul peta tag: yang terhubung saling menarik, yang lain saling menjauh, dan kotaknya tidak bertumpuk.
// Tanpa DOM dan tanpa angka acak, jadi peta yang sama selalu tampil sama.

const JARAK = 130;
const SELA = 12;

/** Tempat awal melingkar dari tengah. Simpul baru yang sudah terhubung dimulai di dekat pasangannya. */
function mulaiDari(simpul, garis) {
  const ada = new Map(simpul.map(s => [s.id, s]));
  simpul.forEach((s, i) => {
    if (s.x !== undefined) return;
    const g = garis.find(
      ([a, b]) => (a === s.id && ada.get(b)?.x !== undefined) || (b === s.id && ada.get(a)?.x !== undefined),
    );
    const dekat = g && ada.get(g[0] === s.id ? g[1] : g[0]);
    const sudut = i * 2.399963;
    const r = dekat ? 60 : 45 * Math.sqrt(i + 1);
    s.x = (dekat?.x || 0) + r * Math.cos(sudut);
    s.y = (dekat?.y || 0) + r * Math.sin(sudut);
  });
  return ada;
}

/**
 * Ubah x dan y setiap simpul di tempat. `rasio` adalah lebar layar dibagi tingginya.
 * @param {{id:string, w:number, h:number, x?:number, y?:number}[]} simpul
 * @param {[string, string][]} garis
 */
export function tata(simpul, garis, rasio = 1, putaran = 200) {
  const ada = mulaiDari(simpul, garis);
  const n = simpul.length;
  const pasangan = garis.map(([a, b]) => [ada.get(a), ada.get(b)]).filter(([a, b]) => a && b);
  const kali = Math.max(30, Math.min(putaran, Math.round(16e6 / (n * n + 1)))); // peta besar ditata lebih singkat
  for (let k = 0; k < kali; k++) {
    const panas = 24 * (1 - k / kali) + 1;
    for (const s of simpul) {
      s.gx = (-s.x * 0.035) / Math.max(0.5, rasio);
      s.gy = -s.y * 0.035 * Math.min(2, rasio);
    }
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const a = simpul[i];
        const b = simpul[j];
        const dx = a.x - b.x || 0.1;
        const dy = a.y - b.y || 0.1;
        const d2 = Math.max(100, dx * dx + dy * dy);
        if (d2 > 360_000) continue;
        const f = 7000 / d2 / Math.sqrt(d2);
        a.gx += dx * f;
        a.gy += dy * f;
        b.gx -= dx * f;
        b.gy -= dy * f;
      }
    for (const [a, b] of pasangan) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const f = ((d - JARAK) / d) * 0.08;
      a.gx += dx * f;
      a.gy += dy * f;
      b.gx -= dx * f;
      b.gy -= dy * f;
    }
    for (const s of simpul) {
      const g = Math.hypot(s.gx, s.gy) || 1;
      const langkah = Math.min(g, panas) / g;
      s.x += s.gx * langkah;
      s.y += s.gy * langkah;
    }
    pisahkan(simpul);
  }
  // Kalau terlalu padat untuk dipisahkan di tempat, petanya dilonggarkan sedikit demi sedikit.
  for (let k = 1; k < 600 && pisahkan(simpul); k++) {
    if (k % 15) continue;
    for (const s of simpul) {
      s.x *= 1.05;
      s.y *= 1.05;
    }
  }
  for (const s of simpul) {
    delete s.gx;
    delete s.gy;
  }
}

/** Geser kotak yang bertumpuk lewat sisi terpendek. Mengembalikan true kalau masih ada yang digeser. */
function pisahkan(simpul) {
  let ada = false;
  for (let i = 0; i < simpul.length; i++)
    for (let j = i + 1; j < simpul.length; j++) {
      const a = simpul[i];
      const b = simpul[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lx = (a.w + b.w) / 2 + SELA - Math.abs(dx);
      const ly = (a.h + b.h) / 2 + SELA - Math.abs(dy);
      if (lx <= 0.01 || ly <= 0.01) continue;
      ada = true;
      if (lx < ly) {
        const g = (lx / 2) * (dx < 0 ? -1 : 1);
        a.x -= g;
        b.x += g;
      } else {
        const g = (ly / 2) * (dy < 0 ? -1 : 1);
        a.y -= g;
        b.y += g;
      }
    }
  return ada;
}

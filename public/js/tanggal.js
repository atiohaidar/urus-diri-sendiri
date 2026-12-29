// Tanggal selalu waktu setempat, bukan UTC. Tanpa DOM, supaya bisa dipakai di tes.
export const tgl = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dariTgl = s => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const geser = (s, n) => {
  const d = dariTgl(s);
  d.setDate(d.getDate() + n);
  return tgl(d);
};
export const fmt = opsi => {
  const f = new Intl.DateTimeFormat('id-ID', opsi);
  return d => f.format(d);
};
/** Apakah rutin ini dijadwalkan pada tanggal itu? */
export const terjadwal = (isi, h) =>
  h >= isi.mulai && !(isi.arsip && h >= isi.arsip) && (!isi.hari?.length || isi.hari.includes(dariTgl(h).getDay()));

// Bicara jadi tulisan, lewat pengenal suara HP di aplikasi Android. Di browser tidak ada, jadi tombolnya tidak ditampilkan:
// pengenal suara browser mengirim rekaman ke pihak lain.
export const bisaSuara = () => typeof window.urusDiriSuara === 'function';
/** Mengembalikan ucapannya sebagai tulisan; kosong kalau dibatalkan. */
export const dengarkan = async () => String((await window.urusDiriSuara()) || '').trim();

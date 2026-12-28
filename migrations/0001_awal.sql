CREATE TABLE akun (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  sandi TEXT NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0,      -- nomor urut perubahan, naik terus, hanya diubah server
  dibuat INTEGER NOT NULL
);

CREATE TABLE sesi (
  token TEXT PRIMARY KEY,              -- hash token; token aslinya hanya ada di cookie
  akun TEXT NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  sampai INTEGER NOT NULL
);
CREATE INDEX sesi_akun ON sesi(akun);

-- Kuncinya (akun, id), jadi satu akun tidak mungkin menyentuh data akun lain.
CREATE TABLE rekaman (
  akun TEXT NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  jenis TEXT NOT NULL,
  isi TEXT,
  hapus INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  PRIMARY KEY (akun, id)
) WITHOUT ROWID;
CREATE INDEX rekaman_seq ON rekaman(akun, seq);

CREATE TABLE foto (
  akun TEXT NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  tipe TEXT NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (akun, id)
);

CREATE TABLE percobaan (
  kunci TEXT PRIMARY KEY,
  jumlah INTEGER NOT NULL,
  sampai INTEGER NOT NULL
);

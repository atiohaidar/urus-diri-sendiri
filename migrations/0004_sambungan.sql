-- Sambungan ke aplikasi AI (MCP). Hanya menambah, jadi versi yang sedang tayang tetap jalan sesudah ini dijalankan.

-- Cerita harian, tugas, dan rutin hanya boleh dibaca lewat sambungan kalau pemiliknya menyalakannya.
ALTER TABLE akun ADD COLUMN ai_hari INTEGER NOT NULL DEFAULT 0;

-- Aplikasi yang boleh meminta izin: yang mendaftar sendiri, atau salinan sementara dokumen klien di alamat https.
CREATE TABLE klien (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  alamat TEXT NOT NULL,                -- JSON: daftar redirect_uri yang sah
  sampai INTEGER NOT NULL
);

-- Satu baris per izin yang diberikan pengguna. Menghapusnya langsung mematikan semua tokennya.
CREATE TABLE sambungan (
  id TEXT PRIMARY KEY,
  akun TEXT NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  klien TEXT NOT NULL,
  nama TEXT NOT NULL,
  situs TEXT NOT NULL,                 -- nama host tujuan, untuk ditampilkan ke pengguna
  dibuat INTEGER NOT NULL,
  dipakai INTEGER NOT NULL
);
CREATE INDEX sambungan_akun ON sambungan(akun);

CREATE TABLE sambungan_token (
  token TEXT PRIMARY KEY,              -- hash token; token aslinya hanya ada di aplikasi AI
  sambungan TEXT NOT NULL REFERENCES sambungan(id) ON DELETE CASCADE,
  jenis TEXT NOT NULL,                 -- kode | akses | segar
  sampai INTEGER NOT NULL,
  terpakai INTEGER NOT NULL DEFAULT 0, -- kapan kode atau token segar ini ditukar
  alamat TEXT,                         -- hanya untuk kode: redirect_uri
  tantangan TEXT                       -- hanya untuk kode: PKCE code_challenge
);
CREATE INDEX sambungan_token_sambungan ON sambungan_token(sambungan);

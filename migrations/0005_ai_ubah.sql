-- Mengubah catatan lewat sambungan AI hanya boleh kalau pemiliknya menyalakannya. Sambungan yang sudah ada disetujui
-- dengan janji "tidak bisa mengubah", jadi bawaannya mati. Hanya menambah kolom, versi yang sedang tayang tetap jalan.
ALTER TABLE akun ADD COLUMN ai_ubah INTEGER NOT NULL DEFAULT 0;

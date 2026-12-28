-- Kode kiriman terakhir yang sudah masuk ke isi rekaman ini. Perangkat yang tidak sempat menerima jawaban
-- bisa tahu kirimannya sudah sampai, walau sesudahnya perangkat lain ikut menulis.
ALTER TABLE rekaman ADD COLUMN jejak TEXT NOT NULL DEFAULT '';

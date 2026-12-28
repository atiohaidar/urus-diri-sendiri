-- Hash kode pemulihan: jalan masuk satu-satunya kalau kata sandi lupa, karena aplikasi ini tidak mengirim email.
ALTER TABLE akun ADD COLUMN pulih TEXT;

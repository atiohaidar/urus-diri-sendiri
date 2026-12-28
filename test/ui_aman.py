"""Kode pemulihan, ganti sandi, versi sebelumnya, dan halaman Besok."""
from alat import *
import re
with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    g = perangkat(b, hp=True); k = g.keyboard; email = f'uji-{uuid.uuid4().hex[:8]}@uji.test'
    T = lambda nama: g.get_by_role('button', name=nama, exact=True)
    tulis(g, 'c1', 'catatan', {'teks': 'Rapat\nCuti bersama diumumkan Jumat\nBawa laptop', 'dibuat': 1, 'diubah': 1})
    g.locator('#h-aman a', has_text='Buat akun').click(); g.fill('#m-email', email); g.fill('#m-sandi', SANDI)
    T('Lihat').click(); cek('sandi bisa dilihat', g.get_attribute('#m-sandi', 'type') == 'text')
    g.locator('form.akun .utama').click(); g.wait_for_selector('.kode'); kode = g.inner_text('.kode')
    cek('kode pemulihan muncul', re.fullmatch(r'(\w{5}-){3}\w{5}', kode), kode)
    tunggu(g, "document.querySelector('dialog [role=status]').textContent.includes('sudah ada di server')"); cek('bukti sampai di server', True); T('Sudah saya simpan').click()
    # versi sebelumnya
    buka(g, 'c1'); g.click('#editor > div:nth-child(2)'); k.press('Control+a'); k.type('Rapat batal'); g.wait_for_timeout(500); g.reload(); g.wait_for_selector('#editor > div')
    cek('isi memang sudah terganti', layar(g) == ['p:Rapat batal'], layar(g))
    g.click('#lain'); T('Versi sebelumnya').click(); cek('daftar menunjukkan yang hilang', 'Cuti bersama' in g.inner_text('.versi'), g.inner_text('.versi'))
    g.locator('.versi-butir').first.click(); T('Kembalikan yang ini').click(); g.wait_for_timeout(500); cek('isi lama kembali', 'p:Cuti bersama diumumkan Jumat' in layar(g), layar(g))
    g.get_by_role('button', name='Urungkan').click(); g.wait_for_timeout(100); cek('dan bisa diurungkan', layar(g) == ['p:Rapat batal'], layar(g)); akhir(g); k.press('Control+Shift+z'); g.wait_for_timeout(500)
    beres(g)
    # ganti sandi: perangkat lain keluar
    h = perangkat(b); masuk(h, email); sinkron(h)
    g.goto(URL + '/#/hari'); g.locator('#hari .buka-atur').click(); T('Ganti kata sandi').click(); f = g.locator('dialog .sandi input')
    f.nth(0).fill('salah'); f.nth(1).fill('sandi-baru-1'); T('Ganti').click(); g.wait_for_selector('.galat:visible'); cek('sandi lama salah ditolak', 'salah' in g.inner_text('.galat:visible'))
    f.nth(0).fill(SANDI); T('Ganti').click(); g.wait_for_selector('#kabar:visible'); g.wait_for_timeout(300)
    h.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())"); tunggu(h, "document.body.dataset.sinkron==='masuk'"); cek('perangkat lain diminta masuk lagi, catatannya tetap ada', 'c1' in isi(h))
    beres(g); cek('perangkat ini tetap masuk', g.evaluate("document.body.dataset.sinkron") == 'beres')
    # lupa sandi
    p = perangkat(b, hp=True); p.locator('#hari .buka-atur').click(); p.locator('dialog a', has_text='Masuk').click(); TP = lambda n: p.get_by_role('button', name=n, exact=True)
    TP('Lupa kata sandi').click(); p.fill('#m-email', email); p.get_by_label('Kode pemulihan').fill('AAAAA-AAAAA-AAAAA-AAAAA'); p.fill('#m-sandi', 'sandi-baru-2'); TP('Pasang kata sandi baru').click()
    p.wait_for_selector('.galat:visible'); cek('kode salah ditolak', 'salah' in p.inner_text('.galat:visible'))
    p.get_by_label('Kode pemulihan').fill(kode.lower().replace('-', ' ')); TP('Pasang kata sandi baru').click(); p.wait_for_selector('.kode'); cek('kode baru diberikan', p.inner_text('.kode') != kode); TP('Sudah saya simpan').click(); beres(p)
    cek('catatan kembali semua', 'Cuti bersama' in isi(p)['c1']['teks'], isi(p))
    r = p.evaluate("async([e,k])=>[(await fetch('/api/pulih',{method:'POST',body:JSON.stringify({email:e,kode:k,sandi:'sandi-baru-3'})})).status,(await fetch('/api/masuk',{method:'POST',body:JSON.stringify({email:e,sandi:'sandi-baru-1'})})).status]", [email, kode])
    cek('kode lama dan sandi lama mati', r == [400, 401], r)
    # besok
    p.click('#h-nanti'); tunggu(p, "document.querySelector('#h-nama').textContent==='Besok'"); cek('besok tanpa check-in', p.locator('#h-cekin').is_hidden() and p.inner_text('#h-lalu').strip() == 'Hari ini')
    cek('kepala tidak melebar', p.evaluate("document.querySelector('.hari').scrollWidth<=innerWidth")); p.click('#h-lalu')
    p.locator('.alasan button', has_text='Lelah').click(); cek('alasan tampak terpilih', p.locator('.alasan [aria-pressed=true]').count() == 1); p.locator('.alasan button', has_text='Lelah').click(); cek('dan bisa dilepas', p.input_value('#h-hambatan') == '', p.input_value('#h-hambatan'))
    p.context.set_offline(True); tunggu(p, "document.body.dataset.sinkron==='offline'"); cek('offline tertulis di HP', p.locator('#hari .ket').inner_text() == 'Offline')
    cek('tanpa galat', not (g.galat + h.galat + p.galat), g.galat + h.galat + p.galat)

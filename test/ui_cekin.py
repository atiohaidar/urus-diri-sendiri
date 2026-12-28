"""Check-in Maghrib: ajakan sore, isi, prioritas besok, foto, riwayat, sinkron, impor."""
from alat import *
FOTO = os.environ.get('SIMPAN_LAYAR')
with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    c = b.new_context(viewport={'width': 390, 'height': 800}, timezone_id='Asia/Jakarta', locale='id-ID'); h = c.new_page(); h.set_default_timeout(8000)
    galat = []; h.on('pageerror', lambda e: galat.append(str(e)))
    h.clock.install(time='2026-12-28T09:58:00Z')   # 16.58 WIB
    h.goto(URL + '/#/hari'); h.wait_for_selector('#h-tugas-baru')
    cek('sebelum jam 17 belum mengajak', h.locator('#h-ajak').is_hidden())
    h.fill('#h-tugas-baru', 'kirim bab 3'); h.press('#h-tugas-baru', 'Enter'); h.get_by_label('kirim bab 3', exact=True).click()
    h.clock.run_for(180_000); h.wait_for_selector('#h-ajak:visible'); cek('sesudah jam 17 mengajak sendiri', True)
    cek('capaian', h.inner_text('#h-capaian') == '1 dari 1 tugas selesai.', h.inner_text('#h-capaian'))
    if FOTO: h.screenshot(path=FOTO + '/c1.png')
    h.click('#h-ajak'); cek('ajakan langsung ke kolom pertama', h.evaluate('document.activeElement.id') == 'h-berhasil'); h.keyboard.type('Bab 3 beres')
    h.get_by_role('button', name='Lelah', exact=True).click(); h.get_by_role('button', name='Sibuk', exact=True).click()
    for t in ('Kirim ke pembimbing', 'Bayar listrik'): h.fill('#h-rencana-baru', t); h.press('#h-rencana-baru', 'Enter')
    h.fill('#h-besok', 'Tidur jam 23'); h.set_input_files('#h-foto-pilih', ['public/ikon-512.png', 'public/ikon-192.png']); h.wait_for_selector('#h-foto img[src^=blob] >> nth=1')
    h.clock.run_for(1000); h.wait_for_timeout(300); d = isi(h)['hari-2026-12-28']
    cek('isi tersimpan', (d['berhasil'], d['hambatan'], d['besok'], len(d['foto'])) == ('Bab 3 beres', 'Lelah, sibuk', 'Tidur jam 23', 2), d)
    cek('ajakan berubah jadi tanda tersimpan', 'sudah tersimpan' in h.inner_text('#h-ajak') and 'Tersimpan otomatis' in h.inner_text('#h-simpan'))
    if FOTO: h.locator('#h-cekin').screenshot(path=FOTO + '/c2.png')
    h.locator('#h-foto button').first.click(); h.get_by_role('button', name='Buang').click(); h.wait_for_timeout(200); cek('foto bisa dibuang', h.locator('#h-foto img').count() == 1)
    h.get_by_role('button', name='Urungkan').click(); h.wait_for_timeout(200); cek('buang foto bisa diurungkan', h.locator('#h-foto img').count() == 2)
    h.get_by_role('button', name='Riwayat').click(); r = h.inner_text('.riwayat'); cek('riwayat lengkap', all(x in r for x in ('28 Desember 2026', 'Bab 3 beres', 'Lelah, sibuk', 'Kirim ke pembimbing', 'Tidur jam 23')), r)
    if FOTO: h.wait_for_timeout(200); h.screenshot(path=FOTO + '/c3.png')
    h.get_by_role('button', name='Selesai', exact=True).click()
    h.clock.fast_forward(10 * 3600_000); h.wait_for_timeout(300)
    cek('besoknya prioritas jadi tugas', h.locator('#h-tugas li span').all_inner_texts() == ['Kirim ke pembimbing', 'Bayar listrik'], h.locator('#h-tugas li span').all_inner_texts())
    cek('lembar besok masih kosong', h.input_value('#h-berhasil') == '' and h.locator('#h-foto img').count() == 0)
    h.fill('#h-berhasil', 'kata panjang ' * 12); h.set_viewport_size({'width': 320, 'height': 800}); h.wait_for_timeout(200)
    cek('tulisan tidak terpotong saat lebar berubah', h.evaluate("[...document.querySelectorAll('.cekin textarea')].every(t=>t.scrollHeight<=t.clientHeight+1)")); h.set_viewport_size({'width': 390, 'height': 800})
    cek('tidak melebar di HP', h.evaluate('document.documentElement.scrollWidth') == 390)

    # sinkron: dua perangkat mengisi bagian berbeda pada hari yang sama
    email = f'cekin{uuid.uuid4().hex[:8]}@uji.test'; x = perangkat(b); masuk(x, email, 'daftar'); y = perangkat(b, hp=True); masuk(y, email)
    H = 'hari-2026-11-10'
    x.evaluate("location.hash='#/hari/2026-11-10'"); y.evaluate("location.hash='#/hari/2026-11-10'"); x.wait_for_timeout(200)
    x.set_input_files('#h-foto-pilih', 'public/ikon-512.png'); x.wait_for_selector('#h-foto img[src^=blob]'); x.fill('#h-berhasil', 'dari laptop')
    y.set_input_files('#h-foto-pilih', 'public/ikon-192.png'); y.wait_for_selector('#h-foto img[src^=blob]'); y.fill('#h-hambatan', 'dari hp'); y.wait_for_timeout(500)
    sinkron(x, y, x); a, z = isi(x)[H], isi(y)[H]
    cek('dua perangkat digabung', a == z and a['berhasil'] == 'dari laptop' and a['hambatan'] == 'dari hp' and len(a['foto']) == 2, [a, z])
    y.wait_for_selector('#h-foto img[src^=blob] >> nth=1'); cek('foto check-in sampai ke perangkat lain', True)

    # cadangan lama
    lama = {'notes': [], 'priorities': [], 'reflections': [{'id': 'f', 'date': '2026-01-03T11:00:00Z', 'winOfDay': 'menang', 'hurdle': 'hujan', 'smallChange': 'x', 'priorities': ['satu', '', 'dua'], 'images': ['https://contoh.test/a', 'javascript:alert(1)']}]}
    x.evaluate("j=>import('/js/impor.js').then(m=>m.imporLama(j))", lama); d = isi(x)['hari-2026-01-03']
    cek('impor check-in lama', d['rencana'] == 'satu\ndua' and d['tautan'] == 'https://contoh.test/a' and d['hambatan'] == 'hujan', d)
    cek('tanpa galat', not (galat + x.galat + y.galat), galat + x.galat + y.galat)

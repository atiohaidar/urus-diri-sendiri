"""Pindah-pindah akun di satu perangkat: tulisan tanpa akun, akun sama, akun beda, dan keluar saat offline."""

from alat import *


def lewatLayar(g, email, pilih=None, pindah=True):
    g.evaluate("location.hash = '#/masuk'")
    g.fill('form.akun input[type=email]', email)
    g.fill('form.akun .sandi input', SANDI)
    g.locator('form.akun .utama').click()
    if pilih:
        g.get_by_role('button', name=pilih).click()
    if pindah:
        g.wait_for_selector('#hari:visible')
        sinkron(g)


def keluar(g):
    g.evaluate("import('/js/atur.js').then(m => m.bukaAturan())")
    g.locator('dialog section').first.get_by_role('button', name='Keluar').click()
    g.locator('dialog.tanya .bahaya, dialog.tanya .utama').click()
    g.wait_for_timeout(700)
    g.wait_for_selector('.butir, .hampa-teks', state='attached')
    g.wait_for_timeout(300)


teks = lambda g: sorted(v['teks'].split('\n')[0] for v in isi(g).values() if 'teks' in v and v['teks'][:6] != 'Contoh')
C = lambda t, **k: {'teks': t, 'dibuat': 1, 'diubah': 1, **k}
with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    A, B = [f'uji-{x}{uuid.uuid4().hex[:8]}@uji.test' for x in 'ab']
    H = 'hari-2026-12-28'
    hp = perangkat(b, hp=True)
    masuk(hp, A, 'daftar')
    lain = perangkat(b)
    masuk(lain, B, 'daftar')
    tulis(lain, 'b1', 'catatan', C('Punya B'))
    sinkron(lain)
    tulis(hp, 'fK', 'folder', {'nama': 'Kuliah'})
    tulis(hp, 'n1', 'catatan', C('Dari HP', folder='fK'))
    tulis(hp, H, 'hari', {'berhasil': 'dari akun', 'cek': {}})
    sinkron(hp)
    # menulis dulu tanpa akun di laptop, lalu masuk
    l = perangkat(b)
    tulis(l, 'fL', 'folder', {'nama': 'kuliah '})
    tulis(l, 'n2', 'catatan', C('Tanpa akun', folder='fL'))
    tulis(l, H, 'hari', {'berhasil': 'dari laptop', 'cek': {}})
    lewatLayar(l, A, pindah=False)
    l.wait_for_selector('dialog.tanya')
    cek('ditanya dulu, dengan jumlahnya', 'Ada 2 tulisan' in l.inner_text('dialog.tanya'), l.inner_text('dialog.tanya'))
    l.get_by_role('button', name='Batal masuk').click()
    l.wait_for_selector('form.akun .galat:visible')
    cek(
        'batal: tidak masuk, tulisan utuh',
        teks(l) == ['Tanpa akun'] and l.evaluate("import('/js/simpan.js').then(m => m.meta.akun)") is None,
        teks(l),
    )
    l.locator('.masuk .kembali').click()
    l.wait_for_selector('#hari:visible')
    lewatLayar(l, A, 'Punyaku')
    sinkron(hp)
    x = isi(hp)
    cek('dibawa: semua ada di kedua perangkat', teks(hp) == teks(l) == ['Dari HP', 'Tanpa akun'], [teks(hp), teks(l)])
    cek('hari yang sama digabung', set(x[H]['berhasil'].split('\n')) == {'dari akun', 'dari laptop'}, x[H])
    cek(
        'folder bernama sama jadi satu',
        [k for k in x if k[0] == 'f'] == ['fK'] and x['n2']['folder'] == 'fK',
        [k for k in x if k[0] == 'f'],
    )
    # keluar: bersih. Orang lain menulis tanpa akun, lalu A masuk lagi dan memilih terpisah.
    tulis(l, 'n4', 'catatan', C('Baru saja'))
    keluar(l)
    cek('keluar: perangkat bersih', teks(l) == [], teks(l))
    sinkron(hp)
    cek('yang baru ditulis sempat terkirim', 'Baru saja' in teks(hp))
    tulis(l, 'n3', 'catatan', C('Punya adik'))
    tulis(l, H, 'hari', {'berhasil': 'hari adik', 'cek': {}})
    l.reload()
    l.wait_for_selector('.butir', state='attached')
    lewatLayar(l, A, 'Simpan terpisah')
    sinkron(hp)
    cek(
        'terpisah: tidak masuk ke akun A',
        'Punya adik' not in teks(l) + teks(hp) and 'adik' not in str(isi(hp)[H]),
        [teks(l), isi(hp)[H]],
    )
    cek('isi akun A lengkap lagi', teks(l) == teks(hp), [teks(l), teks(hp)])
    keluar(l)
    cek(
        'sesudah keluar tulisan adik kembali',
        teks(l) == ['Punya adik'] and isi(l)[H]['berhasil'] == 'hari adik',
        [teks(l), isi(l).get(H)],
    )
    # akun beda
    lewatLayar(l, B, 'Simpan terpisah')
    cek('akun B hanya melihat miliknya', teks(l) == ['Punya B'], teks(l))
    g = l.evaluate(
        "([e,s]) => import('/js/sinkron.js').then(m => m.masuk('masuk', e, s)).then(() => 'lolos', e => e.message)",
        [A, SANDI],
    )
    cek('akun lain ditolak sebelum keluar', 'Keluar dulu' in g and teks(l) == ['Punya B'], g)
    masuk(l, B)
    l.evaluate("import('/js/atur.js').then(m => m.bukaAturan())")
    l.get_by_role('button', name='Bawa ke akun ini').click()
    l.wait_for_selector('#kabar:visible')
    l.keyboard.press('Escape')
    sinkron(l, lain)
    cek('berubah pikiran: titipan dibawa', teks(lain) == ['Punya B', 'Punya adik'], teks(lain))
    # keluar saat offline: sesinya tetap harus mati setelah ada internet
    i = l.evaluate("import('/js/simpan.js').then(m => m.meta.akun.id)")
    st = lambda: l.evaluate("i => fetch('/api/sinkron?sejak=0', { headers: { 'x-akun': i } }).then(r => r.status)", i)
    cek('sesi hidup sebelum keluar', st() == 200)
    l.context.set_offline(True)
    l.evaluate("import('/js/sinkron.js').then(m => m.keluar())")
    l.wait_for_timeout(400)
    cek('keluar offline: bersih', teks(l) == [], teks(l))
    l.context.set_offline(False)
    l.wait_for_timeout(1500)
    cek('sesinya mati begitu online', st() == 401, st())
    cek('tanpa galat', not l.galat + hp.galat + lain.galat, l.galat + hp.galat + lain.galat)

"""Kunci catatan: isi benar-benar teracak, bisa dibuka di perangkat lain, dan suntingan bersamaan tidak hilang."""

from alat import *
import json

SK = 'sandi kunci 9'
# Semua yang tersimpan di perangkat, sebagai satu teks.
DISK = """async()=>{const d=await new Promise(o=>{const r=indexedDB.open('urus-diri-2');r.onsuccess=()=>o(r.result)});let s='';for(const t of ['rekaman','versi','meta'])s+=JSON.stringify(await new Promise(o=>{const r=d.transaction(t).objectStore(t).getAll();r.onsuccess=()=>o(r.result)}));d.close();return s+JSON.stringify(localStorage)}"""


def kunci(g, sandi=None, ulang=True):
    g.click('#lain')
    g.get_by_role('button', name='Kunci catatan').click()
    f = g.locator('dialog .sandi input')
    if sandi:
        f.nth(0).fill(sandi)
        if ulang:
            f.nth(1).fill(sandi)
    g.locator('dialog form .utama').click()


def akhir(g):
    g.locator('#editor > div').last.click()
    g.keyboard.press('End')


def bukaKunci(g, sandi=SK):
    g.fill('#gembok-sandi', sandi)
    g.click('#gembok-buka')


with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    email = f'uji-{uuid.uuid4().hex[:8]}@uji.test'
    a = perangkat(b, hp=True)
    k = a.keyboard
    masuk(a, email, 'daftar')
    c = perangkat(b)
    masuk(c, email)
    server = lambda g: json.dumps(
        g.evaluate(
            "async()=>{const s=await import('/js/simpan.js');return (await (await fetch('/api/sinkron?sejak=0',{headers:{'x-akun':s.meta.akun.id}})).json()).data}"
        ),
        ensure_ascii=False,
    )
    a.click('#baru-hp')
    k.type('PIN bank\n')
    k.type('angkanya mawar-4471 jangan lupa sama sekali ya')
    a.wait_for_timeout(500)
    [k.press('Backspace') for _ in range(27)]
    a.wait_for_timeout(400)
    sinkron(a, c)
    id = a.evaluate("location.hash.split('/')[2]")
    cek('sebelum dikunci memang terbaca', 'mawar-4471' in server(a) and 'mawar-4471' in a.evaluate(DISK))
    kunci(a, SK)
    a.wait_for_selector('#gembok:visible')
    a.wait_for_timeout(300)
    cek('begitu dikunci langsung tertutup', layar(a) == ['p:'] and a.locator('#editor').is_hidden(), layar(a))
    bukaKunci(a)
    a.wait_for_selector('#editor:visible')
    cek('terbuka dengan sandi', layar(a) == ['p:PIN bank', 'p:angkanya mawar-4471'], layar(a))
    a.click('#kembali')
    a.wait_for_timeout(200)
    a.go_back()
    a.wait_for_selector('#gembok:visible')
    a.wait_for_timeout(300)
    cek('keluar lalu masuk lagi: minta sandi lagi', layar(a) == ['p:'] and a.locator('#editor').is_hidden(), layar(a))
    bukaKunci(a)
    a.wait_for_selector('#editor:visible')
    akhir(a)
    k.type(' ok')
    a.wait_for_timeout(600)
    sinkron(a, c)
    cek('server tidak menyimpan isinya', 'mawar' not in server(a))
    cek('disk HP ini juga tidak', 'mawar' not in a.evaluate(DISK))
    cek('perangkat lain juga tidak, termasuk versi lamanya', 'mawar' not in c.evaluate(DISK))
    c.evaluate("location.hash='#/catatan'")
    c.wait_for_timeout(200)
    cek(
        'daftar: nama tampak, isi tidak',
        'PIN bank' in c.inner_text('#butir') and 'Terkunci' in c.inner_text('#butir'),
        c.inner_text('#butir'),
    )
    c.fill('#cari', 'mawar')
    c.wait_for_timeout(200)
    cek('pencarian tidak membocorkan', c.locator('#butir .butir').count() == 0)
    c.fill('#cari', '')
    buka(c, id)
    cek(
        'perangkat lain meminta sandi',
        c.locator('#gembok').is_visible() and c.locator('#editor').is_hidden() and layar(c) == ['p:'],
        layar(c),
    )
    bukaKunci(c, 'salah')
    c.wait_for_selector('#gembok-galat:visible')
    cek('sandi salah ditolak', c.locator('#editor').is_hidden())
    bukaKunci(c)
    c.wait_for_selector('#editor:visible')
    cek('sandi benar membuka', layar(c) == ['p:PIN bank', 'p:angkanya mawar-4471 ok'], layar(c))
    # dua perangkat menulis bersamaan tanpa internet
    for g in (a, c):
        g.context.set_offline(True)
    akhir(a)
    k.type('\ndari HP')
    c.click('#editor > div:nth-child(1)')
    c.keyboard.press('End')
    c.keyboard.type(' utama')
    a.wait_for_timeout(700)
    for g in (a, c):
        g.context.set_offline(False)
    for _ in range(3):
        sinkron(a, c)
        a.wait_for_timeout(500)
    harap = ['p:PIN bank utama', 'p:angkanya mawar-4471 ok', 'p:dari HP']
    cek('suntingan bersamaan digabung di dua perangkat', layar(a) == harap and layar(c) == harap, [layar(a), layar(c)])
    [
        (sinkron(a, c), a.wait_for_timeout(300))
        for _ in range(60)
        if 'kunciLain' in isi(a)[id] or 'kunciLain' in isi(c)[id]
    ]
    cek('tidak ada sisa versi', 'kunciLain' not in isi(a)[id] and 'kunciLain' not in isi(c)[id])
    rev = lambda: a.evaluate("i => import('/js/simpan.js').then(s => s.semua.get(i).rev)", id)
    r0 = rev()
    [(sinkron(a, c), a.wait_for_timeout(500)) for _ in range(5)]
    cek('kedua perangkat berhenti saling menyimpan', rev() == r0, [r0, rev()])
    cek('nama di daftar mengikuti baris pertama', isi(a)[id]['teks'] == 'PIN bank utama', isi(a)[id]['teks'])
    cek('tetap teracak di server', 'mawar' not in server(a) and 'dari HP' not in server(a))
    # bentrok selagi salah satunya terkunci
    c.click('#lain')
    c.get_by_role('button', name='Kunci sekarang').click()
    c.wait_for_selector('#gembok:visible')
    cek('Kunci sekarang menutup dan membersihkan halaman', 'mawar' not in c.evaluate('document.body.innerHTML'))
    a.context.set_offline(True)
    akhir(a)
    k.type(' lagi')
    a.wait_for_timeout(600)
    bukaKunci(c)
    c.wait_for_selector('#editor:visible')
    akhir(c)
    c.keyboard.type('\ndari laptop')
    c.wait_for_timeout(600)
    sinkron(c)
    a.click('#lain')
    a.get_by_role('button', name='Kunci sekarang').click()
    a.wait_for_selector('#gembok:visible')
    a.context.set_offline(False)
    sinkron(a, c)
    a.wait_for_timeout(500)
    sinkron(a, c)
    bukaKunci(a)
    a.wait_for_selector('#editor:visible')
    a.wait_for_timeout(700)
    sinkron(a, c)
    g = ' '.join(layar(a))
    cek(
        'bentrok saat terkunci: keduanya ada setelah dibuka',
        'dari HP lagi' in g and 'dari laptop' in g and g.count('mawar') == 1,
        layar(a),
    )
    # dikunci di sini selagi ditulis di sana
    tulis(a, 'n2', 'catatan', {'teks': 'Kedua\nmelati', 'dibuat': 1, 'diubah': 1})
    sinkron(a, c)
    buka(a, 'n2')
    buka(c, 'n2')
    c.context.set_offline(True)
    akhir(c)
    c.keyboard.type(' putih')
    c.wait_for_timeout(400)
    kunci(a, SK, False)
    a.wait_for_selector('#gembok:visible')
    cek('catatan kedua memakai sandi yang sama', 'kunci' in isi(a)['n2'])
    bukaKunci(a)
    a.wait_for_selector('#editor:visible')
    sinkron(a)
    c.context.set_offline(False)
    sinkron(c, a)
    a.wait_for_timeout(600)
    sinkron(a, c)
    cek(
        'tulisan dari sana ikut terkunci',
        layar(a) == ['p:Kedua', 'p:melati putih'] and 'melati' not in server(a) and 'melati' not in c.evaluate(DISK),
        [layar(a), 'melati' in server(a), 'melati' in c.evaluate(DISK)],
    )
    # ekspor lalu muat ulang: tetap terkunci
    a.reload()
    a.wait_for_selector('#gembok:visible')
    cek('dibuka ulang: terkunci lagi', layar(a) == ['p:'])
    tulis(a, 'n3', 'catatan', {'teks': 'Ketiga\nanggrek', 'dibuat': 1, 'diubah': 1})
    buka(a, 'n3')
    kunci(a, 'beda sekali', False)
    a.wait_for_selector('dialog .galat:visible')
    cek('sandi beda diberi tahu', 'Beda' in a.inner_text('dialog .galat'))
    a.locator('dialog .sandi input').first.fill(SK)
    a.locator('dialog form .utama').click()
    a.wait_for_selector('#gembok:visible')
    cek('sandi yang sama diterima', 'kunci' in isi(a)['n3'])
    bukaKunci(a)
    a.wait_for_selector('#editor:visible')
    a.click('#lain')
    a.get_by_role('button', name='Lepas kunci').click()
    a.fill('dialog .sandi input', 'ngawur')
    a.locator('dialog.tanya .utama').click()
    a.wait_for_selector('dialog .galat:visible')
    cek('lepas kunci butuh sandi', 'kunci' in isi(a)['n3'])
    a.fill('dialog .sandi input', SK)
    t0 = time.time()
    a.locator('dialog.tanya .utama').click()
    a.wait_for_selector('dialog.tanya', state='detached', timeout=15000) if a.locator('dialog.tanya').count() else None
    print(f'      lepas kunci selesai dalam {time.time() - t0:.1f} s')
    a.wait_for_timeout(300)
    cek('lepas kunci', isi(a)['n3']['teks'] == 'Ketiga\nanggrek' and 'kunci' not in isi(a)['n3'], isi(a)['n3'])
    akhir(a)
    k.type('!')
    a.wait_for_timeout(500)
    cek('sesudahnya tersimpan biasa', isi(a)['n3']['teks'] == 'Ketiga\nanggrek!')
    # peminjam HP tidak bisa melenyapkan catatan terkunci
    tulis(a, 'n5', 'catatan', {'teks': 'Biasa\nsekali', 'dibuat': 1, 'diubah': 1, 'buang': int(time.time() * 1000)})
    a.evaluate(
        "import('/js/simpan.js').then(async s => { const i = s.semua.get('n2').isi; await s.tulis('n2', 'catatan', { ...i, buang: Date.now() }, i); })"
    )
    a.evaluate("location.hash = '#/catatan'")
    a.wait_for_timeout(400)
    a.locator('button:visible', has_text='Sampah').first.click()
    a.wait_for_timeout(300)
    a.click('#map-lain')
    a.get_by_role('button', name='Kosongkan Sampah').click()
    a.locator('dialog .utama').click()
    a.wait_for_timeout(500)
    cek('Kosongkan Sampah melewati yang terkunci', 'n2' in isi(a) and 'n5' not in isi(a), list(isi(a)))
    a.evaluate("location.hash = '#/catatan/n2'")
    a.wait_for_timeout(500)
    a.click('#lain')
    a.get_by_role('button', name='Hapus selamanya').click()
    a.locator('dialog .utama').click()
    a.wait_for_timeout(200)
    cek(
        'pesan wajib diisi berbahasa Indonesia',
        a.evaluate("document.querySelector('dialog .sandi input').validationMessage") == 'Isi dulu bagian ini.',
    )
    a.fill('dialog .sandi input', 'ngawur')
    a.locator('dialog .utama').click()
    a.wait_for_selector('dialog .galat:visible')
    cek('hapus selamanya butuh sandi', 'n2' in isi(a))
    a.fill('dialog .sandi input', SK)
    a.locator('dialog .utama').click()
    a.wait_for_selector('dialog', state='detached')
    a.wait_for_timeout(400)
    cek('dengan sandi benar terhapus', 'n2' not in isi(a), list(isi(a)))
    # terkunci sendiri
    d = b.new_context(viewport={'width': 390, 'height': 800}, locale='id-ID', timezone_id='Asia/Jakarta')
    d.clock.install()
    p = d.new_page()
    p.galat = []
    p.on('pageerror', lambda e: p.galat.append(str(e)))
    p.goto(URL)
    p.wait_for_selector('.butir', state='attached')
    tulis(p, 'n4', 'catatan', {'teks': 'Keempat\nkenanga', 'dibuat': 1, 'diubah': 1})
    p.evaluate("location.hash='#/catatan/n4'")
    p.wait_for_selector('#editor:visible')
    kunci(p, SK)
    p.wait_for_selector('#gembok:visible')
    bukaKunci(p)
    p.wait_for_selector('#editor:visible')
    p.clock.run_for(200_000)
    cek('3 menit: masih terbuka', p.locator('#gembok').is_hidden())
    p.clock.run_for(200_000)
    tunggu(p, "!document.querySelector('#gembok').hidden")
    cek('lewat 5 menit: terkunci sendiri', 'kenanga' not in p.evaluate('document.body.innerHTML'))
    x = [*a.galat, *c.galat, *p.galat]
    cek('tanpa galat', not x, x)

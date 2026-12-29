"""Kolam ide: pintu di halaman depan, gambar, jadikan catatan, topik baru, kunci/buang, dan sinkron. ui_kolam.py [chromium|webkit|firefox]"""

from alat import *

JENIS = sys.argv[1] if len(sys.argv) > 1 else 'chromium'
FOTO = os.environ.get('SIMPAN_LAYAR')
K = 'c-kolam'
gel = lambda g: g.evaluate(
    "[...document.querySelectorAll('.ct-gel')].map(x=>x.querySelector('.ct-teks')?.textContent??'[foto]')"
)


def hari(g):
    g.evaluate("location.hash='#/hari'")
    g.wait_for_selector('#ke-kolam')


def kolam(g):
    hari(g)
    g.click('#ke-kolam')
    g.wait_for_selector('#corat[data-kolam]')
    g.wait_for_timeout(100)


def kirim(g, *s):
    for x in s:
        g.fill('#ct-teks', x)
        g.click('#ct-kirim')
    g.wait_for_timeout(120)


def ketuk(g, i, nama):
    g.locator('.ct-gel').nth(i).click()
    g.locator('dialog').get_by_role('button', name=nama, exact=True).click()
    g.wait_for_timeout(250)


def foto(g, f='public/ikon-512.png'):
    g.set_input_files('#ct-galeri', f)
    g.wait_for_selector('#ct-lampir img[src^=blob]')
    g.click('#ct-kirim')
    g.wait_for_timeout(250)


def potret(g, n):
    if FOTO:
        g.wait_for_timeout(300)
        g.screenshot(path=f'{FOTO}/{n}.png')


with browser(JENIS) as b:
    galat = []
    a = perangkat(b, hp=True)
    r, n = a.locator('#ke-kolam').bounding_box(), a.locator('.bawah').bounding_box()
    cek(
        'tombol mengambang di kanan bawah, di atas menu',
        r['x'] + r['width'] > 360 and 0 < n['y'] - r['y'] - r['height'] < 30 and r['height'] >= 48,
        [r, n],
    )
    cek(
        'ikon saja, namanya tetap terbaca pembaca layar',
        a.inner_text('#ke-kolam').strip() == '' and a.get_by_role('button', name='Kolam ide').count() == 1,
    )
    potret(a, 'depan-kosong')
    kolam(a)
    cek(
        'sekali ketuk, langsung siap ketik',
        a.evaluate('document.activeElement.id') == 'ct-teks' and a.inner_text('#ct-nama') == 'Kolam ide',
    )
    cek('belum ada isi, belum ada catatan', K not in isi(a))
    potret(a, 'kolam-kosong')
    cek(
        'kamera langsung di kolomnya',
        a.locator('#ct-potret').is_visible() and a.get_attribute('#ct-kamera', 'capture') == 'environment',
    )
    a.fill('#ct-teks', 'x')
    cek('kamera menepi saat ada tulisan', a.locator('#ct-potret').is_hidden() and a.locator('#ct-foto').is_visible())
    a.fill('#ct-teks', '')
    with a.expect_file_chooser() as pilih:
        a.click('#ct-potret')
    pilih.value.set_files('public/ikon-192.png')
    a.wait_for_selector('#ct-lampir img[src^=blob]')
    a.click('#ct-lampir button')
    cek('foto dari kamera masuk ke lampiran, bisa dibatalkan', a.locator('#ct-lampir').is_hidden())
    kirim(a, 'jual kopi keliling', 'beli rak')
    foto(a)
    cek(
        'masuk satu kolam, gambar ikut',
        gel(a) == ['jual kopi keliling', 'beli rak', '[foto]']
        and list(isi(a)[K]['corat'])
        and len(isi(a)[K]['corat']) == 3,
        gel(a),
    )
    potret(a, 'kolam')
    a.fill('#ct-teks', 'belum dikirim')
    a.click('#ct-kembali')
    a.wait_for_timeout(200)
    cek(
        'kembali ke Hari ini, ketikan tidak hilang',
        a.locator('#ke-kolam').is_visible() and 'belum dikirim' in isi(a)[K]['teks'],
    )
    cek('tidak dobel di Catatan terakhir', not a.locator('#h-terakhir').get_by_text('kopi').count())
    potret(a, 'depan')
    kolam(a)
    cek('kolam yang sama dibuka lagi', len(gel(a)) == 4)
    # gelembung bergambar jadi catatan, gelembungnya tetap dengan tanda
    ketuk(a, 2, 'Jadikan catatan')
    a.wait_for_selector('#naskah:visible')
    cek('gambarnya ikut ke catatan', any(x.startswith('f:') for x in layar(a)), layar(a))
    cek('tombol kembali menyebut Kolam ide', a.inner_text('#kembali').strip() == 'Kolam ide')
    a.click('#kembali')
    a.wait_for_selector('#corat[data-kolam]')
    cek('gelembung tetap, bertanda', len(gel(a)) == 4 and a.locator('.ct-ke').count() == 1)
    # topik sendiri
    a.click('#ct-topik')
    a.wait_for_selector('#corat:not([data-kolam])')
    t = a.evaluate("location.hash.split('/')[2]")
    cek(
        'topik baru: siap ketik, kosong',
        a.evaluate('document.activeElement.id') == 'ct-teks' and not gel(a) and a.locator('#ct-topik').is_hidden(),
    )
    kirim(a, 'nama warung')
    cek('topik tidak tercampur kolam', t in isi(a) and 'warung' not in isi(a)[K]['teks'])
    cek('kembalinya ke kolam', a.inner_text('#ct-kembali').strip() == 'Kolam ide')
    a.click('#ct-kembali')
    a.wait_for_selector('#corat[data-kolam]')
    # daftar dan pencarian
    a.evaluate("location.hash='#/catatan'")
    a.wait_for_selector('#butir .butir')
    x = a.locator(f'.butir[data-id={K}]')
    cek(
        'di daftar bernama Kolam ide dengan ide terakhir',
        x.locator('strong').inner_text() == 'Kolam ide' and 'belum dikirim' in x.inner_text(),
        x.inner_text(),
    )
    potret(a, 'daftar')
    for q in ('kopi', 'kolam'):
        a.fill('#cari', q)
        a.wait_for_timeout(200)
        cek(f'dicari dengan “{q}”', x.count() == 1)
    a.fill('#cari', '')
    a.wait_for_timeout(150)
    hari(a)
    a.evaluate("document.querySelector('#hari').scrollTop=1e6")
    a.wait_for_timeout(100)
    potret(a, 'depan-bawah')
    cek(
        'tidak menutupi isi paling bawah',
        a.evaluate(
            "[...document.querySelectorAll('.hari-isi>:not(.ke-kolam)')].at(-1).getBoundingClientRect().bottom<=document.querySelector('#ke-kolam').getBoundingClientRect().top+1"
        ),
    )
    a.focus('#h-tugas-baru')
    cek('sembunyi selagi mengetik tugas', a.locator('#ke-kolam').is_hidden())
    a.evaluate('document.activeElement.blur()')
    cek('muncul lagi', a.locator('#ke-kolam').is_visible())
    # catatan baru bersih
    a.click('#baru-cepat')
    a.wait_for_selector('#naskah:visible')
    cek('catatan baru bersih', not a.locator('#kertas button:visible').count())
    # dibuang: kolam baru dimulai, yang lama ada di Sampah
    kolam(a)
    a.click('#ct-lain')
    a.get_by_role('button', name='Buang').click()
    a.wait_for_timeout(300)
    cek('kolam bisa dibuang', isi(a)[K].get('buang'))
    kolam(a)
    kirim(a, 'mulai lagi')
    cek(
        'sesudah dibuang, kolam baru dipakai',
        gel(a) == ['mulai lagi'] and isi(a)[K + '-2']['teks'] == 'mulai lagi',
        gel(a),
    )
    galat += a.galat
    c = b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, locale='id-ID')
    c.add_init_script("window.urusDiriSuara=async()=>'ide lewat suara'")
    v = c.new_page()
    v.set_default_timeout(8000)
    v.goto(URL)
    v.wait_for_selector('#ke-kolam')
    v.click('#ke-kolam')
    v.wait_for_selector('#corat[data-kolam]')
    lb = lambda: v.get_attribute('#ct-kirim', 'aria-label')
    potret(v, 'mik-kolam')
    cek('aplikasi HP: mik saat kosong', lb() == 'Bicara')
    v.fill('#ct-teks', 'a')
    cek('jadi kirim begitu ada tulisan', lb() == 'Kirim')
    potret(v, 'kirim-kolam')
    v.fill('#ct-teks', '')
    v.click('#ct-kirim')
    v.wait_for_timeout(250)
    cek('ucapan jadi gelembung', gel(v) == ['ide lewat suara'], gel(v))
    w = perangkat(b)
    kolam(w)
    cek('laptop: tanpa tombol kamera', w.locator('#ct-potret').is_hidden())
    w.keyboard.type('dari laptop')
    w.keyboard.press('Enter')
    w.wait_for_timeout(200)
    cek('laptop: Enter mengirim', gel(w) == ['dari laptop'])
    potret(w, 'laptop')
    hari(w)
    potret(w, 'laptop-depan')
    galat += w.galat
    kecil = b.new_context(viewport={'width': 320, 'height': 568}, has_touch=True).new_page()
    kecil.goto(URL)
    kecil.wait_for_selector('#ke-kolam')
    kecil.click('#ke-kolam')
    kecil.wait_for_selector('#corat[data-kolam]')
    kecil.evaluate("document.querySelector('#ct-tanya').hidden=false")
    kecil.fill('#ct-teks', 'x')
    kecil.click('#ct-kirim')
    kecil.evaluate("document.querySelector('#ct-tanya').hidden=false")
    cek(
        'HP 320 px: kepala muat',
        kecil.evaluate(
            "document.querySelector('.ct-kepala').scrollWidth<=innerWidth&&document.documentElement.scrollWidth<=innerWidth"
        ),
        kecil.evaluate("document.querySelector('.ct-kepala').scrollWidth"),
    )
    potret(kecil, 'kecil')
    # dua perangkat memulai kolam bersamaan saat offline
    email = f'kolam{uuid.uuid4().hex[:8]}@uji.test'
    p = perangkat(b)
    masuk(p, email, 'daftar')
    q = perangkat(b, hp=True)
    masuk(q, email)
    for g in (p, q):
        g.context.set_offline(True)
    kolam(p)
    kirim(p, 'ide laptop', 'sama')
    kolam(q)
    kirim(q, 'ide HP', 'sama')
    if JENIS != 'webkit':
        foto(q)  # WebKit di Playwright tidak bisa membuka gambar blob selama offline
    for g in (p, q):
        g.context.set_offline(False)
    if JENIS == 'webkit':
        foto(q)
    p.wait_for_timeout(300)
    sinkron(p, q, p, q)
    p.wait_for_timeout(200)
    cek(
        'dua perangkat offline: satu kolam, tidak ada yang hilang',
        gel(p) == gel(q) and sorted(gel(p)) == sorted(['ide laptop', 'sama', 'ide HP', 'sama', '[foto]']),
        [gel(p), gel(q)],
    )
    cek('tetap satu catatan kolam', sum(k.startswith(K) for k in isi(p)) == 1)
    tunggu(p, "[...document.querySelectorAll('.ct-gel img')].some(i=>i.naturalWidth)")
    cek('gambar dari HP muncul di laptop', True)
    # dikunci di satu perangkat selagi yang lain menambah
    ketuk(p, 0, 'Hapus')
    kirim(q, 'terakhir')
    sinkron(p, q, p, q)
    p.wait_for_timeout(200)
    cek('hapus dan tambah bersamaan', gel(p) == gel(q) and len(gel(p)) == 5 and 'terakhir' in gel(p), [gel(p), gel(q)])
    galat += p.galat + q.galat
    cek('tanpa galat', not galat, galat)

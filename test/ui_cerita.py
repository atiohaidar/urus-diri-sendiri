"""Cerita harian: satu ketukan, satu momen, foto, suara, layar penuh, Diary, sinkron, dan isi check-in lama."""

from alat import *

FOTO = os.environ.get('SIMPAN_LAYAR')
BAGIAN = sys.argv[2] if len(sys.argv) > 2 else 'semua'  # layar, sinkron, atau semua
HP = {'width': 390, 'height': 800}
with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    galat = []

    def baru(jam, awal='', hash='#/hari', **o):
        c = b.new_context(viewport=o.pop('viewport', HP), timezone_id='Asia/Jakarta', locale='id-ID', **o)
        h = c.new_page()
        h.set_default_timeout(8000)
        h.on('pageerror', lambda e: galat.append(str(e)))
        if awal:
            c.add_init_script(awal)
        h.clock.install(time=jam)
        h.goto(URL + '/' + hash)
        h.wait_for_selector('#h-tugas-baru', state='attached')
        return h

    T = lambda h, n: h.locator('#h-cerita').get_by_role('button', name=n, exact=True)
    judul = lambda h: h.inner_text('#h-cerita h2')
    D = 'hari-2026-12-28'
    potret = lambda h, n: FOTO and h.screenshot(path=f'{FOTO}/{n}.png')

    if BAGIAN != 'sinkron':
        h = baru('2026-12-28T09:58:00Z')  # 16.58 WIB
        cek('siang di bawah, tidak menagih', h.locator('#h-cerita-bawah #h-cerita').count() == 1)
        h.clock.run_for(180_000)
        h.wait_for_selector('#h-cerita-atas #h-cerita')
        cek('sesudah jam 17 naik ke atas', judul(h) == 'Overall hari ini gimana?', judul(h))
        potret(h, 'atas')
        T(h, 'Berkesan').click()
        T(h, 'Lewati').wait_for()
        cek('satu ketukan langsung tersimpan', isi(h)[D]['overall'] == 'Berkesan', isi(h).get(D))
        cek('lalu tanya momen', 'layak diingat' in judul(h))
        cek('di browser tanpa tombol suara', T(h, 'Cerita').is_hidden())
        potret(h, 'momen')
        T(h, 'Lewati').click()
        T(h, 'Tambah momen').wait_for()
        cek('dilewati pun tercatat', judul(h) == 'Cerita hari ini')
        h.reload()
        h.wait_for_selector('#h-cerita')
        cek('tidak ditanya lagi sesudah dibuka ulang', judul(h) == 'Cerita hari ini')
        T(h, 'Tambah momen').click()
        h.keyboard.type('Makan bakso bareng ibu')
        potret(h, 'tulis')
        T(h, 'Selesai').click()
        T(h, 'Ubah tulisan').wait_for()
        cek('momen tersimpan', isi(h)[D]['momen'] == 'Makan bakso bareng ibu', isi(h)[D])
        h.set_input_files('#h-foto-pilih', ['public/ikon-512.png', 'public/ikon-192.png'])
        h.wait_for_selector('#h-foto img[src^=blob] >> nth=1')
        potret(h, 'selesai')
        h.locator('#h-foto button').first.click()
        h.get_by_role('button', name='Buang').click()
        h.wait_for_timeout(200)
        cek('foto bisa dibuang', h.locator('#h-foto img').count() == 1)
        h.get_by_role('button', name='Urungkan').click()
        h.wait_for_timeout(200)
        cek('dan diurungkan', h.locator('#h-foto img').count() == 2)
        T(h, 'Ubah tulisan').click()
        cek('foto tetap tampak saat menulis', h.locator('#h-foto img').first.is_visible())
        potret(h, 'ubah')
        T(h, 'Selesai').click()
        T(h, 'Ubah tulisan').wait_for()
        # pilihan sendiri
        h.locator('#h-cerita .cap').click()
        T(h, '+ Lainnya').click()
        h.keyboard.type('  deg-degan ')
        h.keyboard.press('Enter')
        h.wait_for_timeout(200)
        cek(
            'pilihan sendiri dipakai',
            isi(h)[D]['overall'] == 'deg-degan' and isi(h)[D]['momen'] == 'Makan bakso bareng ibu',
            isi(h)[D],
        )
        h.clock.fast_forward(24 * 3600_000)
        h.wait_for_timeout(300)
        h.wait_for_selector('#h-cerita-atas #h-cerita')
        cek('besoknya jadi tombol', T(h, 'deg-degan').is_visible() and judul(h) == 'Overall hari ini gimana?', judul(h))
        T(h, '+ Lainnya').click()
        T(h, 'Hapus pilihan deg-degan').click()
        h.wait_for_timeout(200)
        T(h, 'Kembali').click()
        cek('bisa dihapus, cerita lama utuh', T(h, 'deg-degan').count() == 0 and isi(h)[D]['overall'] == 'deg-degan')
        T(h, '+ Lainnya').click()
        h.keyboard.type('BIASA')
        h.keyboard.press('Enter')
        h.wait_for_timeout(200)
        cek(
            'nama yang sama tidak jadi dobel',
            isi(h)['hari-2026-12-29']['overall'] == 'Biasa',
            isi(h)['hari-2026-12-29'],
        )
        # Diary, termasuk isi lama
        tulis(h, 'hari-2026-01-03', 'hari', {'berhasil': 'Bab 3 beres', 'hambatan': 'Hujan', 'besok': 'Tidur jam 23'})
        T(h, 'Buka Diary').click()
        r = h.inner_text('.riwayat')
        h.wait_for_timeout(300)
        potret(h, 'diary')
        cek(
            'Diary memuat cerita dan check-in lama',
            all(
                x in r
                for x in (
                    '29 Desember 2026',
                    'Biasa',
                    'deg-degan',
                    'Makan bakso bareng ibu',
                    '3 Januari 2026',
                    'Bab 3 beres',
                    'Hujan',
                    'Tidur jam 23',
                )
            ),
            r,
        )
        h.keyboard.press('Escape')
        h.evaluate("location.hash='#/hari/2026-01-03'")
        h.wait_for_timeout(200)
        cek(
            'hari lama tidak ditanya momen',
            judul(h) == 'Cerita hari itu' and 'Bab 3 beres' in h.inner_text('#h-cerita'),
            h.inner_text('#h-cerita'),
        )
        # menulis melewati tengah malam
        h = baru('2026-12-28T16:59:00Z')
        T(h, 'Capek').click()
        T(h, 'Tulis').click()
        h.keyboard.type('hampir tengah ')
        h.clock.run_for(120_000)
        h.keyboard.type('malam')
        T(h, 'Selesai').click()
        h.wait_for_timeout(300)
        cek(
            'lewat tengah malam tetap hari yang ditulis',
            isi(h)[D]['momen'] == 'hampir tengah malam' and 'hari-2026-12-29' not in isi(h),
            isi(h),
        )
        h.clock.run_for(31_000)
        cek('sesudahnya baru ganti hari', '29' in h.inner_text('#h-tanggal'), h.inner_text('#h-tanggal'))
        # layar penuh
        PENUH = "localStorage.cerita='penuh'"
        h = baru('2026-12-28T11:30:00Z', PENUH)
        h.wait_for_selector('body[data-penuh]')
        cek(
            'layar penuh muncul saat dibuka malam',
            not h.locator('#baru-cepat').is_visible() and h.evaluate('location.hash') == '#/cerita',
        )
        potret(h, 'penuh')
        T(h, 'Nanti saja').click()
        h.wait_for_selector('#baru-cepat')
        cek('bisa ditunda', h.evaluate('!document.body.hasAttribute("data-penuh")'))
        h.reload()
        h.wait_for_selector('#h-cerita')
        cek('hanya sekali semalam', h.locator('#baru-cepat').is_visible())
        h = baru('2026-12-28T11:30:00Z', PENUH, '#/catatan/c-selamat-datang')
        cek('tidak memotong yang sedang mencatat', h.evaluate('!document.body.hasAttribute("data-penuh")'))
        h = baru('2026-12-28T11:30:00Z', PENUH, '#/baru')
        h.wait_for_timeout(300)
        cek('tidak memotong catat cepat', h.evaluate('!document.body.hasAttribute("data-penuh")'), h.url)
        h = baru('2026-12-28T05:00:00Z', PENUH)
        cek('siang tidak muncul', h.locator('#baru-cepat').is_visible())
        h = baru('2026-12-28T11:30:00Z', "localStorage.cekin='sembunyi'")
        cek('pilihan sembunyi yang lama dihormati', h.locator('#h-cerita').is_hidden())
        tulis(h, D, 'hari', {'overall': 'Campur aduk', 'momen': 'Main layangan sama Dito'})
        h.wait_for_timeout(200)
        cek('disembunyikan pun cerita yang ada tetap tampak', 'Dito' in h.inner_text('#h-cerita'))
        h.evaluate("location.hash='#/catatan'")
        h.locator('#rel button', has_text='Diary').click()
        cek('Diary ada di halaman Catatan', 'Dito' in h.inner_text('.riwayat'))
        h.keyboard.press('Escape')
        potret(h, 'catatan')
        h.fill('#cari', 'dito layangan')
        h.locator('.di-diary').click()
        cek('cerita ikut ketemu saat dicari', 'Dito' in h.inner_text('.riwayat'))
        h.keyboard.press('Escape')
        h.fill('#cari', 'zzz')
        h.wait_for_timeout(300)
        cek('yang tidak cocok tidak ditawarkan', h.locator('.di-diary').count() == 0)
        # aplikasi Android: suara
        h = baru(
            '2026-12-28T11:30:00Z',
            'window.urusDiriSuara=()=>new Promise((o,x)=>{window.jawab=o;window.tolak=x})',
            '#/cerita',
        )
        T(h, 'Produktif').click()
        T(h, 'Cerita').click()
        cek('mendengarkan', judul(h) == 'Mendengarkan…')
        potret(h, 'dengar')
        h.evaluate("jawab('laporan akhirnya beres')")
        T(h, 'Ubah tulisan').wait_for()
        cek('ucapan langsung tersimpan', isi(h)[D]['momen'] == 'laporan akhirnya beres', isi(h)[D])
        T(h, 'Selesai').click()
        h.wait_for_selector('#baru-cepat')
        cek('Selesai kembali ke Hari ini', h.url.endswith('#/hari'))
        h = baru(
            '2026-12-28T11:30:00Z',
            'window.urusDiriSuara=()=>new Promise((o,x)=>{window.jawab=o;window.tolak=x})',
            '#/cerita',
        )
        T(h, 'Biasa').click()
        T(h, 'Cerita').click()
        T(h, 'Batal').click()
        h.evaluate("jawab('jangan disimpan')")
        h.wait_for_timeout(200)
        cek('batal tidak menyimpan', not isi(h)[D].get('momen') and 'layak diingat' in judul(h), isi(h)[D])
        T(h, 'Cerita').click()
        h.evaluate("tolak(Error('x'))")
        h.wait_for_timeout(200)
        cek(
            'suara gagal kembali ke pilihan',
            T(h, 'Tulis').is_visible() and 'Tulis saja' in h.inner_text('#kabar'),
            h.inner_text('#kabar'),
        )
        for w in (320, 1280):
            for hs in ('#/hari', '#/cerita'):
                h.set_viewport_size({'width': w, 'height': 800})
                h.evaluate('h=>{location.hash=h}', hs)
                h.wait_for_timeout(150)
                cek(
                    f'tidak melebar {w} {hs}',
                    h.evaluate(
                        "document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.hari').scrollWidth<=document.querySelector('.hari').clientWidth"
                    ),
                )

    if BAGIAN != 'layar':
        # sinkron
        email = f'cerita{uuid.uuid4().hex[:8]}@uji.test'
        x = perangkat(b)
        masuk(x, email, 'daftar')
        y = perangkat(b, hp=True)
        masuk(y, email)
        K = 'hari-2026-11-10'
        for g in (x, y):
            g.evaluate("location.hash='#/hari/2026-11-10'")
            g.wait_for_timeout(200)
        T(x, 'Capek').click()
        T(x, 'Tulis').click()
        x.keyboard.type('dari laptop')
        T(x, 'Selesai').click()
        x.set_input_files('#h-foto-pilih', 'public/ikon-512.png')
        x.wait_for_selector('#h-foto img[src^=blob]')
        y.set_input_files('#h-foto-pilih', 'public/ikon-192.png')
        y.wait_for_selector('#h-foto img[src^=blob]')
        T(y, 'Tambah momen').click()
        y.keyboard.type('dari hp')
        T(y, 'Selesai').click()
        y.wait_for_timeout(300)
        sinkron(x, y, x, y)
        a, z = isi(x)[K], isi(y)[K]
        cek(
            'dua perangkat digabung, tidak ada yang hilang',
            a == z
            and a['overall'] == 'Capek'
            and set(a['momen'].split('\n')) == {'dari laptop', 'dari hp'}
            and len(a['foto']) == 2,
            [a, z],
        )
        # offline berhari-hari, mengisi hari yang sama dengan jawaban berbeda
        for i, (p, q) in enumerate(
            [('Biasa', 'Produktif'), ('Berkesan', 'Berkesan'), ('Kacau', 'Capek'), ('Seru', 'seru')]
        ):
            k = f'2026-10-0{i + 1}'
            for g, v in ((x, p), (y, q)):
                g.context.set_offline(True)
                g.evaluate('h=>{location.hash=h}', '#/hari/' + k)
                g.wait_for_timeout(120)
                T(g, '+ Lainnya').click()
                g.keyboard.type(v)
                g.keyboard.press('Enter')
                T(g, 'Tulis').click()
                g.keyboard.type(f'momen {v} {"X" if g is x else "Y"}')
                T(g, 'Selesai').click()
                g.wait_for_timeout(100)
            for g in (x, y):
                g.context.set_offline(False)
            sinkron(x, y, x, y)
            a, z = isi(x)['hari-' + k], isi(y)['hari-' + k]
            cek(
                f'offline bentrok {p}/{q}: sama dan kedua momen ada',
                a == z and a['overall'] in (p, q) and f'momen {p} X' in a['momen'] and f'momen {q} Y' in a['momen'],
                [a, z],
            )
        # sedang menulis ketika perubahan lain datang
        for g in (x, y):
            g.evaluate("location.hash='#/hari/2026-10-08'")
            g.wait_for_timeout(120)
        T(x, 'Biasa').click()
        T(x, 'Tulis').click()
        x.keyboard.type('sedang men')
        T(y, 'Berkesan').click()
        T(y, 'Lewati').click()
        y.wait_for_timeout(200)
        sinkron(y)
        sinkron(x)
        x.keyboard.type('ulis')
        cek('ketikan tidak terputus', x.input_value('#h-momen') == 'sedang menulis', x.input_value('#h-momen'))
        T(x, 'Selesai').click()
        sinkron(x, y)
        cek(
            'dilewati di sana, ditulis di sini: tulisan menang',
            isi(y)['hari-2026-10-08']['momen'] == 'sedang menulis',
            isi(y)['hari-2026-10-08'],
        )
        y.wait_for_timeout(200)
        cek(
            'perangkat lain langsung menampilkan',
            'sedang menulis' in y.inner_text('#h-cerita'),
            y.inner_text('#h-cerita'),
        )
        lama = {
            'notes': [],
            'priorities': [],
            'reflections': [
                {
                    'id': 'f',
                    'date': '2026-01-03T11:00:00Z',
                    'winOfDay': 'menang',
                    'hurdle': 'hujan',
                    'smallChange': 'x',
                    'priorities': ['satu', '', 'dua'],
                    'images': ['https://contoh.test/a', 'javascript:alert(1)'],
                }
            ],
        }
        x.evaluate("j=>import('/js/impor.js').then(m=>m.imporLama(j))", lama)
        d = isi(x)['hari-2026-01-03']
        cek(
            'impor check-in lama',
            d['rencana'] == 'satu\ndua' and d['tautan'] == 'https://contoh.test/a' and d['hambatan'] == 'hujan',
            d,
        )
        galat += x.galat + y.galat
    cek('tanpa galat', not galat, galat)

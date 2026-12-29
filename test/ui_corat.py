"""Corat-coret: kirim, tanggal, foto, jadikan catatan, suara, Tanya AI, dan sinkron. ui_corat.py [chromium|webkit|firefox] [layar|sinkron]"""

from alat import *
import json, tiruan_ai as t

JENIS = sys.argv[1] if len(sys.argv) > 1 else 'chromium'
BAGIAN = sys.argv[2] if len(sys.argv) > 2 else 'semua'
FOTO = os.environ.get('SIMPAN_LAYAR')
IKON = 'public/ikon-512.png'
gel = lambda g: g.evaluate(
    "[...document.querySelectorAll('.ct-gel')].map(x=>x.querySelector('.ct-teks')?.textContent??'[foto]')"
)


def kirim(g, *s):
    for x in s:
        g.fill('#ct-teks', x)
        g.click('#ct-kirim')
    g.wait_for_timeout(120)


def mulai(g):
    g.evaluate("location.hash='#/hari'")
    g.wait_for_selector('#baru-cepat')
    g.click('#ke-kolam')
    g.wait_for_selector('#corat[data-kolam]')
    g.click('#ct-topik')
    g.wait_for_selector('#corat:not([data-kolam])')
    return g.evaluate("location.hash.split('/')[2]")


def bukaC(g, id):
    g.evaluate('h=>{location.hash=h}', '#/corat/' + id)
    g.wait_for_selector('#corat:visible')
    g.wait_for_timeout(120)


def hari(g, n=0):
    g.evaluate("location.hash='#/hari'")
    g.wait_for_selector('#baru-cepat')
    g.wait_for_timeout(120)


def ketuk(g, i, nama):
    g.locator('.ct-gel').nth(i).click()
    g.locator('dialog').get_by_role('button', name=nama, exact=True).click()
    g.wait_for_timeout(200)


def lampir(g, f=IKON):
    g.set_input_files('#ct-galeri', f)
    g.wait_for_selector('#ct-lampir img[src^=blob]')


def potret(g, n):
    if FOTO:
        g.wait_for_timeout(300)
        g.screenshot(path=f'{FOTO}/{n}.png')


# Waktu tiap ide, untuk membuktikan tidak ada yang tertukar.
waktu = lambda g, id: g.evaluate(
    "i=>Promise.all([import('/js/simpan.js'),import('/js/gelembung.js')]).then(([s,c])=>c.gelembung(s.semua.get(i)?.isi).map(x=>[x.teks,x.w]))",
    id,
)

with browser(JENIS) as b:
    galat = []
    if BAGIAN != 'sinkron':
        a = perangkat(b, hp=True)
        # masuk, kirim, fokus
        a.click('#baru-hp')
        cek('catatan baru bersih tanpa ajakan', not a.locator('#kertas button:visible').count())
        n = len(isi(a))
        id = mulai(a)
        cek('dua ketukan dari Hari ini, langsung siap ketik', a.evaluate('document.activeElement.id') == 'ct-teks')
        cek('belum ada catatan sebelum ada ide', id not in isi(a))
        cek('kosong: tanpa tombol bulat di browser', a.locator('#ct-kirim').is_hidden())
        a.keyboard.type('beli gerobak')
        a.click('#ct-kirim')
        cek('fokus tidak lepas sesudah kirim', a.evaluate('document.activeElement.id') == 'ct-teks')
        a.keyboard.type('- *bukan* daftar')
        a.click('#ct-kirim')
        a.fill('#ct-teks', '1. dua baris\n\n  menjorok  ')
        a.click('#ct-kirim')
        a.wait_for_timeout(150)
        cek(
            'tampil persis seperti diketik',
            gel(a) == ['beli gerobak', '- *bukan* daftar', '1. dua baris\n\n  menjorok'],
            gel(a),
        )
        cek('kolom kosong lagi', a.input_value('#ct-teks') == '')
        a.fill('#ct-teks', '  \n ')
        cek('spasi saja tidak bisa dikirim', a.locator('#ct-kirim').is_hidden())
        a.fill('#ct-teks', '')
        i = isi(a)[id]
        cek('jadi satu catatan biasa', i['teks'].split('\n')[0] == 'beli gerobak' and len(i['corat']) == 3, i)
        cek(
            'jamnya tampil', a.locator('.ct-gel time').count() == 3 and a.locator('.ct-hari').inner_text() == 'Hari ini'
        )
        # foto
        lampir(a)
        a.fill('#ct-teks', 'warnanya begini')
        potret(a, 'lampir')
        a.click('#ct-kirim')
        a.wait_for_selector('.ct-gel img[src^=blob]')
        cek('foto dengan tulisan jadi satu gelembung', gel(a)[-1] == 'warnanya begini' and len(gel(a)) == 4)
        lampir(a)
        a.click('#ct-lampir button')
        cek('foto batal dikirim', a.locator('#ct-lampir').is_hidden())
        lampir(a)
        a.click('#ct-kirim')
        a.wait_for_timeout(200)
        cek('foto saja juga bisa', gel(a)[-1] == '[foto]')
        ketuk(a, 3, 'Lihat foto')
        a.wait_for_selector('.lihat-foto img[src^=blob]')
        a.keyboard.press('Escape')
        potret(a, 'isi')
        # jadikan catatan
        ketuk(a, 3, 'Jadikan catatan')
        a.wait_for_selector('#naskah:visible')
        baru = a.evaluate("location.hash.split('/')[2]")
        cek(
            'ide jadi baris pertama, foto ikut',
            layar(a)[0] == 'p:warnanya begini' and layar(a)[1].startswith('f:'),
            layar(a),
        )
        a.go_back()
        a.wait_for_selector('#corat:visible')
        cek('gelembung tetap di tempat', len(gel(a)) == 5 and a.locator('.ct-ke').count() == 1)
        a.click('.ct-ke')
        a.wait_for_selector('#naskah:visible')
        cek('tandanya membuka catatan itu', a.url.endswith(baru))
        a.go_back()
        a.wait_for_selector('#corat:visible')
        a.locator('.ct-gel').nth(3).click()
        cek(
            'tidak dijadikan dua kali',
            a.get_by_role('button', name='Buka catatannya').is_visible()
            and a.get_by_role('button', name='Jadikan catatan').count() == 0,
        )
        a.keyboard.press('Escape')
        tulis(a, baru, 'catatan', {**isi(a)[baru], 'buang': 5})
        a.wait_for_timeout(150)
        cek('catatannya dibuang: tandanya hilang', a.locator('.ct-ke').count() == 0)
        a.evaluate("i=>{location.hash='#/catatan/'+i}", baru)
        a.wait_for_selector('#naskah:visible')
        cek('tombol kembali menuju corat-coretnya', a.inner_text('#kembali').strip() == 'Corat-coret')
        a.click('#kembali')
        a.wait_for_selector('#corat:visible')
        cek('lalu ke halaman semula', a.url.endswith(id) and a.inner_text('#ct-kembali').strip() == 'Kolam ide')
        # betulkan
        semula = waktu(a, id)
        a.fill('#ct-teks', 'tertunda')
        ketuk(a, 0, 'Ubah')
        cek(
            'tulisannya kembali ke kolom',
            a.input_value('#ct-teks') == 'beli gerobak' and a.locator('#ct-ubah').is_visible(),
        )
        a.fill('#ct-teks', 'beli *gerobak* bekas')
        a.click('#ct-kirim')
        a.wait_for_timeout(150)
        cek(
            'dibetulkan di tempat, waktunya tetap',
            gel(a)[0] == 'beli *gerobak* bekas' and [w for _, w in waktu(a, id)] == [w for _, w in semula],
            waktu(a, id),
        )
        cek('ketikan yang tertunda kembali', a.input_value('#ct-teks') == 'tertunda')
        a.fill('#ct-teks', '')
        ketuk(a, 3, 'Ubah')
        a.fill('#ct-teks', 'x')
        a.locator('#ct-ubah button').click()
        a.wait_for_timeout(100)
        cek('batal mengubah', gel(a)[3] == 'warnanya begini')
        ketuk(a, 3, 'Ubah')
        a.fill('#ct-teks', 'warnanya merah')
        a.click('#ct-kirim')
        a.wait_for_timeout(150)
        cek(
            'keterangan foto diubah, fotonya tetap',
            gel(a)[3] == 'warnanya merah' and a.locator('.ct-gel').nth(3).locator('img').count() == 1,
        )
        ketuk(a, 0, 'Ubah')
        a.fill('#ct-teks', 'beli gerobak')
        a.click('#ct-kirim')
        a.wait_for_timeout(150)
        a.fill('#ct-teks', 'disisihkan')
        ketuk(a, 0, 'Ubah')
        a.fill('#ct-teks', 'beli gerobak kayu')
        a.wait_for_timeout(450)
        a.reload()
        a.wait_for_selector('#corat:visible')
        a.wait_for_timeout(600)
        cek(
            'dimuat ulang selagi mengubah: ubahan dan ketikan yang disisihkan selamat',
            gel(a)[0] == 'beli gerobak kayu' and a.input_value('#ct-teks') == 'disisihkan',
            [gel(a), a.input_value('#ct-teks')],
        )
        a.fill('#ct-teks', '')
        ketuk(a, 0, 'Ubah')
        a.fill('#ct-teks', 'beli gerobak')
        a.click('#ct-kirim')
        a.wait_for_timeout(400)
        # hapus dan urungkan
        semula = waktu(a, id)
        ketuk(a, 1, 'Hapus')
        cek('dihapus', len(gel(a)) == 4)
        a.click('#kabar button')
        a.wait_for_timeout(150)
        cek('diurungkan: tempat dan waktunya sama', waktu(a, id) == semula, waktu(a, id))
        # editor biasa
        a.click('#ct-lain')
        a.get_by_role('button', name='Lihat sebagai satu tulisan').click()
        a.wait_for_selector('#naskah:visible')
        a.locator('#editor > div').first.click()
        a.keyboard.press('End')
        a.keyboard.type(' bekas')
        a.wait_for_timeout(500)
        a.click('#buka-corat')
        a.wait_for_selector('#corat:visible')
        a.wait_for_timeout(100)
        cek(
            'disunting di editor: gelembungnya ikut, waktunya tetap',
            gel(a)[0] == 'beli gerobak bekas' and [w for _, w in waktu(a, id)] == [w for _, w in semula],
            waktu(a, id),
        )
        # ditinggal sebelum dikirim
        a.fill('#ct-teks', 'belum sempat dikirim')
        a.click('#ct-kembali')
        a.wait_for_timeout(200)
        cek('yang belum dikirim tidak hilang', 'belum sempat dikirim' in isi(a)[id]['teks'])
        a.locator('#h-terakhir .butir', has_text='beli gerobak').click()
        a.wait_for_selector('#corat:visible')
        cek('kartunya membuka corat-coret', gel(a)[-1] == 'belum sempat dikirim')
        a.fill('#ct-teks', 'sedang diketik')
        a.wait_for_timeout(450)
        a.reload()
        a.wait_for_selector('#corat:visible')
        a.wait_for_timeout(500)
        cek(
            'dimuat ulang: ketikan kembali ke kolomnya',
            a.input_value('#ct-teks') == 'sedang diketik' and 'sedang diketik' not in isi(a)[id]['teks'],
            a.input_value('#ct-teks'),
        )
        a.click('#ct-kirim')
        a.wait_for_timeout(300)
        a.reload()
        a.wait_for_selector('#corat:visible')
        a.wait_for_timeout(300)
        cek(
            'sesudah dikirim tidak dobel',
            a.input_value('#ct-teks') == '' and gel(a).count('sedang diketik') == 1,
            gel(a),
        )
        # daftar dan cari
        a.click('#ct-kembali')
        a.evaluate("location.hash='#/catatan'")
        a.fill('#cari', 'bukan daftar')
        a.wait_for_timeout(200)
        cek('ikut dicari', a.locator('#butir .butir').count() == 1)
        a.click('#butir .butir')
        a.wait_for_selector('.ct-kena')
        cek('dari pencarian langsung ke idenya', 'bukan' in a.locator('.ct-kena').inner_text())
        a.evaluate("location.hash='#/catatan'")
        a.fill('#cari', '')
        # buang dan kunci
        bukaC(a, id)
        a.click('#ct-lain')
        a.get_by_role('button', name='Buang').click()
        a.wait_for_selector('#daftar:visible')
        cek('dibuang ke Sampah', 'buang' in isi(a)[id])
        a.click('#kabar button')
        a.wait_for_selector('#corat:visible')
        cek('diurungkan: terbuka lagi', 'buang' not in isi(a)[id])
        a.click('#ct-lain')
        a.get_by_role('button', name='Kunci catatan').click()
        f = a.locator('dialog .sandi input')
        f.nth(0).fill('sandi panjang')
        f.nth(1).fill('sandi panjang')
        a.locator('dialog form .utama').click()
        a.wait_for_selector('#gembok:visible', timeout=20000)
        cek(
            'dikunci: jejak gelembung ikut hilang',
            'corat' not in isi(a)[id] and a.locator('.ct-gel').count() == 0,
            isi(a)[id],
        )
        a.fill('#gembok-sandi', 'sandi panjang')
        a.click('#gembok-buka')
        a.wait_for_selector('#editor:visible', timeout=20000)
        cek(
            'isinya utuh sebagai catatan biasa',
            layar(a)[0] == 'p:beli gerobak bekas' and 'p:sedang diketik' in layar(a),
            layar(a),
        )
        # ide terakhir dihapus, lalu lanjut
        p = mulai(a)
        kirim(a, 'cuma satu')
        ketuk(a, 0, 'Hapus')
        cek('ide terakhir dihapus: tidak ada catatan kosong tertinggal', p not in isi(a))
        a.click('#kabar button')
        a.wait_for_timeout(150)
        cek('bisa diurungkan', gel(a) == ['cuma satu'] and p in isi(a))
        q = mulai(a)
        cek('ditawari melanjutkan yang terakhir', 'cuma satu' in a.inner_text('#ct-lanjut'))
        a.click('#ct-lanjut')
        a.wait_for_timeout(150)
        cek('lanjut di tempat yang sama', a.url.endswith(p) and gel(a) == ['cuma satu'] and q not in isi(a))
        # gulir, ratusan gelembung
        a.evaluate(
            """i=>Promise.all([import('/js/simpan.js'),import('/js/gelembung.js')]).then(([s,c])=>{let x={dibuat:1,diubah:1},w=Date.now()-3*864e5;for(let n=0;n<600;n++)x=c.sisip(x,{id:'u'+n,w:w+n*4e5,teks:'ide nomor '+n});return s.tulis(i,'catatan',x)})""",
            'cbanyak',
        )
        t0 = time.time()
        bukaC(a, 'cbanyak')
        diBawah = (
            "(()=>{const g=document.querySelector('#ct-gulir');return g.scrollHeight-g.scrollTop-g.clientHeight<4})()"
        )
        cek(
            '600 gelembung cepat terbuka, mulai dari bawah',
            len(gel(a)) == 600 and time.time() - t0 < 2.5 and a.evaluate(diBawah),
            time.time() - t0,
        )
        lama = a.evaluate(
            "async()=>{const t=document.querySelector('#ct-teks'),k=document.querySelector('#ct-kirim');const m=performance.now();for(let i=0;i<10;i++){t.value='cepat '+i;t.dispatchEvent(new Event('input'));k.click();await new Promise(r=>setTimeout(r))}return (performance.now()-m)/10}"
        )
        a.wait_for_timeout(300)
        cek('kirim tetap ringan', lama < 60, lama)
        cek('ikut ke bawah', a.evaluate(diBawah) and gel(a)[-1] == 'cepat 9')
        a.evaluate("document.querySelector('#ct-gulir').scrollTop=500")
        a.wait_for_selector('#ct-turun:visible')
        kirim(a, 'dari atas')
        cek(
            'sedang membaca di atas: tidak ditarik ke bawah',
            a.evaluate("document.querySelector('#ct-gulir').scrollTop") == 500,
        )
        a.click('#ct-turun')
        cek('tombol ke bawah', a.evaluate(diBawah) and a.locator('#ct-turun').is_hidden())
        a.set_viewport_size({'width': 390, 'height': 420})
        a.wait_for_timeout(250)
        k = a.locator('#ct-teks').bounding_box()
        cek(
            'papan ketik muncul: kolom dan ide terakhir tetap terlihat',
            k['y'] + k['height'] <= 420 and a.evaluate(diBawah),
            k,
        )
        a.set_viewport_size({'width': 390, 'height': 800})
        # ukuran
        a.evaluate("document.querySelector('.ct-gel:last-child')")
        kirim(a, 'tanpaspasi' * 30)
        for w, tema in ((320, 'dark'), (1280, 'dark'), (1280, 'light'), (320, 'light')):
            a.set_viewport_size({'width': w, 'height': 700})
            a.evaluate('t=>document.documentElement.dataset.theme=t', tema)
            a.wait_for_timeout(150)
            cek(
                f'tidak melebar {w} {tema}',
                a.evaluate(
                    "document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#ct-gulir').scrollWidth<=document.querySelector('#ct-gulir').clientWidth"
                ),
            )
            kecil = a.evaluate(
                "[...document.querySelectorAll('#corat button,#corat a')].filter(x=>x.offsetParent&&(x.offsetHeight<44||x.offsetWidth<44)).map(x=>x.id||x.className)"
            )
            cek(f'tombol minimal 44px {w} {tema}', not kecil, kecil[:4])
            potret(a, f'ukuran-{w}-{tema}')
        # Enter di laptop
        l = perangkat(b)
        mulai(l)
        l.keyboard.type('satu')
        l.keyboard.press('Shift+Enter')
        l.keyboard.type('lagi')
        l.keyboard.press('Enter')
        l.keyboard.type('dua')
        l.keyboard.press('Enter')
        l.wait_for_timeout(150)
        cek('laptop: Enter mengirim, Shift+Enter baris baru', gel(l) == ['satu\nlagi', 'dua'], gel(l))
        ketuk(l, 1, 'Hapus')
        l.keyboard.type('langsung lagi')
        l.keyboard.press('Enter')
        l.wait_for_timeout(150)
        cek('laptop: sesudah menghapus bisa langsung mengetik', gel(l) == ['satu\nlagi', 'langsung lagi'], gel(l))
        # hari berganti
        c = b.new_context(viewport={'width': 390, 'height': 800}, timezone_id='Asia/Jakarta', locale='id-ID')
        h = c.new_page()
        h.set_default_timeout(8000)
        h.on('pageerror', lambda e: galat.append(str(e)))
        h.clock.install(time='2026-12-28T16:50:00Z')
        h.goto(URL + '/#/hari')
        h.wait_for_selector('#baru-cepat')
        d = mulai(h)
        kirim(h, 'malam')
        cek('jam setempat', h.locator('.ct-gel time').inner_text() == '23.50', h.locator('.ct-gel time').inner_text())
        h.clock.run_for(20 * 60_000)
        h.wait_for_timeout(100)
        cek(
            'lewat tengah malam jadi Kemarin',
            h.locator('.ct-hari').all_inner_texts() == ['Kemarin'],
            h.locator('.ct-hari').all_inner_texts(),
        )
        kirim(h, 'pagi')
        cek('pemisah tanggal', h.locator('.ct-hari').all_inner_texts() == ['Kemarin', 'Hari ini'])
        h.clock.fast_forward(48 * 3600_000)
        h.wait_for_timeout(150)
        cek(
            'lalu tanggalnya',
            h.locator('.ct-hari').first.inner_text() == 'Senin, 28 Desember',
            h.locator('.ct-hari').all_inner_texts(),
        )
        # suara
        c = b.new_context(viewport={'width': 390, 'height': 800}, timezone_id='Asia/Jakarta', locale='id-ID')
        c.add_init_script('window.urusDiriSuara=()=>new Promise((o,x)=>{window.jawab=o;window.tolak=x})')
        h = c.new_page()
        h.set_default_timeout(8000)
        h.on('pageerror', lambda e: galat.append(str(e)))
        h.goto(URL + '/#/hari')
        h.wait_for_selector('#baru-cepat')
        d = mulai(h)
        label = lambda: h.get_attribute('#ct-kirim', 'aria-label')
        cek('aplikasi Android: mikrofon saat kosong', label() == 'Bicara')
        h.fill('#ct-teks', 'a')
        cek('jadi kirim saat ada tulisan', label() == 'Kirim')
        h.fill('#ct-teks', '')
        h.click('#ct-kirim')
        cek('mendengarkan', h.get_attribute('#ct-teks', 'placeholder') == 'Mendengarkan…')
        h.evaluate("jawab('ide dari suara')")
        h.wait_for_timeout(200)
        cek('ucapan langsung jadi gelembung', gel(h) == ['ide dari suara'], gel(h))
        h.click('#ct-kirim')
        h.click('#ct-kirim')
        h.evaluate("jawab('jangan')")
        h.wait_for_timeout(200)
        cek('ditekan lagi: batal', gel(h) == ['ide dari suara'])
        h.click('#ct-kirim')
        h.evaluate("tolak(Error('x'))")
        h.wait_for_timeout(200)
        cek('suara gagal: diberi tahu', 'Tulis saja' in h.inner_text('#kabar'))
        h.click('#ct-kirim')
        hari(h)
        h.evaluate("jawab('sudah pindah halaman')")
        h.wait_for_timeout(300)
        cek('keburu pindah: ucapannya tetap masuk', 'sudah pindah halaman' in isi(h)[d]['teks'])
        # Tanya AI
        # Tanpa pekerja layanan: di WebKit ia membuat permintaan lolos dari pembelokan.
        x = perangkat(b, hp=True, service_workers='block')
        x.context.route('https://api.anthropic.com/**', t.tiru)
        d = mulai(x)
        kirim(x, 'jual kopi keliling', 'pakai sepeda')
        cek('AI mati: tidak ada Tanya AI', x.locator('#ct-tanya').is_hidden())
        x.evaluate("import('/js/ai-atur.js').then(m=>m.bukaAturAi())")
        x.wait_for_selector('#ai-kunci')
        x.fill('#ai-kunci', t.KUNCI)
        x.click('dialog form .utama')
        tunggu(x, "import('/js/ai-atur.js').then(m=>m.aiNyala())")
        x.wait_for_timeout(150)
        x.keyboard.press('Escape')
        x.wait_for_selector('#ct-tanya:visible')
        cek('tidak bertanya sendiri', not any(p for _, _, p in t.catat))
        t.catat.clear()
        x.click('#ct-tanya')
        x.wait_for_selector('.ct-ai small')
        kiriman = json.dumps([p for _, _, p in t.catat], ensure_ascii=False)
        cek(
            'AI bertanya balik satu pertanyaan',
            x.locator('.ct-ai > p').inner_text() == 'Siapa yang paling butuh ini?',
            x.inner_text('.ct-ai'),
        )
        cek(
            'hanya ide ini yang dikirim',
            'jual kopi keliling' in kiriman and 'Contoh catatan' not in kiriman and len(t.catat) == 1,
        )
        potret(x, 'ai')
        s = waktu(x, d)
        kirim(x, 'ibu-ibu komplek')
        cek('tidak ikut tersimpan', 'AI' not in isi(x)[d]['teks'] and len(waktu(x, d)) == 3)
        cek(
            'jawaban muncul di bawah pertanyaannya',
            x.evaluate("document.querySelector('.ct-ai').nextElementSibling.textContent").startswith('ibu-ibu'),
        )
        x.locator('.ct-ai').get_by_role('button', name='Simpan').click()
        x.wait_for_timeout(200)
        cek(
            'disimpan kalau diminta',
            gel(x)[-1] == 'AI bertanya: Siapa yang paling butuh ini?' and x.locator('.ct-ai').count() == 0,
            gel(x),
        )
        x.click('#ct-tanya')
        x.wait_for_selector('.ct-ai small')
        tulis(x, d, 'catatan', {**isi(x)[d], 'tanpaAi': 1})
        x.wait_for_timeout(200)
        cek(
            'ditandai Jangan dibaca AI: tombol dan jawabannya hilang',
            x.locator('#ct-tanya').is_hidden() and x.locator('.ct-ai').count() == 0,
        )
        ketuk(x, 0, 'Jadikan catatan')
        cek('catatan turunannya ikut ditandai', isi(x)[x.evaluate("location.hash.split('/')[2]")].get('tanpaAi') == 1)
        for g in (a, l, x):
            galat += g.galat

    if BAGIAN != 'layar':
        email = f'corat{uuid.uuid4().hex[:8]}@uji.test'
        x = perangkat(b)
        masuk(x, email, 'daftar')
        y = perangkat(b, hp=True)
        masuk(y, email)

        def luring(v):
            [g.context.set_offline(v) for g in (x, y)]

        def samakan():
            luring(False)
            x.wait_for_timeout(300)
            sinkron(x, y, x, y)
            x.wait_for_timeout(150)

        id = mulai(x)
        kirim(x, 'awal')
        sinkron(x, y)
        bukaC(y, id)
        cek('sampai di perangkat lain', gel(y) == ['awal'])
        # offline bersamaan: sama, berawalan sama, dan berselang-seling
        luring(True)
        harap = [waktu(x, id)[0]]
        for g, s in ((x, 'beli'), (y, 'beli susu'), (y, 'oke'), (x, 'oke'), (x, 'dari x'), (y, 'dari y\nbaris dua')):
            kirim(g, s)
            harap.append(waktu(g, id)[-1])
        lampir(x)
        x.click('#ct-kirim')
        x.wait_for_timeout(200)
        lampir(y, 'public/ikon-192.png')
        y.fill('#ct-teks', 'foto y')
        y.click('#ct-kirim')
        y.wait_for_timeout(200)
        harap += [waktu(x, id)[-1], waktu(y, id)[-1]]
        samakan()
        cek(
            'offline bersamaan: lengkap, tidak dobel, waktunya tetap',
            waktu(x, id) == waktu(y, id) == harap,
            [waktu(x, id), waktu(y, id), harap],
        )
        cek('teksnya sama dan urut', isi(x)[id]['teks'] == isi(y)[id]['teks'] == '\n'.join(s for s, _ in harap))
        cek('layarnya sama', gel(x) == gel(y) and len(gel(x)) == 9, [gel(x), gel(y)])
        x.evaluate("document.querySelectorAll('.ct-gel img').forEach(i=>i.scrollIntoView())")
        tunggu(x, "[...document.querySelectorAll('.ct-gel img')].filter(i=>i.naturalWidth).length===2")
        cek('foto dari perangkat lain muncul', True)
        # sedang mengetik ketika ide lain datang
        x.focus('#ct-teks')
        x.keyboard.type('sedang men')
        kirim(y, 'nyelip')
        sinkron(y)
        x.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
        tunggu(x, "document.querySelector('#ct-daftar').textContent.includes('nyelip')")
        x.keyboard.type('getik')
        cek('ketikan tidak terganggu', x.input_value('#ct-teks') == 'sedang mengetik')
        x.keyboard.press('Enter')
        sinkron(x, y)
        # dua ide dihapus, disunting, dan ditambah bersamaan
        luring(True)
        sblm = dict(waktu(x, id))
        ketuk(x, gel(x).index('dari x'), 'Hapus')
        kirim(y, 'tambahan y')
        ketuk(y, 1, 'Jadikan catatan')
        y.go_back()
        y.wait_for_selector('#corat:visible')
        samakan()
        w = dict(waktu(x, id))
        cek(
            'hapus lawan tambah',
            'dari x' not in w
            and 'tambahan y' in w
            and waktu(x, id) == waktu(y, id)
            and all(sblm[k] == v for k, v in w.items() if k in sblm and k != 'oke'),
            waktu(x, id),
        )
        cek('tanda catatan sampai di perangkat lain', x.locator('.ct-ke').count() == 1)
        luring(True)
        i = gel(x).index('nyelip')
        ketuk(x, i, 'Jadikan catatan')
        x.go_back()
        x.wait_for_selector('#corat:visible')
        ketuk(y, i, 'Jadikan catatan')
        y.go_back()
        y.wait_for_selector('#corat:visible')
        samakan()
        cek(
            'dijadikan catatan di dua perangkat: tetap satu',
            sum(v.get('teks') == 'nyelip' for v in isi(x).values()) == 1 and isi(x) == isi(y),
        )
        # editor biasa di sana, corat-coret di sini
        s = waktu(x, id)
        luring(True)
        y.click('#ct-lain')
        y.get_by_role('button', name='Lihat sebagai satu tulisan').click()
        y.wait_for_selector('#naskah:visible')
        y.locator('#editor > div').first.click()
        y.keyboard.press('End')
        y.keyboard.type(' sekali\nbaris dari editor')
        y.wait_for_timeout(600)
        kirim(x, 'ide x saat y di editor')
        samakan()
        sinkron(y, x)
        w = waktu(x, id)
        cek(
            'editor lawan corat-coret: dua-duanya ada',
            w[0] == ['awal sekali', s[0][1]]
            and {'baris dari editor', 'ide x saat y di editor'} <= {k for k, _ in w}
            and len(w) == len(s) + 2,
            w,
        )
        cek('waktu yang lain tidak bergeser', w[1 : len(s)] == s[1:], [w, s])
        cek('sama di kedua perangkat', waktu(y, id) == w)
        cek('editor menampilkan ide yang baru datang', any('ide x saat' in b_ for b_ in layar(y)), layar(y))
        y.click('#buka-corat')
        y.wait_for_selector('#corat:visible')
        # versi lama aplikasi: teks berubah, corat tertinggal
        s = waktu(x, id)
        luring(True)
        v = isi(y)[id]
        tulis(
            y,
            id,
            'catatan',
            {
                **v,
                'teks': v['teks'].replace('beli susu', 'beli susu dua') + '\ndari versi lama',
                'diubah': int(time.time() * 1000),
            },
        )
        kirim(x, 'berbarengan')
        samakan()
        w = waktu(x, id)
        cek(
            'versi lama yang hanya mengubah teks',
            ['beli susu dua', dict(s)['beli susu']] in w
            and {'dari versi lama', 'berbarengan'} <= {k for k, _ in w}
            and len(w) == len(s) + 2
            and waktu(y, id) == w,
            w,
        )
        # tab ganda di perangkat yang sama
        z = x.context.new_page()
        z.set_default_timeout(8000)
        z.galat = []
        z.on('pageerror', lambda e: z.galat.append(str(e)))
        z.goto(URL + '/#/corat/' + id)
        z.wait_for_selector('.ct-gel')
        n = len(waktu(x, id))
        for g, s in ((x, 'tab satu'), (z, 'tab dua')):
            g.fill('#ct-teks', s)
        z.evaluate("document.querySelector('#ct-kirim').click()")
        x.evaluate("document.querySelector('#ct-kirim').click()")
        x.wait_for_timeout(500)
        cek(
            'dua tab mengirim bersamaan',
            len(waktu(x, id)) == n + 2 and gel(x) == gel(z) and {'tab satu', 'tab dua'} <= set(gel(x)),
            [gel(x)[-3:], gel(z)[-3:]],
        )
        sinkron(x, y)
        cek('dan sampai ke perangkat lain', waktu(y, id) == waktu(x, id))
        galat += z.galat
        z.close()
        # dibuang dan dihapus di sana selagi ditambah di sini
        luring(True)
        v = isi(y)[id]
        tulis(y, id, 'catatan', {**v, 'buang': int(time.time() * 1000)})
        kirim(x, 'masih ditulis')
        samakan()
        cek(
            'dibuang lawan ditulis: tetap hidup',
            'buang' not in isi(x)[id] and 'masih ditulis' in isi(y)[id]['teks'] and isi(x)[id] == isi(y)[id],
        )
        n = len(waktu(x, id))
        luring(True)
        y.evaluate("i=>import('/js/simpan.js').then(s=>s.hapus([i]))", id)
        y.wait_for_timeout(150)
        kirim(x, 'sesudah dihapus')
        samakan()
        cek(
            'dihapus selamanya lawan ditulis: hidup lagi lengkap',
            len(waktu(x, id)) == len(waktu(y, id)) == n + 1,
            [len(waktu(x, id)), len(waktu(y, id)), n],
        )
        bukaC(x, id)
        tulis(y, id, 'catatan', {**isi(y)[id], 'buang': int(time.time() * 1000)})
        x.fill('#ct-teks', 'setengah jalan')
        sinkron(y)
        x.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
        tunggu(x, "document.body.dataset.layar==='daftar'")
        x.wait_for_timeout(300)
        cek(
            'dibuang selagi mengetik: ketikannya selamat di corat-coret baru',
            any(q.get('teks') == 'setengah jalan' and 'corat' in q for q in isi(x).values()),
        )
        cek('yang dibuang tetap di Sampah', 'buang' in isi(x)[id])
        # dikunci di sana selagi ditulis di sini
        k = mulai(x)
        kirim(x, 'pin 1234')
        sinkron(x, y)
        luring(True)
        buka(y, k)
        y.click('#lain')
        y.get_by_role('button', name='Kunci catatan').click()
        f = y.locator('dialog .sandi input')
        f.nth(0).fill('sandi panjang')
        f.nth(1).fill('sandi panjang')
        y.locator('dialog form .utama').click()
        tunggu(y, f"import('/js/simpan.js').then(s=>!!s.semua.get('{k}').isi.kunci)", 20)
        kirim(x, 'telanjur')
        samakan()
        x.wait_for_selector('#gembok:visible')
        cek(
            'dikunci selagi ditulis: tanpa jejak, tulisannya dibawa',
            'corat' not in isi(x)[k] and 'telanjur' in json.dumps(isi(x)[k]) and x.locator('.ct-gel').count() == 0,
            isi(x)[k],
        )
        x.fill('#gembok-sandi', 'sandi panjang')
        x.click('#gembok-buka')
        x.wait_for_selector('#editor:visible', timeout=20000)
        x.wait_for_timeout(300)
        cek('sesudah dibuka dua-duanya ada', layar(x) == ['p:pin 1234', 'p:telanjur'], layar(x))
        x.evaluate("location.hash='#/hari'")
        # tenang sesudah beres
        for _ in range(12):
            sinkron(x, y)
            x.wait_for_timeout(500)
            if 'kunciLain' not in isi(x)[k]:
                break
        rev = lambda g: g.evaluate(
            "import('/js/simpan.js').then(s=>[...s.semua.values()].map(r=>r.id+r.rev).sort().join())"
        )
        r = rev(x)
        sinkron(x, y, x, y)
        cek('tidak saling menyimpan terus', rev(x) == r == rev(y))
        cek('kedua perangkat sama persis', isi(x) == isi(y))
        galat += x.galat + y.galat
    galat = [
        g for g in galat if 'fonts.googleapis.com' not in g
    ]  # huruf dari internet boleh gagal, tes ini juga jalan tanpa jaringan
    cek('tanpa galat', not galat, galat)

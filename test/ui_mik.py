"""Tombol Bicara di catatan biasa: di bawah saat membaca, di kursor saat menulis, batal, gagal, terkunci, dan sinkron."""

from alat import *

FOTO = os.environ.get('FOTO')
SUARA = 'window.urusDiriSuara=()=>new Promise((o,x)=>{window.jawab=o;window.tolak=x})'
MIK = '#alat [data-a=bicara]'


def ucap(g, teks):
    g.click(MIK)
    cek('tombolnya menyala selagi mendengarkan', g.get_attribute(MIK, 'data-dengar') is not None)
    g.evaluate('t=>jawab(t)', teks)
    g.wait_for_timeout(250)


with browser() as b:
    email = f'mik{uuid.uuid4().hex[:8]}@uji.test'
    laptop = perangkat(b)
    masuk(laptop, email, 'daftar')
    c = b.new_context(
        viewport={'width': 390, 'height': 800}, has_touch=True, locale='id-ID', timezone_id='Asia/Jakarta'
    )
    c.add_init_script(SUARA)
    h = c.new_page()
    h.set_default_timeout(8000)
    h.galat = []
    h.on('pageerror', lambda e: h.galat.append(str(e)))
    h.goto(URL)
    h.wait_for_selector('.butir', state='attached')
    masuk(h, email)
    teks = lambda i, g=h: isi(g)[i]['teks']

    for i, t in {
        'biasa': 'Rapat\nbahas anggaran',
        'belanja': 'Belanja\n- [x] beras',
        'foto': 'Foto\n![](foto:gx)',
        'panjang': '\n'.join(f'baris {n}' for n in range(900)),
    }.items():
        tulis(h, i, 'catatan', {'teks': t, 'dibuat': 1, 'diubah': 1})
    tulis(
        h,
        'kunci',
        'catatan',
        {'teks': 'Rahasia', 'dibuat': 1, 'diubah': 1, 'kunci': {'v': 1, 's': 'x', 'n': 'x', 'd': 'x'}},
    )
    tulis(h, 'buang', 'catatan', {'teks': 'Buang', 'dibuat': 1, 'diubah': 1, 'buang': int(time.time() * 1000)})
    sinkron(h, laptop)

    buka(laptop, 'biasa')
    cek('di browser: tanpa tombol', laptop.locator(MIK).is_hidden())
    buka(h, 'biasa')
    cek('di aplikasi Android: ada tombolnya', h.locator(MIK).is_visible())
    for lebar in (390, 320):
        h.set_viewport_size({'width': lebar, 'height': 800})
        pas = h.evaluate(
            "[...document.querySelectorAll('#alat button')].every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&e.scrollWidth<=e.clientWidth+1&&r.height>=44})"
        )
        cek(f'enam tombol muat di {lebar} px', pas)
        if FOTO:
            h.screenshot(path=f'{FOTO}/mik-{lebar}.png')
    h.set_viewport_size({'width': 390, 'height': 800})

    ucap(h, 'undang Bu Rina')
    cek(
        'hanya membaca: jadi baris baru di bawah',
        teks('biasa') == 'Rapat\nbahas anggaran\nundang Bu Rina',
        teks('biasa'),
    )
    cek('papan ketik tidak ikut muncul', h.evaluate("document.activeElement.id!=='editor'"))
    h.get_by_role('button', name='Urungkan').click()
    h.wait_for_timeout(500)
    cek('bisa diurungkan', teks('biasa') == 'Rapat\nbahas anggaran', teks('biasa'))

    h.evaluate(
        "()=>{const e=document.querySelector('#editor');e.focus();getSelection().collapse(e.children[1].firstChild,5)}"
    )
    ucap(h, 'soal')
    cek('sedang menulis: masuk di kursor, spasinya pas', teks('biasa') == 'Rapat\nbahas soal anggaran', teks('biasa'))
    h.keyboard.type(' sisa')
    h.wait_for_timeout(500)
    cek('bisa langsung lanjut mengetik', teks('biasa') == 'Rapat\nbahas soal sisa anggaran', teks('biasa'))

    buka(h, 'belanja')
    h.evaluate('document.activeElement.blur()')
    ucap(h, 'telur')
    ucap(h, 'gula')
    cek(
        'daftar centang: jadi centang baru',
        teks('belanja') == 'Belanja\n- [x] beras\n- [ ] telur\n- [ ] gula',
        teks('belanja'),
    )
    buka(h, 'foto')
    ucap(h, '- *bintang* dan ![](foto:a)')
    h.reload()
    h.wait_for_selector('#editor > div')
    cek('tanda baca tidak diartikan sebagai gaya', layar(h)[-1] == 'p:- *bintang* dan ![](foto:a)', layar(h))

    buka(h, 'panjang')
    ucap(h, 'paling akhir')
    terlihat = h.evaluate(
        "(()=>{const r=document.querySelector('#editor').lastElementChild.getBoundingClientRect(),k=document.querySelector('#kertas').getBoundingClientRect();return r.top>=k.top&&r.bottom<=k.bottom})()"
    )
    cek('catatan panjang: tersimpan dan terlihat', teks('panjang').endswith('baris 899\npaling akhir') and terlihat)

    h.click(MIK)
    h.click(MIK)
    h.evaluate("jawab('jangan')")
    h.wait_for_timeout(200)
    cek('ditekan lagi: batal', 'jangan' not in teks('panjang') and h.get_attribute(MIK, 'data-dengar') is None)
    ucap(h, '')
    cek('tidak kedengaran: diberi tahu', 'Belum kedengaran' in h.inner_text('#kabar'))
    h.click(MIK)
    h.evaluate("tolak(Error('x'))")
    h.wait_for_timeout(200)
    cek('gagal: diberi tahu', 'Tulis saja' in h.inner_text('#kabar'))

    h.click(MIK)
    buka(h, 'belanja')
    h.evaluate("jawab('ide saat pindah')")
    h.wait_for_timeout(300)
    lain = [i for i, x in isi(h).items() if x.get('teks') == 'ide saat pindah']
    cek('keburu pindah: jadi catatan baru, yang lain utuh', len(lain) == 1 and 'pindah' not in teks('belanja'), lain)

    h.evaluate("location.hash='#/catatan/kunci'")
    h.wait_for_selector('#gembok:visible')
    cek('catatan terkunci: tanpa tombol', h.locator(MIK).is_hidden())
    h.evaluate("location.hash='#/catatan/buang'")
    h.wait_for_selector('#di-sampah:visible')
    cek('di Sampah: tanpa tombol', h.locator(MIK).is_hidden())

    h.evaluate("location.hash='#/catatan/barusekali'")
    h.wait_for_selector('#editor > div')
    ucap(h, 'Catatan dari nol')
    cek('catatan kosong: ucapannya jadi isinya', teks('barusekali') == 'Catatan dari nol', isi(h).get('barusekali'))
    sinkron(h, laptop)
    cek('sampai di laptop', all(teks(i, laptop) == teks(i) for i in ('biasa', 'belanja', 'panjang', 'barusekali')))
    cek('tanpa galat', not h.galat + laptop.galat, h.galat + laptop.galat)

"""Peta tag: menarik garis dari catatan ke tag, juga dengan jari, mengurungkan, mengganti nama, dan sinkron dua perangkat.
Isi env FOTO dengan nama folder untuk menyimpan gambar layarnya."""

from alat import *

FOTO = os.environ.get('FOTO')

simpul = lambda g, id: g.locator(f'.simpul[data-id="{id}"]')


def tengah(g, id):
    k = simpul(g, id).bounding_box()
    return k['x'] + k['width'] / 2, k['y'] + k['height'] / 2


def diam(g):
    g.wait_for_timeout(450)  # jeda gambar ulang 60 ms dan gerakannya 260 ms


def peta(g):
    g.evaluate("location.hash='#/tag'")
    g.wait_for_selector('.peta-gambar')
    diam(g)


def tarik(g, dari, ke):
    x, y = tengah(g, dari)
    a, b = ke if isinstance(ke, tuple) else tengah(g, ke)
    g.mouse.move(x, y)
    g.mouse.down()
    g.mouse.move((x + a) / 2, (y + b) / 2, steps=4)
    g.mouse.move(a, b, steps=4)


def tarik_jari(g, dari, ke):
    x, y = tengah(g, dari)
    a, b = tengah(g, ke)
    c = g.context.new_cdp_session(g)
    t = lambda j, p: c.send(
        'Input.dispatchTouchEvent',
        {'type': j, 'touchPoints': [{'x': q[0], 'y': q[1], 'id': i} for i, q in enumerate(p)]},
    )
    t('touchStart', [(x, y)])
    [t('touchMove', [(x + (a - x) * i / 6, y + (b - y) * i / 6)]) for i in range(1, 7)]
    t('touchEnd', [])


tag = lambda g, id: sorted(isi(g)[id].get('tag', {}))


def buat_tag(g, nama):
    g.get_by_role('button', name='Tag baru', exact=True).click()
    g.fill('dialog input', nama)
    g.keyboard.press('Enter')
    g.wait_for_selector('dialog', state='detached')
    diam(g)


def rapi(g, nama):
    for lebar in (390, 320) if g.viewport_size['width'] < 860 else (1280,):
        for tema in ('light', 'dark'):
            g.set_viewport_size({'width': lebar, 'height': 800})
            g.evaluate('t=>{document.documentElement.dataset.theme=t}', tema)
            diam(g)
            cek(
                f'{nama}: tidak melebar di {lebar} px, {tema}',
                g.evaluate(
                    "[...document.querySelectorAll('#peta :is(button,a,input,p,header)')].every(e=>{const r=e.getBoundingClientRect();return !r.width||r.left>=-1&&r.right<=innerWidth+1})"
                ),
            )
            if FOTO:
                g.screenshot(path=f'{FOTO}/peta-{nama}-{lebar}-{tema}.png')


with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    email = f'peta{uuid.uuid4().hex[:8]}@uji.test'
    a = perangkat(b)
    masuk(a, email, 'daftar')
    hp = perangkat(b, hp=True, device_scale_factor=2)
    masuk(hp, email)
    for i, t in enumerate(['Resep rendang', 'Belanja pasar', 'Rapat Senin', 'Ide kado']):
        tulis(a, f'c{i}', 'catatan', {'teks': t + '\nisi', 'dibuat': i + 1, 'diubah': i + 1})
    tulis(
        a,
        'ck',
        'catatan',
        {'teks': 'Diari kunci', 'dibuat': 9, 'diubah': 9, 'kunci': {'v': 1, 's': 'x', 'n': 'x', 'd': 'x'}},
    )
    tulis(a, 'cb', 'catatan', {'teks': 'Yang dibuang', 'dibuat': 9, 'diubah': 9, 'buang': int(time.time() * 1000)})
    a.evaluate("location.hash='#/catatan'")
    a.click('#buka-peta')
    a.wait_for_selector('.simpul')
    diam(a)
    cek(
        'semua catatan tampil, yang di Sampah tidak',
        a.locator('.simpul').count() >= 5 and simpul(a, 'cb').count() == 0,
        a.locator('.simpul').count(),
    )
    cek('ada ajakan saat belum bertag', 'Belum ada tag' in a.inner_text('.peta-ket'))
    buat_tag(a, '  #Dapur ')
    cek('tag baru tampil dan namanya dirapikan', simpul(a, '#dapur').count() == 1)
    buat_tag(a, 'kerja')
    tarik(a, 'c0', '#dapur')
    cek(
        'garis dan sasaran terlihat selagi ditarik',
        a.locator('.tarikan').get_attribute('visibility') == 'visible'
        and a.locator('.sasaran').get_attribute('data-id') == '#dapur',
    )
    if FOTO:
        a.screenshot(path=f'{FOTO}/peta-menarik.png')
    lama = isi(a)['c0']
    a.mouse.up()
    diam(a)
    cek(
        'catatan ke tag: tagnya terpasang',
        tag(a, 'c0') == ['#dapur'] and a.locator('.peta-gambar line[data-a=c0]').count() == 1,
        isi(a)['c0'],
    )
    cek('tulisan dan waktunya tidak berubah', {**lama, 'tag': 0} == {**isi(a)['c0'], 'tag': 0})
    cek('catatannya tidak terbuka', a.evaluate('location.hash') == '#/tag')
    tarik(a, '#dapur', 'c1')
    a.mouse.up()
    diam(a)
    cek('dari tag ke catatan juga bisa', tag(a, 'c1') == ['#dapur'])
    tarik(a, 'c0', '#kerja')
    a.mouse.up()
    diam(a)
    cek('satu catatan banyak tag', tag(a, 'c0') == ['#dapur', '#kerja'])
    a.click('#kabar button')
    diam(a)
    cek('bisa diurungkan, tagnya masih di peta', tag(a, 'c0') == ['#dapur'] and simpul(a, '#kerja').count() == 1)
    tarik(a, 'c2', 'c3')
    a.mouse.up()
    diam(a)
    cek(
        'catatan ke catatan tidak melakukan apa-apa',
        not tag(a, 'c2') and not tag(a, 'c3') and a.locator('.peta-gambar line[data-a=c2]').count() == 0,
    )
    tarik(a, 'ck', '#kerja')
    a.mouse.up()
    diam(a)
    cek('catatan terkunci bisa bertag, isinya utuh', tag(a, 'ck') == ['#kerja'] and isi(a)['ck']['kunci']['d'] == 'x')

    x, y = tengah(a, 'c0')
    a.mouse.click(x, y)
    cek(
        'panel catatan menampilkan tagnya',
        a.locator('.peta-panel .tag-chip').count() == 1 and 'Resep rendang' in a.inner_text('.peta-panel'),
        a.inner_text('.peta-panel'),
    )
    rapi(a, 'laptop')
    a.get_by_role('button', name='Pilih tag').click()
    a.fill('dialog .tag-baru input', 'Lebaran')
    a.keyboard.press('Enter')
    a.wait_for_selector('dialog .tag-chip:has-text("#lebaran")')
    a.get_by_role('button', name='#kerja', exact=True).click()
    a.wait_for_timeout(100)
    a.keyboard.press('Escape')
    diam(a)
    cek('memilih tag tanpa menarik', tag(a, 'c0') == ['#dapur', '#kerja', '#lebaran'], tag(a, 'c0'))
    a.get_by_role('button', name='Lepas tag lebaran').click()
    diam(a)
    cek('melepas dari panel', tag(a, 'c0') == ['#dapur', '#kerja'])
    a.keyboard.press('Escape')
    simpul(a, '#dapur').focus()
    a.keyboard.press('Enter')
    cek('papan ketik: tag terpilih', '2 catatan' in a.inner_text('.peta-panel'))
    a.get_by_role('button', name='Ganti nama').click()
    a.fill('dialog input', 'masak')
    a.keyboard.press('Enter')
    diam(a)
    cek(
        'ganti nama berlaku di semua catatannya',
        tag(a, 'c0') == ['#kerja', '#masak'] and tag(a, 'c1') == ['#masak'] and simpul(a, '#dapur').count() == 0,
        [tag(a, 'c0'), tag(a, 'c1')],
    )
    a.fill('#peta input[type=search]', 'rapat')
    diam(a)
    cek(
        'pencarian menyaring catatan, tagnya tetap',
        simpul(a, 'c2').count() == 1 and simpul(a, 'c0').count() == 0 and simpul(a, '#masak').count() == 1,
    )
    a.fill('#peta input[type=search]', '')
    diam(a)

    sinkron(a, hp)
    peta(hp)
    cek(
        'tag sampai ke HP',
        hp.locator('.peta-gambar line[data-a]').count() == a.locator('.peta-gambar line[data-a]').count() == 4,
        hp.locator('.peta-gambar line[data-a]').count(),
    )
    hp.context.set_offline(True)
    a.context.set_offline(True)
    tarik_jari(hp, 'c1', '#kerja')
    diam(hp)
    cek('ditarik dengan jari', tag(hp, 'c1') == ['#kerja', '#masak'], tag(hp, 'c1'))
    a.evaluate(
        "import('/js/tag.js').then(async m=>{await m.pasangTag('c1','pasar');await m.pasangTag('c1','masak',false)})"
    )
    hp.context.set_offline(False)
    a.context.set_offline(False)
    sinkron(a, hp, a)
    cek(
        'diubah bersamaan di dua perangkat: digabung',
        tag(a, 'c1') == tag(hp, 'c1') == ['#kerja', '#pasar'],
        [tag(a, 'c1'), tag(hp, 'c1')],
    )
    diam(hp)
    x, y = tengah(hp, 'c1')
    hp.touchscreen.tap(x, y)
    hp.wait_for_selector('.peta-panel:visible')
    rapi(hp, 'hp')
    hp.set_viewport_size({'width': 390, 'height': 800})
    hp.get_by_role('link', name='Buka catatan').click()
    hp.wait_for_selector('#editor:visible')
    cek('dari catatan kembali ke peta', hp.inner_text('#kembali') == 'Peta tag')
    hp.click('#kembali')
    hp.wait_for_selector('.simpul')
    cek('petanya tampil lagi', hp.locator('.simpul').count() > 5)
    a.evaluate("location.hash='#/catatan'")
    a.fill('#cari', '#masak')
    a.wait_for_timeout(300)
    cek(
        'tag bisa dicari di daftar',
        a.locator('#butir .butir').count() == 1 and '#masak' in a.inner_text('#butir .butir'),
        a.locator('#butir .butir').count(),
    )
    a.fill('#cari', '')
    buka(a, 'c3')
    a.click('#lain')
    a.get_by_role('button', name='Tag', exact=True).click()
    a.locator('dialog .tag-chip', has_text='#pasar').click()
    a.wait_for_timeout(200)
    cek('memasang tag dari menu catatan', tag(a, 'c3') == ['#pasar'])
    a.keyboard.press('Escape')
    akhir(a)
    a.keyboard.type(' tambahan')
    a.wait_for_timeout(900)
    cek('menulis sesudahnya tidak menghapus tag', tag(a, 'c3') == ['#pasar'] and 'tambahan' in isi(a)['c3']['teks'])
    peta(a)
    x, y = tengah(a, '#kerja')
    a.mouse.click(x, y)
    a.get_by_role('button', name='Hapus tag').click()
    a.locator('dialog .utama').click()
    diam(a)
    cek(
        'hapus tag tidak menghapus catatan',
        not any('#kerja' in i.get('tag', {}) for i in isi(a).values()) and 'c0' in isi(a),
    )
    a.click('#kabar button')
    diam(a)
    cek('hapus tag bisa diurungkan', '#kerja' in tag(a, 'c0') and '#kerja' in tag(a, 'c1'))

    # peta besar
    a.evaluate(
        "import('/js/simpan.js').then(s=>Promise.all(Array.from({length:600},(_,i)=>s.tulis('b'+i,'catatan',{teks:'Catatan nomor '+i,dibuat:100+i,diubah:100+i,...(i<300&&{tag:{['#t'+i%12]:1}})}))))"
    )
    a.wait_for_timeout(300)
    ms = a.evaluate(
        "import('/js/peta.js').then(m=>{const t=performance.now();m.gambarPeta();return performance.now()-t})"
    )
    diam(a)
    cek(
        '600 catatan: cepat dan dibatasi',
        ms < 1500 and a.locator('.simpul').count() < 260 and 'tidak ditampilkan' in a.inner_text('.peta-ket'),
        [ms, a.locator('.simpul').count()],
    )
    print('      ', round(ms), 'ms')
    if FOTO:
        a.screenshot(path=f'{FOTO}/peta-besar.png')
    cek('tidak ada galat', not a.galat and not hp.galat, [a.galat, hp.galat])

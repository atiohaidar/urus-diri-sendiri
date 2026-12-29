from alat import *
import urllib.request, json

email = f'uji{uuid.uuid4().hex[:8]}@uji.test'
with browser() as b:
    lap = perangkat(b)
    masuk(lap, email, 'daftar')
    hp = perangkat(b, hp=True)
    masuk(hp, email)
    sapaan = [v for v in isi(hp).values() if v.get('teks', '').startswith('Contoh catatan')]
    cek('sapaan tidak dobel di perangkat kedua', len(sapaan) == 1, len(sapaan))
    A = 'cA' + uuid.uuid4().hex[:6]
    T = lambda g, i=A: isi(g).get(i, {}).get('teks')
    tulis(lap, A, 'catatan', {'teks': 'Rapat\nsatu\ndua\ntiga', 'dibuat': 1, 'diubah': 1})
    sinkron(lap, hp)
    cek('sampai di HP', T(hp) == 'Rapat\nsatu\ndua\ntiga', T(hp))

    # dua-duanya offline, dua-duanya menulis
    buka(lap, A)
    buka(hp, A)
    lap.context.set_offline(True)
    hp.context.set_offline(True)
    akhir(lap)
    lap.keyboard.type(' dari laptop')
    hp.evaluate(
        "()=>{const e=document.querySelector('#editor');e.focus();const s=getSelection();s.collapse(e.children[1],1)}"
    )
    hp.keyboard.type(' dari hp')
    lap.wait_for_timeout(400)
    hp.wait_for_timeout(200)
    hp.context.set_offline(False)
    sinkron(hp)
    lap.context.set_offline(False)
    sinkron(lap, hp)
    harap = 'Rapat\nsatu dari hp\ndua\ntiga dari laptop'
    cek('offline di dua tempat digabung', T(lap) == T(hp) == harap, [T(lap), T(hp)])
    cek(
        'layar yang terbuka ikut berubah',
        layar(lap) == layar(hp) == ['p:' + x for x in harap.split('\n')],
        [layar(lap), layar(hp)],
    )
    lap.keyboard.type('!')
    cek('kursor tetap di tempat', layar(lap)[-1] == 'p:tiga dari laptop!', layar(lap))
    sinkron(lap, hp)

    # mengetik bersamaan di catatan yang sama, sinkron jalan terus
    for i in range(12):
        lap.keyboard.type(f' L{i}')
        hp.keyboard.type(f' H{i}')
        for g in (lap, hp):
            g.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
        lap.wait_for_timeout(130)
    sinkron(lap, hp, lap, hp)
    t = T(lap)
    kata = t.split()
    cek(
        'ketik bersamaan: tidak ada yang hilang atau dobel',
        t == T(hp) and all(kata.count(f'{x}{i}') == 1 for x in 'LH' for i in range(12)),
        [t, T(hp)],
    )

    # kalimat yang sama diganti berbeda
    B = 'cB' + A
    tulis(lap, B, 'catatan', {'teks': 'jam lima', 'dibuat': 1, 'diubah': 1})
    sinkron(lap, hp)
    tulis(lap, B, 'catatan', {'teks': 'jam enam', 'dibuat': 1, 'diubah': 2})
    tulis(hp, B, 'catatan', {'teks': 'jam tujuh', 'dibuat': 1, 'diubah': 3})
    sinkron(lap, hp, lap)
    cek(
        'bentrok kata: dua-duanya disimpan',
        T(lap, B) == T(hp, B) and 'enam' in T(lap, B) and 'tujuh' in T(lap, B),
        T(lap, B),
    )

    # hapus lawan sunting, dan jam perangkat yang ngawur
    lap.evaluate("i=>import('/js/simpan.js').then(m=>m.hapus([i]))", B)
    tulis(hp, B, 'catatan', {'teks': 'masih ditulis', 'dibuat': 1, 'diubah': 4})
    sinkron(lap, hp, lap)
    cek('dihapus di sini, ditulis di sana: tetap ada', T(lap, B) == T(hp, B) == 'masih ditulis', [T(lap, B), T(hp, B)])
    lap.evaluate("i=>import('/js/simpan.js').then(m=>m.hapus([i]))", B)
    sinkron(lap, hp)
    cek('hapus sampai ke perangkat lain', T(hp, B) is None, T(hp, B))
    hp.evaluate('()=>{const n=Date.now;Date.now=()=>n()-3600e3}')
    tulis(hp, 'cJ' + A, 'catatan', {'teks': 'jam telat', 'dibuat': 1, 'diubah': 1})
    sinkron(hp, lap)
    cek('HP yang jamnya telat sejam tetap terkirim', T(lap, 'cJ' + A) == 'jam telat')

    # jawaban server hilang di jalan
    lap.evaluate(
        "()=>{const f=fetch;let sekali=1;window.fetch=async(u,o)=>{const r=await f(u,o);if(sekali&&o?.method==='POST'&&String(u).includes('sinkron')){sekali=0;throw new TypeError('putus')}return r}}"
    )
    buka(lap, A)
    akhir(lap)
    lap.keyboard.type(' PUTUS')
    lap.wait_for_timeout(1100)
    lap.keyboard.type(' LANJUT')
    sinkron(lap, hp)
    cek(
        'koneksi putus setelah terkirim: tidak dobel',
        T(hp).split().count('PUTUS') == 1 and T(hp).endswith('PUTUS LANJUT'),
        T(hp),
    )

    # dua tab di perangkat yang sama
    tab = lap.context.new_page()
    tab.goto(URL)
    tab.wait_for_selector('.butir', state='attached')
    buka(tab, A)
    akhir(tab)
    tab.keyboard.type(' TAB2')
    tab.wait_for_timeout(500)
    cek('tab lain ikut berubah', layar(lap)[-1].endswith('TAB2'), layar(lap))
    lap.bring_to_front()
    akhir(lap)
    lap.keyboard.type(' TAB1')
    lap.wait_for_timeout(500)
    cek('dua tab tidak saling menimpa', T(tab).endswith('TAB2 TAB1'), T(tab))
    tab.close()

    # foto sampai
    lap.click('#baru')
    lap.keyboard.type('Foto')
    lap.set_input_files('#pilih-foto', 'public/ikon-512.png')
    lap.wait_for_selector('#editor img[src^=blob]')
    lap.wait_for_timeout(400)
    sinkron(lap, hp)
    F = next(i for i, v in isi(hp).items() if v.get('teks', '').startswith('Foto'))
    buka(hp, F)
    hp.wait_for_selector('#editor img[src^=blob]')
    cek(
        'foto terlihat di HP',
        hp.evaluate(
            "document.querySelector('#editor img').decode().then(()=>document.querySelector('#editor img').naturalWidth)"
        )
        == 512,
    )

    # keluar lalu masuk lagi (di versi lama, simpanan perangkat jadi kosong)
    n = len(isi(lap))
    lap.evaluate("import('/js/sinkron.js').then(m=>m.keluar())")
    cek('keluar membersihkan perangkat', len(isi(lap)) == 0)
    lap.reload()
    lap.wait_for_selector('.butir, .hampa-teks', state='attached')
    masuk(lap, email)
    sinkron(lap)
    lap.reload()
    lap.wait_for_selector('.butir', state='attached')
    cek('masuk lagi: semua kembali dan tersimpan di perangkat', len(isi(lap)) == n, [n, len(isi(lap))])

    # akun lain
    lain = perangkat(b)
    masuk(lain, 'lain' + email, 'daftar')
    tulis(lain, A, 'catatan', {'teks': 'punya orang lain', 'dibuat': 1, 'diubah': 1})
    sinkron(lain, hp, lap)
    cek('akun lain tidak bisa menimpa', T(lain) == 'punya orang lain' and T(lap) == T(hp) != T(lain), [T(lap), T(lain)])
    kue = lap.context.cookies(URL + '/api')
    lap.evaluate("fetch('/api/keluar',{method:'POST'})")
    lap.wait_for_timeout(200)
    k = next(c for c in kue if c['name'] == 'sesi')
    akun = lap.evaluate("import('/js/simpan.js').then(m=>m.meta.akun.id)")
    try:
        st = urllib.request.urlopen(
            urllib.request.Request(
                URL + '/api/sinkron?sejak=0', headers={'cookie': 'sesi=' + k['value'], 'x-akun': akun}
            )
        ).status
    except urllib.error.HTTPError as e:
        st = e.code
    cek('token mati setelah keluar', st == 401, st)
    tulis(lap, 'cS' + A, 'catatan', {'teks': 'sesi habis', 'dibuat': 1, 'diubah': 1})
    lap.wait_for_timeout(1500)
    cek(
        'sesi habis: catatan aman, diminta masuk',
        'Perlu masuk lagi' in lap.inner_text('#status') and T(lap, 'cS' + A) == 'sesi habis',
        lap.inner_text('#status'),
    )
    masuk(lap, email)
    sinkron(lap, hp)
    cek('setelah masuk lagi, terkirim', T(hp, 'cS' + A) == 'sesi habis')
    for g in (lap, hp, lain):
        cek('tanpa galat', not g.galat, g.galat)

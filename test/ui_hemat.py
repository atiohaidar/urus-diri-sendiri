"""Hemat kuota tanpa mengorbankan sinkron: kapan server dihubungi, dan kapan tidak."""

from alat import *

email = f'hemat{uuid.uuid4().hex[:8]}@uji.test'
SEMBUNYI = """ya=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>ya});
  document.dispatchEvent(new Event('visibilitychange'))}"""
with browser() as b:
    lap = perangkat(b)
    masuk(lap, email, 'daftar')
    hp = perangkat(b, hp=True)
    masuk(hp, email)
    sinkron(lap, hp)
    lewat = []
    lap.on('request', lambda r: lewat.append((r.method, r.url.split('/api/')[1])) if '/api/' in r.url else None)
    T = lambda g, i: isi(g).get(i, {}).get('teks')
    A = 'cA' + uuid.uuid4().hex[:6]

    lap.wait_for_timeout(500)
    lap.evaluate('()=>{const n=Date.now;Date.now=()=>n()+20e3}')  # sudah lama sejak kiriman terakhir
    lewat.clear()
    tulis(lap, A, 'catatan', {'teks': 'satu', 'dibuat': 1, 'diubah': 1})
    lap.wait_for_timeout(1500)
    cek('perubahan pertama langsung terkirim, tanpa mengunduh balik', [m for m, _ in lewat] == ['POST'], lewat)
    lewat.clear()
    for i in range(5):
        tulis(lap, A, 'catatan', {'teks': f'satu {i}', 'dibuat': 1, 'diubah': 1})
        lap.wait_for_timeout(900)
    cek('yang berikutnya dikumpulkan', not lewat, lewat)
    lap.evaluate(SEMBUNYI, True)
    lap.wait_for_timeout(800)
    cek('ditinggal: yang tersisa langsung terkirim', [m for m, _ in lewat] == ['POST'], lewat)
    lewat.clear()
    lap.evaluate("import('/js/sinkron.js').then(m=>{m.jadwal();dispatchEvent(new Event('online'))})")
    lap.wait_for_timeout(1000)
    cek('selagi ditinggal: tidak ada permintaan', not lewat, lewat)
    sinkron(hp)
    cek('perangkat lain sudah menerima', T(hp, A) == 'satu 4', T(hp, A))

    # Perangkat lain menulis selagi yang ini ditinggal, lalu dua-duanya menulis.
    B = 'cB' + A
    tulis(hp, B, 'catatan', {'teks': 'dari hp', 'dibuat': 1, 'diubah': 1})
    sinkron(hp)
    lap.evaluate("dispatchEvent(new Event('blur'))")
    tulis(lap, 'cC' + A, 'catatan', {'teks': 'dari laptop', 'dibuat': 1, 'diubah': 1})
    lap.evaluate(SEMBUNYI, False)
    lap.wait_for_timeout(1500)
    cek('mengirim sekaligus tahu ada tulisan dari perangkat lain', T(lap, B) == 'dari hp', T(lap, B))

    # Foto yang tidak akan diterima server tidak boleh dikirim terus atau menahan catatan.
    lap.evaluate(
        "import('/js/simpan.js').then(m=>m.simpanFoto('gbesar',new Blob([new Uint8Array(700000)],{type:'image/webp'}),true))"
    )
    lewat.clear()
    tulis(lap, 'cD' + A, 'catatan', {'teks': 'sesudah foto', 'dibuat': 1, 'diubah': 1})
    lap.evaluate("dispatchEvent(new Event('blur'))")
    lap.wait_for_timeout(1500)
    sinkron(hp)
    cek(
        'foto terlalu besar tidak dikirim dan tidak menahan catatan',
        T(hp, 'cD' + A) == 'sesudah foto' and not [x for x in lewat if 'foto' in x[1]],
        lewat,
    )

    # Server dikembalikan ke versi yang belum mengenal kiriman padat.
    hp.context.route(
        '**/api/sinkron',
        lambda r: (
            r.fulfill(status=400, json={'galat': 'Kiriman tidak terbaca.'})
            if r.request.headers.get('x-padat')
            else r.continue_()
        ),
    )
    panjang = 'panjang ' * 500
    tulis(hp, 'cE' + A, 'catatan', {'teks': panjang, 'dibuat': 1, 'diubah': 1})
    sinkron(hp)
    lap.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
    lap.wait_for_timeout(1000)
    cek('server versi lama: dikirim ulang tanpa dipadatkan', T(lap, 'cE' + A) == panjang)
    for g in (lap, hp):
        cek('tanpa galat', not g.galat, g.galat)

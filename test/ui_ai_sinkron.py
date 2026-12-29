"""AI bertemu sinkronisasi: dua perangkat, satu akun uji lokal, penyedia tiruan. Tulisan tidak boleh tertimpa, hilang, atau dobel."""

from alat import *
import alat, json, tiruan_ai as t


def nyalakan(g):
    g.evaluate("import('/js/ai-atur.js').then(m=>m.bukaAturAi())")
    g.wait_for_selector('#ai-kunci')
    g.fill('#ai-kunci', t.KUNCI)
    g.click('dialog form .utama')
    tunggu(g, "import('/js/ai-atur.js').then(m=>m.aiNyala())")
    g.wait_for_timeout(100)
    g.keyboard.press('Escape')


def catatan(g, id, teks, **o):
    k = int(time.time() * 1000)
    tulis(g, id, 'catatan', {'teks': teks, 'dibuat': k, 'diubah': k, **o})


def ubah(g, id, f, **o):
    v = isi(g)[id]
    tulis(g, id, 'catatan', {**v, 'teks': f(v['teks']), 'diubah': int(time.time() * 1000), **o})


def rapikan(g, id):
    buka(g, id)
    g.click('#lain')
    g.get_by_role('button', name='Rapikan tulisan').click()


def hasil(g):
    g.wait_for_selector('dialog .dua-pilihan')


def ganti(g):
    g.locator('dialog .utama').click()
    g.wait_for_timeout(500)


def urungkan(g):
    g.click('#kabar button')
    g.wait_for_timeout(500)


def tanya(g, s, tunggu_selesai=True):
    g.evaluate("location.hash='#/tanya'")
    g.wait_for_selector('#ob-teks:visible')
    g.fill('#ob-teks', s)
    g.click('#ob-kirim')
    if tunggu_selesai:
        selesai(g)


selesai = lambda g: tunggu(g, "document.querySelector('#ob-kirim').textContent==='Kirim'", 15)
teks = lambda g, id: isi(g)[id]['teks']


def sama(nama, a, c, id, harap):
    for _ in range(3):
        sinkron(a, c)
    x, y = teks(a, id), teks(c, id)
    cek(nama, x == y and harap(x), [x, y])


kali = lambda s, k: s.split().count(k)
with sync_playwright() as p:
    b = p.chromium.launch(args=t.nyalakan())
    email = f'uji-{uuid.uuid4().hex[:8]}@uji.test'
    a = perangkat(b, hp=True, ignore_https_errors=True)
    masuk(a, email, 'daftar')
    c = perangkat(b, ignore_https_errors=True)
    masuk(c, email)
    nyalakan(a)
    # ---------- rapikan sementara catatannya berubah ----------
    catatan(a, 's1', 'Belanja\nbeli susu bsk\ntelur')
    sinkron(a, c)
    rapikan(a, 's1')
    hasil(a)
    ubah(c, 's1', lambda x: x + '\nBARU1')
    sinkron(c, a)
    ganti(a)
    cek(
        'berubah di perangkat lain sebelum diganti: tidak ditimpa',
        'BARU1' in teks(a, 's1') and 'berubah selagi' in a.inner_text('#kabar'),
        teks(a, 's1'),
    )
    a.keyboard.press('Escape')
    ubah(c, 's1', lambda x: x + '\nLAMBAT')
    sinkron(c, a)
    rapikan(a, 's1')
    a.wait_for_timeout(200)
    ubah(c, 's1', lambda x: x + '\nBARU2')
    sinkron(c, a)
    hasil(a)
    ganti(a)
    sama('berubah selagi AI menjawab: tidak ditimpa', a, c, 's1', lambda x: kali(x, 'BARU1') == kali(x, 'BARU2') == 1)
    # perubahan dari luar tiba persis di sela-sela tombol ditekan dan hasil dipasang
    catatan(a, 's2', 'Rapat\ndatang bsk\nbawa laptop')
    sinkron(a, c)
    rapikan(a, 's2')
    hasil(a)
    a.evaluate(
        """async()=>{const s=await import('/js/simpan.js'),i=s.semua.get('s2').isi;document.querySelector('dialog .utama').click();await s.tulis('s2','catatan',{...i,teks:i.teks+'\\nSELIP',diubah:Date.now()})}"""
    )
    a.wait_for_timeout(700)
    sama('perubahan yang tiba tepat saat diganti tidak hilang', a, c, 's2', lambda x: kali(x, 'SELIP') == 1)
    # hasil dipasang offline, perangkat lain menulis baris lain
    catatan(a, 's3', 'Rencana\npergi bsk\nbawa jaket\nbeli tiket')
    sinkron(a, c)
    rapikan(a, 's3')
    hasil(a)
    a.context.set_offline(True)
    ubah(c, 's3', lambda x: x.replace('jaket', 'jaket DARIC') + '\nBARISC')
    sinkron(c)
    ganti(a)
    cek('bisa diganti saat offline', 'besok' in teks(a, 's3'))
    a.context.set_offline(False)
    a.wait_for_timeout(300)
    sama(
        'tersambung lagi: hasil rapikan dan tulisan perangkat lain sama-sama ada',
        a,
        c,
        's3',
        lambda x: 'besok' in x and 'bsk' not in x and kali(x, 'DARIC') == kali(x, 'BARISC') == 1,
    )
    # urungkan sesudah tulisan perangkat lain masuk
    catatan(a, 's4', 'Rencana\npergi bsk\nbawa jaket')
    sinkron(a, c)
    rapikan(a, 's4')
    hasil(a)
    ganti(a)
    sinkron(a, c)
    ubah(c, 's4', lambda x: x + '\nSESUDAH')
    sinkron(c, a)
    a.wait_for_timeout(200)
    urungkan(a)
    sama(
        'urungkan tidak menghapus tulisan yang baru datang',
        a,
        c,
        's4',
        lambda x: 'bsk' in x and kali(x, 'SESUDAH') == 1,
    )
    catatan(a, 's5', 'Rencana\npergi bsk\nbawa jaket')
    sinkron(a, c)
    rapikan(a, 's5')
    hasil(a)
    ganti(a)
    sinkron(a, c)
    ubah(c, 's5', lambda x: x + '\nSESUDAH')
    sinkron(c, a)
    a.wait_for_timeout(200)
    a.click('#editor > div:nth-child(2)')
    a.keyboard.press('Control+z')
    a.wait_for_timeout(500)
    sama('Ctrl+Z juga tidak', a, c, 's5', lambda x: 'bsk' in x and kali(x, 'SESUDAH') == 1)
    a.keyboard.press('Control+y')
    a.wait_for_timeout(500)
    sama('ulangi lagi: tetap utuh', a, c, 's5', lambda x: 'besok' in x and kali(x, 'SESUDAH') == 1)
    # offline: ganti, urungkan, lalu tersambung
    catatan(a, 's6', 'Rencana\npergi bsk\nbawa jaket')
    sinkron(a, c)
    rapikan(a, 's6')
    hasil(a)
    a.context.set_offline(True)
    ganti(a)
    urungkan(a)
    cek('diurungkan saat offline', teks(a, 's6') == 'Rencana\npergi bsk\nbawa jaket', teks(a, 's6'))
    ubah(c, 's6', lambda x: x + '\nDARIC')
    sinkron(c)
    a.context.set_offline(False)
    a.wait_for_timeout(300)
    sama(
        'tersambung lagi: kembali seperti semula ditambah tulisan perangkat lain',
        a,
        c,
        's6',
        lambda x: x == 'Rencana\npergi bsk\nbawa jaket\nDARIC',
    )
    # ---------- jawaban jadi catatan ----------
    tanya(a, 'unta')
    a.context.set_offline(True)
    n = len(isi(a))
    a.evaluate(
        "()=>{const t=[...document.querySelectorAll('.ob-jawab button')].find(x=>x.textContent==='Jadikan catatan');t.click();t.click();t.dispatchEvent(new MouseEvent('click',{bubbles:true}))}"
    )
    a.wait_for_timeout(400)
    cek('disimpan offline dan ditekan berkali-kali: tetap satu', len(isi(a)) == n + 1, len(isi(a)) - n)
    a.context.set_offline(False)
    a.wait_for_timeout(300)
    [sinkron(a, c) for _ in range(2)]
    cek(
        'sampai di perangkat lain, juga satu', sum(v.get('teks', '').startswith('unta\n') for v in isi(c).values()) == 1
    )
    # ---------- dikunci, dibuang, atau ditandai dari perangkat lain ----------
    for cara, lebih in (
        ('dikunci', {'kunci': {'a': 1}}),
        ('dibuang', {'buang': int(time.time() * 1000)}),
        ('ditandai', {'tanpaAi': 1}),
    ):
        id = 'p-' + cara
        kata = 'kelinci' + cara
        catatan(a, id, f'Liburan {kata}\nke gua')
        sinkron(a, c)
        tanya(a, kata)
        cek(cara + ': sebelumnya terbaca', a.locator('.ob-sumber').count() == 1, a.inner_text('#ob-butir'))
        ubah(c, id, lambda x: x, **lebih)
        sinkron(c, a)
        a.wait_for_timeout(200)
        cek(
            cara + ' dari perangkat lain: obrolan dibersihkan',
            'Pantai' not in a.inner_text('#tanya') and 'dibersihkan' in a.inner_text('#tanya'),
            a.inner_text('#tanya'),
        )
        t.catat.clear()
        tanya(a, kata)
        cek(cara + ': tidak terkirim lagi', 'ke gua' not in json.dumps([d for _, _, d in t.catat]))
    # tepat saat jawabannya masih mengalir
    catatan(a, 'p-tengah', 'Liburan kelincitengah\nke gua')
    sinkron(a, c)
    tanya(a, 'kelincitengah')
    tanya(a, 'panjang', False)
    a.wait_for_timeout(500)
    ubah(c, 'p-tengah', lambda x: x, tanpaAi=1)
    sinkron(c, a)
    a.wait_for_timeout(300)
    cek(
        'ditandai selagi menjawab: dihentikan dan dibersihkan',
        a.locator('.ob-jawab').count() == 0 and a.inner_text('#ob-kirim') == 'Kirim',
        a.inner_text('#tanya')[:200],
    )
    # rapikan berjalan, lalu catatannya ditandai atau dibuang di perangkat lain
    for cara, lebih in (('ditandai', {'tanpaAi': 1}), ('dibuang', {'buang': int(time.time() * 1000)})):
        id = 'q-' + cara
        catatan(a, id, 'Belanja\nbeli susu bsk')
        sinkron(a, c)
        rapikan(a, id)
        hasil(a)
        ubah(c, id, lambda x: x, **lebih)
        sinkron(c, a)
        a.wait_for_timeout(200)
        ganti(a)
        [sinkron(a, c) for _ in range(2)]
        cek(
            cara + ' selagi menunggu tombol: tidak diganti',
            'bsk' in teks(a, id) and all(k in isi(a)[id] for k in lebih),
            isi(a)[id],
        )
        a.keyboard.press('Escape')
    # ---------- tanda "Jangan dibaca AI" ----------
    catatan(a, 'r1', 'Rahasia hati\nsatu')
    tulis(a, 'rf', 'folder', {'nama': 'Pribadi'})
    sinkron(a, c)
    [g.context.set_offline(True) for g in (a, c)]
    ubah(a, 'r1', lambda x: x, tanpaAi=1)
    tulis(a, 'rf', 'folder', {'nama': 'Pribadi', 'tanpaAi': 1})
    ubah(c, 'r1', lambda x: x + '\ndua', folder='rf')
    tulis(c, 'rf', 'folder', {'nama': 'Diari'})
    [g.context.set_offline(False) for g in (a, c)]
    a.wait_for_timeout(300)
    [sinkron(a, c) for _ in range(3)]
    cek(
        'tanda tidak hilang saat digabung',
        all(
            isi(g)['r1'].get('tanpaAi') == 1
            and isi(g)['r1']['teks'].endswith('dua')
            and isi(g)['r1']['folder'] == 'rf'
            and isi(g)['rf'] == {'nama': 'Diari', 'tanpaAi': 1}
            for g in (a, c)
        ),
        [isi(g)['rf'] for g in (a, c)],
    )
    catatan(a, 'r2', 'Isi folder', folder='rf')
    sinkron(a, c)
    a.evaluate("import('/js/catatan.js').then(m=>{m.pilihMap('rf');location.hash='#/catatan'})")
    a.click('#map-lain')
    a.get_by_role('button', name='Hapus folder').click()
    a.locator('dialog .utama').click()
    a.wait_for_timeout(200)
    [sinkron(a, c) for _ in range(2)]
    cek(
        'folder dihapus: tandanya sampai ke perangkat lain lewat catatannya',
        isi(c)['r2'].get('tanpaAi') == 1 and 'rf' not in isi(c),
        isi(c)['r2'],
    )
    # ---------- sinkron berhenti sendiri ----------
    [sinkron(a, c) for _ in range(2)]
    rev = lambda g: g.evaluate(
        "import('/js/simpan.js').then(s=>[...s.semua.values()].map(r=>r.id+r.rev).sort().join())"
    )
    r0 = rev(a)
    [sinkron(a, c) for _ in range(3)]
    a.wait_for_timeout(1000)
    kotor = [g.evaluate("import('/js/simpan.js').then(s=>s.jumlahKotor())") for g in (a, c)]
    cek('sesudah beres tidak ada yang saling menyimpan lagi', rev(a) == r0 == rev(c) and kotor == [0, 0], kotor)
    cek('kedua perangkat sama persis', isi(a) == isi(c))
    # ---------- keluar dan ganti akun selagi menjawab ----------
    k = perangkat(b, ignore_https_errors=True)
    masuk(k, email)
    nyalakan(k)
    k.context.route('**/api/keluar', lambda r: (time.sleep(3), r.continue_()))
    k.evaluate("()=>{import('/js/sinkron.js').then(m=>m.keluar())}")
    k.wait_for_timeout(400)
    cek(
        'keluar saat server lambat: kuncinya langsung terhapus',
        not k.evaluate("import('/js/simpan.js').then(s=>s.bacaMeta('ai'))"),
    )
    k.wait_for_timeout(3500)
    cek('lalu catatannya juga bersih', not any('Rencana' in str(v) for v in isi(k).values()))
    k.context.close()
    tanya(a, 'panjang', False)
    a.wait_for_timeout(400)
    a.evaluate("import('/js/sinkron.js').then(m=>m.keluar())")
    a.wait_for_timeout(300)
    a.goto(URL + '/#/hari')
    a.reload()
    a.wait_for_selector('.butir, .hampa-teks', state='attached')
    a.wait_for_timeout(300)
    d = a.evaluate(
        "async()=>{const s=await import('/js/simpan.js');return [JSON.stringify([...s.semua.values()]),await s.bacaMeta('ai')??null]}"
    )
    cek(
        'keluar selagi menjawab: tidak ada sisa catatan atau kunci',
        'Rahasia' not in d[0] and 'Paragraf' not in d[0] and d[1] is None,
        d,
    )
    nyalakan(a)
    catatan(a, 'z1', 'Liburan kelincitamu\nke bukit')
    tanya(a, 'halo dunia')
    tanya(a, 'lama sekali', False)
    a.wait_for_timeout(200)
    a.evaluate("([e,s])=>import('/js/sinkron.js').then(m=>m.masuk('masuk',e,s,undefined,()=>'pisah'))", [email, SANDI])
    beres(a)
    a.wait_for_timeout(1800)
    cek(
        'masuk ke akun lain selagi menjawab: obrolan tadi tidak tertinggal',
        'halo dunia' not in a.inner_text('#tanya') and 'lama sekali' not in a.inner_text('#tanya'),
        a.inner_text('#tanya')[:300],
    )
    cek(
        'kunci tamu tidak dipakai akun ini',
        a.locator('.bawah [data-ke=tanya]').is_hidden() and 'AI belum menyala' in a.inner_text('#tanya'),
        a.inner_text('#tanya')[:200],
    )
    cek('tidak ada galat JavaScript', not a.galat + c.galat, a.galat + c.galat)
    b.close()
sys.exit(1 if alat.gagal else 0)

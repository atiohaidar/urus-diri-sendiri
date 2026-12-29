"""Skenario sinkron satu per satu di emulator. Pakai: python uji/skenario.py [nama …]. Tanpa nama: semuanya."""

from hp import *

S = {}


def skenario(f):
    S[f.__name__] = f
    return f


def kata(d, k):
    return sum(v.get('teks', '').split().count(k) for v in d.values())


def baru():
    return 'K' + uuid.uuid4().hex[:8]


def titip_teks(t):
    """Kiriman dari aplikasi lain, disimpan dengan satu ketukan."""
    sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '{t}' -n {PAKET}/.Catat")
    hp.ketuk('Simpan')
    for _ in range(40):
        if not any(
            t in sh(f'cat /data/user/0/{PAKET}/no_backup/titipan/{f}')
            for f in hp.berkas('titipan')
            if f.endswith('.json')
        ):
            time.sleep(0.25)
        else:
            return
    raise AssertionError('titipan tidak tersimpan')


def kirim_latar(detik=30):
    """Jalankan sinkron latar sampai titipannya tertanda terkirim."""
    hp.sinkron_latar()
    for _ in range(detik * 2):
        if all(
            '"terkirim":true' in sh(f'cat /data/user/0/{PAKET}/no_backup/titipan/{f}')
            for f in hp.berkas('titipan')
            if f.endswith('.json')
        ):
            return True
        time.sleep(0.5)
    return False


@skenario
def bagikan_lalu_disunting_di_laptop():
    k, e = baru(), baru()
    hp.bunuh()
    titip_teks('Belanja ' + k)
    cek('terkirim tanpa membuka aplikasi', kirim_latar())
    sinkron(lap)
    i = [i for i, v in isi(lap).items() if k in v.get('teks', '')]
    cek('sampai di laptop', len(i) == 1, i)
    v = isi(lap)[i[0]]
    tulis(
        lap,
        i[0],
        'catatan',
        {**v, 'teks': v['teks'].replace('Belanja', 'Belanjaan') + f'\n{e}', 'diubah': v['diubah'] + 5},
    )
    sinkron(lap)
    for f in hp.berkas('tarikan'):
        sh(f'rm /data/user/0/{PAKET}/no_backup/tarikan/{f}')  # latar belum sempat menarik
    hp.buka()
    hp.beres()
    sinkron(lap)
    a, b = hp.isi(), isi(lap)
    cek(
        'tetap satu, dengan suntingan laptop',
        a[i[0]] == b[i[0]] and a[i[0]]['teks'] == f'Belanjaan {k}\n{e}',
        [a[i[0]]['teks'], b[i[0]]['teks']],
    )


@skenario
def bagikan_lalu_dihapus_di_laptop():
    k = baru()
    hp.bunuh()
    titip_teks('Buang ' + k)
    kirim_latar()
    sinkron(lap)
    i = [i for i, v in isi(lap).items() if k in v.get('teks', '')]
    lap.evaluate("i=>import('/js/simpan.js').then(m=>m.hapus(i))", i)
    sinkron(lap)
    for f in hp.berkas('tarikan'):
        sh(f'rm /data/user/0/{PAKET}/no_backup/tarikan/{f}')
    hp.buka()
    hp.beres()
    sinkron(lap)
    cek('tidak hidup lagi', not kata(hp.isi(), k) and not kata(isi(lap), k))


@skenario
def jawaban_hilang_lalu_disunting():
    k, e = baru(), baru()
    hp.bunuh()
    titip_teks('Hilang ' + k)
    jalur.mode = 'hilang'
    hp.sinkron_latar()
    time.sleep(6)
    sinkron(lap)
    i = [i for i, v in isi(lap).items() if k in v.get('teks', '')]
    cek('sampai walau jawabannya hilang', len(i) == 1, i)
    v = isi(lap)[i[0]]
    tulis(lap, i[0], 'catatan', {**v, 'teks': f'Ketemu {k} {e}', 'diubah': v['diubah'] + 5})
    sinkron(lap)
    jalur.mode = 'ok'
    hp.buka()
    hp.beres()
    sinkron(lap)
    a, b = hp.isi()[i[0]], isi(lap)[i[0]]
    cek('tetap satu, dengan suntingan laptop', a == b and a['teks'] == f'Ketemu {k} {e}', [a['teks'], b['teks']])


@skenario
def server_menggantung():
    k = baru()
    jalur.mode = 'gantung'
    t = time.time()
    tulis_hp(k)
    time.sleep(3)
    cek('tulisan aman walau server diam', kata(hp.isi(), k) == 1)
    hp.bunuh()
    jalur.mode = 'ok'
    hp.buka()
    hp.beres()
    sinkron(lap)
    cek('sampai sekali di laptop', kata(isi(lap), k) == 1)


def tulis_hp(k):
    hp.tulis('c' + k, 'catatan', {'teks': f'Dari HP {k}', 'dibuat': 1, 'diubah': 1})


@skenario
def ditutup_paksa_sesudah_menulis():
    ks = [baru() for _ in range(6)]
    for k in ks:
        tulis_hp(k)
        hp.bunuh()
        hp.buka()
    hp.beres()
    sinkron(lap)
    d = isi(lap)
    cek('semua sampai tepat sekali', all(kata(d, k) == 1 for k in ks), [kata(d, k) for k in ks])


@skenario
def ditinggal_saat_offline():
    k = baru()
    hp.pesawat(True)
    time.sleep(2)
    tulis_hp(k)
    hp.tinggal()
    for _ in range(60):
        if hp.berkas('sinkron'):
            break
        time.sleep(0.5)
    cek('paketnya dititipkan ke aplikasi', 'kiriman.json' in hp.berkas('sinkron'), hp.berkas('sinkron'))
    hp.bunuh()
    hp.pesawat(False)
    time.sleep(3)
    hp.sinkron_latar()
    for _ in range(60):
        sinkron(lap)
        if kata(isi(lap), k):
            break
        time.sleep(0.5)
    cek('sampai di laptop tanpa membuka aplikasi', kata(isi(lap), k) == 1)
    hp.buka()
    hp.beres()
    sinkron(lap)
    cek('tidak dobel sesudah dibuka', kata(hp.isi(), k) == 1 and kata(isi(lap), k) == 1)


@skenario
def ditarik_di_belakang_layar():
    k = baru()
    hp.tinggal()
    time.sleep(2)
    hp.bunuh()
    tulis(lap, 'c' + k, 'catatan', {'teks': f'Dari laptop {k}', 'dibuat': 1, 'diubah': 1})
    sinkron(lap)
    hp.sinkron_latar(1)
    for _ in range(60):
        if hp.berkas('tarikan'):
            break
        time.sleep(0.5)
    cek('tarikan tersimpan', bool(hp.berkas('tarikan')))
    hp.pesawat(True)
    hp.buka()
    for _ in range(40):
        if kata(hp.isi(), k):
            break
        time.sleep(0.25)
    cek('sudah ada saat dibuka tanpa internet', kata(hp.isi(), k) == 1)
    hp.pesawat(False)


@skenario
def hapus_lawan_sunting():
    k, e = baru(), baru()
    tulis_hp(k)
    hp.beres()
    sinkron(lap)
    hp.pesawat(True)
    i = 'c' + k
    v = isi(lap)[i]
    lap.evaluate("i=>import('/js/simpan.js').then(m=>m.hapus([i]))", i)
    sinkron(lap)
    hp.tulis(i, 'catatan', {**v, 'teks': v['teks'] + ' ' + e, 'diubah': 9})
    hp.pesawat(False)
    time.sleep(3)
    hp.beres()
    sinkron(lap)
    cek('yang disunting menang', kata(isi(lap), e) == 1 and kata(hp.isi(), e) == 1)


@skenario
def terkunci_dan_foto():
    k = baru()
    kunci = {'g': 'garam', 'p': 'periksa' + k}
    hp.tulis('c' + k, 'catatan', {'teks': 'Rahasia', 'kunci': kunci, 'sandiIsi': k, 'dibuat': 1, 'diubah': 1})
    f = 'g' + k
    hp.js(
        "(f)=>import('/js/simpan.js').then(m=>m.simpanFoto(f,new Blob([new Uint8Array(5000).fill(7)],{type:'image/webp'}),true))",
        f,
    )
    hp.beres()
    sinkron(lap)
    cek('catatan terkunci utuh', isi(lap)['c' + k]['sandiIsi'] == k and isi(lap)['c' + k]['kunci'] == kunci)
    n = lap.evaluate(
        "f=>fetch('/api/foto/'+f,{headers:{'x-akun':0}}).then(()=>import('/js/sinkron.js')).then(m=>m.alamatFoto(f)).then(()=>import('/js/simpan.js')).then(m=>m.bacaFoto(f)).then(b=>(b.blob||b).size).catch(e=>String(e))",
        f,
    )
    cek('foto sampai utuh', n == 5000, n)


@skenario
def jam_hp_salah():
    k, e = baru(), baru()
    tulis_hp(k)
    hp.beres()
    sinkron(lap)
    asli = int(time.time())
    sh('settings put global auto_time 0; date -s @%d' % (asli - 400 * 86400))
    i = 'c' + k
    v = hp.isi()[i]
    hp.tulis(i, 'catatan', {**v, 'teks': v['teks'] + ' ' + e})
    hp.beres()
    sh('date -s @%d' % int(time.time()))
    sinkron(lap)
    cek('jam mundur setahun: suntingan tetap sampai', kata(isi(lap), e) == 1)


@skenario
def sesi_kedaluwarsa_lalu_masuk_lagi():
    k = baru()
    lap.evaluate(
        "([l,s])=>fetch('/api/amankan',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}).catch(()=>{})",
        ['', ''],
    )
    adb_sql("DELETE FROM sesi WHERE akun=(SELECT id FROM akun WHERE email='%s')" % email)
    tulis_hp(k)
    hp.js("import('/js/sinkron.js').then(m=>m.jadwal())")
    for _ in range(40):
        s = hp.js("import('/js/sinkron.js').then(m=>m.status.kode)")
        if s == 'masuk':
            break
        time.sleep(0.5)
    cek('diminta masuk lagi, tulisan tetap ada', s == 'masuk' and kata(hp.isi(), k) == 1, s)
    n = len(jalur.lewat)
    hp.tinggal()
    time.sleep(3)
    hp.sinkron_latar()
    time.sleep(8)
    n1 = len(jalur.lewat)
    time.sleep(8)
    cek('sinkron latar tidak mengulang terus', len(jalur.lewat) == n1 and n1 - n <= 3, [n, n1, len(jalur.lewat)])
    hp.buka()
    hp.masuk(email)
    masuk(lap, email)
    sinkron(lap)
    cek('terkirim sesudah masuk lagi', kata(isi(lap), k) == 1)


@skenario
def berhenti_sendiri():
    hp.beres()
    hp.tinggal()
    time.sleep(12)
    n = len(jalur.lewat)
    time.sleep(20)
    cek('tidak ada permintaan selagi ditinggal', len(jalur.lewat) == n, [x[1:] for x in jalur.lewat[n:]][:6])
    hp.buka()


@skenario
def notifikasi_dan_tombol_kembali():
    kini = lambda: hp.js('[location.hash,document.body.dataset.layar]')
    sh(f'am start -n {PAKET}/.Layar --es buka cekin')
    time.sleep(1.5)
    cek('notifikasi cerita membuka pertanyaannya', hp.js("!!document.querySelector('.overall')"), kini())
    k = 'c' + baru()
    hp.tulis(k, 'catatan', {'teks': 'Tujuan', 'dibuat': 1, 'diubah': 1})
    hp.js("location.hash='#/catatan'")
    time.sleep(0.5)
    hp.js("i=>{location.hash='#/catatan/'+i}", k)
    time.sleep(0.5)
    sh('input keyevent BACK')
    time.sleep(1)
    cek('tombol kembali: dari catatan ke daftar', kini()[1] == 'daftar', kini())
    hp.js("document.body.appendChild(document.createElement('dialog')).showModal()")
    sh('input keyevent BACK')
    time.sleep(1)
    cek(
        'tombol kembali: menutup dialog dulu',
        not hp.js("!!document.querySelector('dialog[open]')") and kini()[1] == 'daftar',
        kini(),
    )


@skenario
def kamera_langsung():
    sh(f'am start -n {PAKET}/.Layar --es buka hari')
    time.sleep(1)
    hp.js("document.querySelector('#ke-kolam').click()")
    time.sleep(0.6)
    hp.js("document.querySelector('#ct-potret').click()")
    time.sleep(4)
    f = sh('dumpsys window | grep mCurrentFocus')
    cek(
        'tombol kamera langsung membuka kamera',
        'camera' in f.lower() and 'chooser' not in f.lower() and 'resolver' not in f.lower(),
        f,
    )

    def deskripsi(*nama):
        for _ in range(8):
            for n in nama:
                m = re.search(rf'content-desc="{n}"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', hp.pohon(), re.I)
                if m:
                    x, y, X, Y = map(int, m.groups())
                    sh(f'input tap {(x + X) // 2} {(y + Y) // 2}')
                    return True
            hp.ketuk_kalau('Next', 'While using the app', 'Got it')

    deskripsi('Shutter', 'Take photo')
    time.sleep(3)
    deskripsi('Done')
    time.sleep(3)
    cek(
        'fotonya masuk ke Kolam ide',
        hp.js("document.querySelectorAll('#ct-lampir img').length") == 1,
        sh('dumpsys window | grep mCurrentFocus'),
    )


@skenario
def ganti_akun():
    global email
    k, k2 = baru(), baru()
    tulis_hp(k)
    hp.beres()
    sinkron(lap)
    hp.js("import('/js/sinkron.js').then(m=>m.keluar())")
    time.sleep(3)
    cek(
        'bekas akun lama bersih',
        not kata(hp.isi(), k)
        and not hp.berkas('tarikan')
        and not hp.berkas('sinkron')
        and 'akun' not in sh(f'cat /data/user/0/{PAKET}/shared_prefs/sinkron.xml'),
        [hp.berkas('tarikan'), hp.berkas('sinkron')],
    )
    lain = f'lain{uuid.uuid4().hex[:8]}@uji.test'
    hp.masuk(lain, 'daftar')
    tulis_hp(k2)
    hp.beres()
    hp.tinggal()
    time.sleep(2)
    hp.sinkron_latar(1)
    time.sleep(5)
    hp.buka()
    hp.beres()
    sinkron(lap)
    cek('dua akun tidak tercampur', not kata(hp.isi(), k) and not kata(isi(lap), k2) and kata(isi(lap), k) == 1)
    hp.js("import('/js/sinkron.js').then(m=>m.keluar())")
    time.sleep(2)
    hp.masuk(email)


if __name__ == '__main__':
    jalur = Perantara()
    hp = HP()
    with browser() as b:
        adb_sql('DELETE FROM percobaan')
        hp.pesawat(False)
        sh('date -s @%d' % int(time.time()))
        sh(f'pm clear {PAKET}')
        hp.buka()
        email = f'hp{uuid.uuid4().hex[:8]}@uji.test'
        hp.masuk(email, 'daftar')
        lap = perangkat(b)
        masuk(lap, email)
        for nama in sys.argv[1:] or S:
            t = time.time()
            print('--', nama, flush=True)
            try:
                S[nama]()
            except Exception as e:
                cek(nama + ' jalan sampai akhir', False, str(e)[:300])
            print(f'   {time.time() - t:.0f} detik', flush=True)
            jalur.mode = 'ok'
            hp.pesawat(False)
            try:
                hp.js('1')
            except Exception:
                hp.buka()

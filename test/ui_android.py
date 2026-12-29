"""Sisi web aplikasi Android (public/js/android.js) dengan jembatan tiruan, jadi tidak butuh emulator.
Tiruannya meniru android/app/.../Sinkron.kt dan Titipan.kt; yang asli diuji di emulator lewat android/uji/.
Pakai: python test/ui_android.py [benih] [detik]. Skenario tetap dulu, lalu kekacauan acak yang bisa diulang dengan benih yang sama."""

from alat import *
import collections, json, random, urllib.error, urllib.request

benih = int(sys.argv[1]) if len(sys.argv) > 1 else 1
lama = int(sys.argv[2]) if len(sys.argv) > 2 else 40
R = random.Random(benih)
hitung = collections.Counter()


class Putus(Exception):
    pass


class Perlu(Exception):
    pass


class Aplikasi:
    """Bagian Kotlin-nya: titipan, paket, dan tarikan bertahan walau layarnya mati."""

    def __init__(self, b):
        (
            self.titipan,
            self.tarikan,
            self.kiriman,
            self.k,
            self.kue,
            self.centang,
            self.n,
            self.mode,
            self.lapor,
            self.teks_suara,
        ) = {}, [], None, {}, '', [], 0, 'ok', collections.Counter(), ''
        self.jawaban = []
        self.c = b.new_context(
            viewport={'width': 390, 'height': 800}, has_touch=True, locale='id-ID', timezone_id='Asia/Jakarta'
        )
        self.c.expose_binding('__asli', lambda _, t: self.jawab(json.loads(t)))
        self.c.add_init_script(
            'window.AndroidUrusDiri={postMessage(t){__asli(t).then(d=>d&&this.onmessage({data:d}))}}'
        )
        self.g = None
        self.buka()

    def buka(self, hash=''):
        self.g = self.c.new_page()
        self.g.set_default_timeout(8000)
        self.g.galat = []
        self.g.on('pageerror', lambda e: self.g.galat.append(str(e)))
        self.g.goto(URL + '/' + hash)
        self.g.wait_for_selector('#h-tugas-baru', state='attached')

    def bunuh(self):
        self.g.close()

    def jawab(self, p):
        a = p['aksi']
        h = None
        self.lapor[a] += 1
        if a == 'mulai':
            h = {'versi': 1, 'sidik': {'bisa': False, 'nama': []}, 'buka': None}
        elif a == 'sidik':
            h = {'bisa': False, 'nama': []}
        elif a == 'pengingat':
            h = {
                'cekin': False,
                'rutin': False,
                'kota': None,
                'jeda': 0,
                'maghrib': None,
                'izin': True,
                'semuaKota': [],
                'tombol': False,
            }
        elif a == 'suara':
            h = self.teks_suara and {'id': 'cU', 'teks': self.teks_suara}
        elif a == 'keadaan':
            if p['akun'] != self.k.get('akun'):
                self.kiriman = None
                self.tarikan = []
            self.k = p
            self.halaman()
        elif a == 'keluar':
            self.k = {}
            self.kiriman = None
            self.tarikan = []
        elif a == 'ambil':
            h = {
                'tarikan': [{'sejak': x, 'isi': t} for x, _, t in self.halaman()],
                'titipan': list(self.titipan.values()),
                'centang': self.centang,
                'jawaban': self.jawaban,
            }
        elif a == 'diambil':
            [self.titipan.pop(i, None) for i in p['titipan']]
            self.centang = self.centang[p['centang'] :]
            self.jawaban = self.jawaban[p['jawaban'] :]
        elif a == 'lepaskan':
            self.kiriman = None
        elif a == 'titip':
            self.kiriman = p
            hitung['paket dititipkan'] += 1
        elif a == 'kembali':
            return None
        return json.dumps({'no': p['no'], 'hasil': h})

    def halaman(self):
        ujung, sisa = self.k.get('sampai', 0), []
        for x in sorted(self.tarikan, key=lambda x: x[0]):
            if x[0] <= ujung < x[1]:
                sisa.append(x)
                ujung = x[1]
        self.tarikan = sisa
        return sisa

    def catat(self, teks):
        self.n += 1
        i = f'cH{self.n}{uuid.uuid4().hex[:9]}'
        self.titipan[i] = {'id': i, 'teks': teks, 'waktu': 1700000000000 + self.n, 'foto': []}
        return i

    def kue_kini(self):
        self.kue = '; '.join(f'{x["name"]}={x["value"]}' for x in self.c.cookies(URL + '/api/sinkron'))

    def minta(self, jalur, badan=None):
        if self.mode == 'putus':
            raise Putus()
        q = urllib.request.Request(
            URL + jalur,
            badan and badan.encode(),
            {'Cookie': self.kue, 'x-akun': self.k['akun'], 'content-type': 'application/json'},
        )
        try:
            t = urllib.request.urlopen(q, timeout=20).read().decode()
        except urllib.error.HTTPError as e:
            raise Perlu() if e.code == 401 else Putus()
        if self.mode == 'hilang':
            raise Putus()
        return t

    def latar(self):
        """Pekerjaan berkala: kirim paket, kirim titipan, lalu tarik."""
        if not self.k.get('akun'):
            return
        try:
            if self.kiriman:
                if self.kiriman['badan']:
                    self.minta('/api/sinkron', self.kiriman['badan'])
                self.kiriman = None
                hitung['paket sampai'] += 1
            for i, t in list(self.titipan.items()):
                if t.get('terkirim'):
                    continue
                isi = json.dumps(
                    {'dibuat': t['waktu'], 'diubah': t['waktu'], 'teks': t['teks']},
                    ensure_ascii=False,
                    separators=(',', ':'),
                )
                self.minta(
                    '/api/sinkron',
                    json.dumps({'data': [{'id': i, 'jenis': 'catatan', 'isi': isi, 'dasar': 0, 'kode': i[-7:]}]}),
                )
                t['terkirim'] = True
                hitung['titipan sampai'] += 1
            while True:
                h = self.halaman()
                sejak = h[-1][1] if h else self.k.get('sampai', 0)
                t = self.minta(f'/api/sinkron?sejak={sejak}')
                o = json.loads(t)
                if o.get('ulang') or not o['data'] or o['sampai'] <= sejak:
                    return
                self.tarikan.append((sejak, o['sampai'], t))
                hitung['halaman ditarik'] += 1
                for d in o['data']:
                    if d['id'] in self.titipan:
                        self.titipan[d['id']]['tiba'] = True
                if not o['lagi']:
                    return
        except (Putus, Perlu):
            hitung['latar gagal'] += 1


def kata(d, k):
    return sum(str(v.get('teks', '')).split().count(k) for v in d.values())


def baru():
    return 'K' + uuid.uuid4().hex[:8]


def tenang(a, *lain):
    a.g.wait_for_timeout(60)
    sinkron(a.g, *lain, a.g, *lain)


def siap(b, email, cara):
    a = Aplikasi(b)
    masuk(a.g, email, cara)
    a.g.wait_for_timeout(1300)
    a.kue_kini()
    return a


with browser() as b:
    email = f'apk{uuid.uuid4().hex[:8]}@uji.test'
    a = siap(b, email, 'daftar')
    lap = perangkat(b)
    masuk(lap, email)
    cek('tersambung ke jembatan', a.lapor['mulai'] == 1 and a.k.get('akun') and a.kue, a.lapor)
    m, t = a.g.locator('#bicara-hp').bounding_box(), a.g.locator('#baru-cepat').bounding_box()
    cek(
        'Bicara: ikon mik di ujung kotak Tulis catatan',
        a.g.locator('.bawah').get_by_text('Bicara').count() == 0
        and m['width'] >= 44
        and t['x'] + t['width'] / 2 < m['x']
        and m['x'] + m['width'] <= t['x'] + t['width']
        and t['y'] <= m['y'],
        [m, t],
    )
    n = a.lapor['bicara']
    a.g.click('#bicara-hp')
    a.g.wait_for_timeout(200)
    cek(
        'mik membuka Bicara, bukan catatan baru',
        a.lapor['bicara'] == n + 1 and a.g.locator('#ke-kolam').is_visible(),
        a.lapor,
    )
    a.g.click('#h-lalu')
    a.g.wait_for_timeout(250)
    cek('hari lain: tanpa mik', a.g.locator('#bicara-hp').is_hidden())
    a.g.evaluate("location.hash='#/hari'")
    a.g.wait_for_timeout(200)
    if os.environ.get('SIMPAN_LAYAR'):
        a.g.screenshot(path=os.environ['SIMPAN_LAYAR'] + '/mik.png')

    if len(sys.argv) < 2:
        # Sudah terkirim di belakang layar, lalu disunting atau dihapus di laptop sebelum aplikasinya dibuka.
        for nama, mode, tarik in (
            ('terkirim', 'ok', False),
            ('jawabannya hilang', 'hilang', False),
            ('sudah ditarik', 'ok', True),
        ):
            k, e = baru(), baru()
            a.bunuh()
            i = a.catat('Belanja ' + k)
            a.mode = mode
            a.latar()
            a.mode = 'ok'
            if not tarik:
                a.tarikan = []
                a.titipan[i].pop('tiba', None)
            sinkron(lap)
            cek(nama + ': sampai di laptop', kata(isi(lap), k) == 1)
            v = isi(lap)[i]
            tulis(lap, i, 'catatan', {**v, 'teks': f'Belanjaan {k}\n{e}', 'diubah': v['diubah'] + 5})
            sinkron(lap)
            a.buka()
            tenang(a, lap)
            x, y = isi(a.g)[i]['teks'], isi(lap)[i]['teks']
            cek(nama + ': suntingan laptop berlaku, tidak dobel', x == y == f'Belanjaan {k}\n{e}', [x, y])
        for tarik in (False, True):
            k = baru()
            a.bunuh()
            i = a.catat('Buang ' + k)
            a.latar()
            sinkron(lap)
            lap.evaluate("i=>import('/js/simpan.js').then(m=>m.hapus([i]))", i)
            sinkron(lap)
            if tarik:
                a.latar()
            else:
                a.tarikan = []
                a.titipan[i].pop('tiba', None)
            a.buka()
            tenang(a, lap)
            cek(
                f'dihapus di laptop tidak hidup lagi (tarik={tarik})',
                not kata(isi(a.g), k) and not kata(isi(lap), k),
                isi(lap).get(i),
            )
        # Dijawab dari notifikasi
        h = a.g.evaluate("import('/js/ui.js').then(m=>m.tgl())")
        hr = lambda x: isi(x).get('hari-' + h, {})
        kini = lambda: a.g.evaluate('Date.now()')
        cek(
            'pilihan dilaporkan ke aplikasi',
            a.k['pilihan'][:4] == ['Berkesan', 'Produktif', 'Biasa', 'Capek'] and a.k['cek']['bercerita'] is False,
            a.k['cek'],
        )
        a.bunuh()
        dua = [
            {'tanggal': h, 'waktu': 1, 'overall': 'berkesan'},
            {'tanggal': h, 'waktu': 2, 'momen': 'ketemu teman lama'},
        ]
        a.jawaban = list(dua)
        a.buka()
        tenang(a, lap)
        cek(
            'jawaban notifikasi tersimpan dan sampai di laptop',
            all((hr(x).get('overall'), hr(x).get('momen')) == ('Berkesan', 'ketemu teman lama') for x in (a.g, lap))
            and not a.jawaban,
            [hr(a.g), hr(lap), a.jawaban],
        )
        a.g.wait_for_timeout(1300)
        cek(
            'aplikasi tahu momennya sudah terisi',
            a.k['cek']['bercerita'] is True and a.k['cek']['terisi'] is True,
            a.k['cek'],
        )
        a.bunuh()
        a.jawaban = list(dua)
        a.buka()
        tenang(a, lap)
        cek('datang dua kali: tidak dobel', hr(a.g)['momen'] == 'ketemu teman lama', hr(a.g))
        a.bunuh()
        a.jawaban = [
            {'tanggal': h, 'waktu': 3, 'momen': 'lalu makan bakso'},
            {'tanggal': h, 'waktu': 3, 'overall': 'Capek'},
            {'tanggal': 'ngawur', 'waktu': 3, 'momen': 'x'},
        ]
        a.buka()
        tenang(a, lap)
        cek(
            'momen ditambahkan di bawahnya, overall yang lebih baru tidak ditimpa',
            hr(lap)['momen'] == 'ketemu teman lama\nlalu makan bakso'
            and hr(lap)['overall'] == 'Berkesan'
            and not a.jawaban
            and 'hari-ngawur' not in isi(a.g),
            hr(lap),
        )
        a.g.evaluate("location.hash='#/cerita'")
        a.g.wait_for_timeout(300)
        a.g.get_by_role('button', name='Ubah tulisan').click()
        a.g.locator('#h-momen').press_sequentially(' enak')
        a.jawaban = [{'tanggal': h, 'waktu': 9e12, 'momen': 'pulang naik kereta'}]
        a.g.evaluate("AndroidUrusDiri.onmessage({data:JSON.stringify({kabar:'titipan'})})")
        a.g.wait_for_timeout(600)
        cek(
            'dijawab selagi menulis: dua-duanya ada',
            hr(a.g)['momen']
            == a.g.input_value('#h-momen')
            == 'ketemu teman lama\nlalu makan bakso enak\npulang naik kereta',
            [hr(a.g), a.g.input_value('#h-momen')],
        )
        a.g.evaluate("location.hash='#/hari'")
        tenang(a, lap)
        # Tugas berjam: dilaporkan sebagai rutin satu hari, bisa dicentang dari notifikasi
        g = a.g
        g.evaluate("location.hash='#/hari'")
        g.fill('#h-tugas-baru', 'telepon bank')
        g.press('#h-tugas-baru', 'Enter')
        g.get_by_role('button', name='Atur jam').click()
        g.fill('dialog input[type=time]', '23:58')
        g.select_option('dialog select', 'alarm')
        cek('ditawari menyalakan pengingat', g.get_by_role('button', name='Nyalakan pengingat').is_visible())
        g.locator('dialog .utama').click()
        g.wait_for_timeout(1400)
        besok = g.evaluate("import('/js/tanggal.js').then(m=>m.geser(m.tgl(),1))")
        tb = lambda: [r for r in a.k['rutin'] if r['nama'] == 'telepon bank']
        for _ in range(30):
            if tb():
                break
            g.wait_for_timeout(200)
        cek(
            'tugas berjam dilaporkan ke HP',
            [(r['jam'], r['mulai'], r['arsip'], r['ingat'], r['hari']) for r in tb()]
            == [('23:58', h, besok, 'alarm', [])],
            a.k['rutin'],
        )
        i = tb()[0]['id']
        a.bunuh()
        a.centang = [{'rutin': i, 'tanggal': h}]
        a.buka()
        tenang(a, lap)
        a.g.wait_for_timeout(1300)
        cek(
            'Sudah di notifikasi: tugas selesai, juga di laptop',
            isi(a.g)[i]['selesai'] == isi(lap)[i]['selesai'] == h and not a.centang and not tb(),
            [isi(lap)[i], tb()],
        )
        # Tanpa akun
        t = Aplikasi(b)
        k = baru()
        t.bunuh()
        t.catat('Sendiri ' + k)
        t.latar()
        t.buka()
        t.g.wait_for_timeout(300)
        cek('tanpa akun: tetap jadi catatan', kata(isi(t.g), k) == 1 and not t.titipan)
        # Cerita harian
        t.g.evaluate("location.hash='#/cerita'")
        T = lambda n: t.g.locator('#h-cerita').get_by_role('button', name=n, exact=True)
        H = lambda: next(v for i, v in isi(t.g).items() if i.startswith('hari-'))
        T('Berkesan').click()
        T('Cerita').click()
        t.g.wait_for_timeout(200)
        cek('batal bicara: kembali ke pilihan', T('Tulis').is_visible() and not H().get('momen'))
        t.teks_suara = 'ketemu teman lama'
        T('Cerita').click()
        T('Ubah tulisan').wait_for()
        cek('ucapan jadi momen', H()['momen'] == 'ketemu teman lama', H())
        t.g.wait_for_timeout(1300)
        cek('aplikasi tahu hari ini sudah dijawab', t.k['cek']['terisi'] and t.k['cerita'])
        t.g.evaluate("localStorage.cerita='sembunyi';dispatchEvent(new Event('ubah-tampilan'))")
        t.g.wait_for_timeout(1300)
        cek('disembunyikan: ajakannya ikut mati', t.k['cerita'] is False)
        cek('tanpa galat', not a.g.galat + t.g.galat + lap.galat, a.g.galat + t.g.galat + lap.galat)

    # ---------- kekacauan ----------
    rusak = 0

    def ganggu(route, _):
        x = R.random()
        if x < rusak / 2:
            hitung['permintaan gagal'] += 1
            return route.abort()
        if x < rusak:
            try:
                route.fetch()
            except Exception:
                pass
            hitung['jawaban hilang'] += 1
            return route.abort()
        route.continue_()

    a.c.route('**/api/sinkron*', ganggu)
    lap.context.route('**/api/sinkron*', ganggu)
    SISIP = """async([i,k])=>{const s=await import('/js/simpan.js');const r=s.semua.get(i);if(!r)return false;await s.tulis(i,'catatan',{...r.isi,teks:r.isi.teks+' '+k,diubah:Date.now()});return true}"""
    ids = [baru() for _ in range(3)]
    for i in ids:
        tulis(lap, i, 'catatan', {'teks': 'Judul ' + i, 'dibuat': 1, 'diubah': 1})
    tenang(a, lap)
    kode, hidup, putus, u, t0 = [], True, False, 0, time.time()
    rusak = 0.3

    def sisip(g):
        c = [i for i, v in isi(g).items() if i in ids or i.startswith('cH')]
        k = f'T{u}x'
        if c and g.evaluate(SISIP, [R.choice(sorted(c)), k]):
            kode.append(k)
            hitung['tulisan'] += 1

    while time.time() - t0 < lama:
        u += 1
        x = R.random()
        if x < 0.22 and hidup:
            sisip(a.g)
        elif x < 0.42:
            sisip(lap)
        elif x < 0.56:
            k = f'S{u}x'
            a.catat('Titipan ' + k)
            kode.append(k)
            hitung['catat cepat'] += 1
            hidup and a.g.evaluate('AndroidUrusDiri.onmessage({data:\'{"kabar":"titipan"}\'})')
        elif x < 0.68:
            if hidup:
                if R.random() < 0.5:  # ditinggal dulu, jadi sempat menitipkan paket
                    a.g.evaluate(
                        "Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))"
                    )
                    a.g.wait_for_timeout(R.choice([50, 900, 2500]))
                a.bunuh()
                hitung['ditutup'] += 1
            else:
                a.buka()
            hidup = not hidup
        elif x < 0.84 and not hidup:
            a.mode = R.choice(['ok', 'ok', 'putus', 'hilang'])
            a.latar()
        elif x < 0.92:
            putus = not putus
            a.c.set_offline(putus)
            hitung['sinyal putus/nyambung'] += 1
        else:
            lap.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
    rusak = 0
    a.c.set_offline(False)
    a.mode = 'ok'
    if hidup:
        a.bunuh()
    a.buka()
    tenang(a, lap)
    tenang(a, lap)
    n = perangkat(b)
    masuk(n, email)
    sinkron(n)
    D = [isi(g) for g in (a.g, lap, n)]
    ambil = lambda d: {i: v for i, v in d.items() if i in ids or i.startswith('cH')}
    print(f'      benih {benih}:', dict(hitung))
    cek('ketiga perangkat sama persis', all(ambil(d) == ambil(D[0]) for d in D))
    jumlah = collections.Counter(w for v in ambil(D[0]).values() for w in v['teks'].split())
    cek(
        f'{len(kode)} tulisan: tidak ada yang hilang',
        all(jumlah[k] for k in kode),
        [k for k in kode if not jumlah[k]][:10],
    )
    cek(
        'tidak ada yang dobel',
        all(jumlah[k] < 2 for k in kode),
        [
            (k, [(i, v['teks']) for i, v in ambil(D[0]).items() if k in v['teks'].split()])
            for k in kode
            if jumlah[k] > 1
        ][:3],
    )
    cek('titipan habis diambil', not a.titipan, a.titipan)
    cek('tanpa galat saat kacau', not a.g.galat + lap.galat, a.g.galat[:3] + lap.galat[:3])

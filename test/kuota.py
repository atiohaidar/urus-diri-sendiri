"""Hitung kuota yang benar-benar lewat, dengan perantara di depan server lokal. Waktunya dipercepat, jadi sejam cukup beberapa detik.
Pakai: python test/kuota.py            (butuh `npm run dev`, atau alamat lain lewat UJI_URL)
Byte tiap permintaan = header + isi seperti HTTP/1.1; teks yang belum dipadatkan server lokal dihitung sesudah gzip,
seperti yang dilakukan Cloudflare. Di situs aslinya headernya lebih kecil (HTTP/2), jadi angka ini batas atas."""

import gzip, hashlib, http.client, os, random, re, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

TUJUAN = urlsplit(os.environ.get('UJI_URL', 'http://localhost:8797'))
catat = []
ganti = {}  # alamat -> isi pengganti, untuk meniru versi baru


class Perantara(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def layani(self):
        badan = self.rfile.read(int(self.headers.get('content-length') or 0))
        naik = len(self.raw_requestline) + len(bytes(self.headers)) + len(badan)
        k = http.client.HTTPConnection(TUJUAN.hostname, TUJUAN.port, timeout=30)
        kepala = {
            a: v
            for a, v in self.headers.items()
            if self.path not in ganti or a.lower() not in ('if-none-match', 'accept-encoding')
        }
        k.request(self.command, self.path, badan or None, kepala)
        r = k.getresponse()
        isi = r.read()
        if self.path in ganti:
            isi = ganti[self.path]
            r.status = 200
        kepala = [
            (a, b) for a, b in r.getheaders() if a.lower() not in ('transfer-encoding', 'content-length', 'connection')
        ]
        padat = isi
        if isi and not r.getheader('content-encoding') and 'image/' not in (r.getheader('content-type') or ''):
            padat = min(isi, gzip.compress(isi, 6), key=len)
        turun = 20 + sum(len(a) + len(b) + 4 for a, b in kepala) + len(padat)
        catat.append((self.command, self.path.split('?')[0], naik, turun, r.status))
        self.send_response_only(r.status)
        for a, b in kepala:
            self.send_header(a, b)
        if r.status != 304:
            self.send_header('content-length', str(len(isi)))
        self.end_headers()
        try:
            self.wfile.write(isi)
        except OSError:
            pass
        k.close()

    do_GET = do_POST = do_PUT = do_DELETE = layani

    def log_message(self, *a):
        pass


server = ThreadingHTTPServer(('127.0.0.1', 0), Perantara)
server.daemon_threads = True
threading.Thread(target=server.serve_forever, daemon=True).start()
os.environ['UJI_URL'] = f'http://localhost:{server.server_port}'
from alat import *  # noqa: E402  (alamatnya harus sudah diganti)


def maju(g, detik, langkah=5):
    """Percepat jam halaman; beri waktu nyata sebentar supaya permintaannya sempat selesai."""
    for _ in range(0, int(detik), langkah):
        g.clock.run_for(langkah * 1000)
        time.sleep(0.03)


def sembunyi(g, ya):
    g.evaluate(
        """ya=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>ya});
        Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>ya?'hidden':'visible'});
        document.dispatchEvent(new Event('visibilitychange')); if(!ya) dispatchEvent(new Event('focus'))}""",
        ya,
    )


hasil = {}


def ukur(nama, kerja):
    time.sleep(0.5)
    catat.clear()
    kerja()
    time.sleep(0.8)
    kb = sum(x[2] + x[3] for x in catat) / 1024
    hasil[nama] = kb
    print(f'{nama:58}{len(catat):5} permintaan {kb:9.1f} KB', flush=True)
    if os.environ.get('RINCI'):
        for x in catat:
            print('    ', *x)


KATA = 'pagi rapat beli susu telepon ibu kirim laporan jalan sore baca buku masak nasi bayar listrik ingat tugas besok'.split()
acak = random.Random(7)
tulisan = lambda n: ' '.join(acak.choice(KATA) + str(acak.randrange(99)) for _ in range(n // 8))

with browser() as b:
    email = f'kuota{uuid.uuid4().hex[:8]}@uji.test'
    c = b.new_context(
        viewport={'width': 390, 'height': 800}, has_touch=True, locale='id-ID', timezone_id='Asia/Jakarta'
    )
    c.clock.install()
    g = c.new_page()
    g.route('https://fonts.googleapis.com/**', lambda r: r.abort())

    def pertama():
        g.goto(URL)
        g.wait_for_selector('.butir, .hampa-teks', state='attached')
        g.evaluate('navigator.serviceWorker.ready.then(()=>1)')
        maju(g, 5)

    ukur('Buka pertama kali (tanpa akun)', pertama)
    g.evaluate("([e,s])=>{import('/js/sinkron.js').then(m=>m.masuk('daftar',e,s))}", [email, SANDI])
    for _ in range(40):
        maju(g, 1, 1)
        time.sleep(0.05)
        if g.evaluate("import('/js/sinkron.js').then(m=>m.status.kode==='beres'&&!m.status.belum)"):
            break
    A = 'cA' + uuid.uuid4().hex[:6]
    tulis(g, A, 'catatan', {'teks': 'Panjang\n' + tulisan(10_000), 'dibuat': 1, 'diubah': 1})
    maju(g, 30, 1)

    def ulang():
        g.reload()
        g.wait_for_selector('.butir', state='attached')
        maju(g, 5)

    ukur('Buka lagi, tidak ada yang baru', ulang)
    ukur('Terbuka setengah jam, didiamkan', lambda: maju(g, 1800))

    def tinggal():
        sembunyi(g, True)
        maju(g, 3600, 15)

    ukur('Ditinggal sejam (pindah aplikasi / layar mati)', tinggal)

    def bolak():
        for _ in range(20):
            sembunyi(g, False)
            maju(g, 30, 5)
            sembunyi(g, True)
            maju(g, 60, 15)

    ukur('Dibuka 20 kali, 30 detik tiap kalinya', bolak)
    sembunyi(g, False)
    maju(g, 5)
    g.evaluate('h=>{location.hash=h}', '#/catatan/' + A)
    time.sleep(0.3)
    akhir(g)

    def ketik():
        for _ in range(100):
            g.keyboard.type(' ' + acak.choice(KATA))
            maju(g, 3, 1)
        maju(g, 20, 1)

    ukur('Menulis 5 menit di catatan 10 KB, jeda tiap 3 detik', ketik)
    akhir_teks = isi(g)[A]['teks']

    def tutup():
        g.goto('about:blank')
        time.sleep(3)

    ukur('Aplikasi ditutup', tutup)

    # Versi baru yang mengubah satu berkas: hanya berkas itu yang boleh diunduh.
    baca = lambda f: open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public', f), 'rb').read()
    lama = baca('js/ui.js').replace(b'\r\n', b'\n')
    ganti['/js/ui.js'] = lama + b'// versi baru\n'
    sidik = lambda x: hashlib.sha256(x).hexdigest()[:16].encode()
    ganti['/sw.js'] = re.sub(rb"VERSI = '\w+'", b"VERSI = 'ujibaru'", baca('sw.js')).replace(
        sidik(lama), sidik(ganti['/js/ui.js'])
    )

    def perbarui():
        g.goto(URL)
        g.wait_for_selector('.butir', state='attached')
        g.evaluate("""async()=>{const r=await navigator.serviceWorker.ready;await r.update();
            const w=r.installing||r.waiting; if(w?.state==='installing') await new Promise(k=>w.addEventListener('statechange',k))}""")

    ukur('Pembaruan aplikasi, satu berkas berubah', perbarui)
    unduh = [x[1] for x in catat if not x[1].startswith('/api/') and x[1] != '/sw.js']
    cek('hanya berkas yang berubah diunduh', unduh == ['/js/ui.js'], unduh)
    n = g.evaluate(
        "caches.open('urus-diri-ujibaru').then(async c=>[(await c.keys()).length, await (await c.match('/js/ui.js')).text()])"
    )
    cek('versi baru lengkap', n[0] == baca('sw.js').count(b'":"') and n[1].endswith('// versi baru\n'), n[0])

    # Sesaat sesudah tayang, server bisa masih mengirim berkas lama padahal sw.js sudah baru: jangan terpasang campuran.
    kedua = ganti['/js/ui.js']
    ketiga = kedua + b'// versi ketiga\n'
    ganti['/sw.js'] = (
        ganti['/sw.js']
        .replace(b'ujibaru', b'ujitiga')
        .replace(sidik(kedua), sidik(ketiga))
        .replace(b"'localhost'", b"'bukan-ini'")
    )
    terpasang = """caches.open('urus-diri-ujitiga').then(async c=>[!!await c.match('/js/ui.js'),
        !!(await navigator.serviceWorker.ready).active, (await c.keys()).length])"""
    for _ in range(2):
        try:
            g.evaluate('navigator.serviceWorker.ready.then(r=>r.update()).then(()=>1)')
        except Exception:
            pass
        time.sleep(1.5)
        if ganti['/js/ui.js'] is kedua:
            h = g.evaluate(terpasang)
            cek('berkas lama saat tayang: tidak dipasang, versi yang ada tetap jalan', h[:2] == [False, True], h)
            ganti['/js/ui.js'] = ketiga
    h = g.evaluate(terpasang)
    cek('sesudah berkasnya benar: terpasang lengkap', h == [True, True, n[0]], h)

    # Yang penting: hematnya tidak boleh mengorbankan isinya.
    h = perangkat(b, hp=True)
    masuk(h, email)
    sinkron(h)
    cek('perangkat lain menerima tulisan terakhir', isi(h).get(A, {}).get('teks') == akhir_teks)

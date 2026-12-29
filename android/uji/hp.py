"""Pembantu uji di emulator. Hanya untuk emulator dan server lokal, jangan pernah ke HP sungguhan atau situs aslinya.
Butuh: pip install playwright websocket-client, server lokal di 8798 (`npx wrangler pages dev --port 8798`),
APK yang dibangun dengan -Pasal=http://localhost:8798, dan emulator yang bisa `adb root`."""

import http.client, http.server, json, os, re, shutil, subprocess, sys, threading, time, urllib.request, uuid
import websocket

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../test'))
os.environ.setdefault('UJI_URL', 'http://localhost:8798')
from alat import *

ADB = shutil.which('adb') or os.path.join(os.environ.get('ANDROID_HOME', ''), 'platform-tools/adb')
PAKET = 'io.github.atiohaidar.urusdiri'


def adb(*a, batas=240):
    r = subprocess.run([ADB, '-e', *a], capture_output=True, text=True, timeout=batas)
    return (r.stdout + r.stderr).strip()


sh = lambda t, **o: adb('shell', t, **o)


def adb_sql(q):
    subprocess.run(
        [shutil.which('npx'), 'wrangler', 'd1', 'execute', 'DB', '--local', '--command', q],
        cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'),
        capture_output=True,
        check=True,
    )


class Perantara:
    """Duduk di antara aplikasi dan server, supaya jaringan bisa dirusak: putus, hilang (sampai tapi jawabannya hilang), gantung."""

    def __init__(self, port=8790, tujuan=8798):
        self.mode, self.lewat, self.hitung = 'ok', [], {}
        luar = self

        class H(http.server.BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'

            def log_message(self, *a):
                pass

            def layani(self):
                n = int(self.headers.get('content-length') or 0)
                badan = self.rfile.read(n) if n else None
                mode = luar.mode if self.path.startswith('/api/') else 'ok'
                luar.lewat.append((time.time(), self.command, self.path, mode))
                luar.hitung[mode] = luar.hitung.get(mode, 0) + 1
                if mode == 'putus':
                    self.close_connection = True
                    return
                k = http.client.HTTPConnection('127.0.0.1', tujuan, timeout=60)
                k.request(
                    self.command,
                    self.path,
                    badan,
                    {a: b for a, b in self.headers.items() if a.lower() not in ('connection', 'accept-encoding')},
                )
                r = k.getresponse()
                isi = r.read()
                if mode != 'ok':
                    if mode == 'gantung':
                        for _ in range(250):
                            if luar.mode != 'gantung':
                                break
                            time.sleep(0.1)
                    self.close_connection = True
                    return
                self.send_response_only(r.status)
                for a, b in r.getheaders():
                    if a.lower() not in ('transfer-encoding', 'connection', 'content-length', 'keep-alive'):
                        self.send_header(a, b)
                self.send_header('content-length', str(len(isi)))
                self.end_headers()
                self.wfile.write(isi)

            do_GET = do_POST = do_PUT = do_DELETE = do_HEAD = layani

        class S(http.server.ThreadingHTTPServer):
            daemon_threads = True

            def handle_error(self, *a):
                pass

        self.s = S(('127.0.0.1', port), H)
        threading.Thread(target=self.s.serve_forever, daemon=True).start()
        adb('reverse', 'tcp:8798', f'tcp:{port}')


class HP:
    """Aplikasi di emulator, dikendalikan lewat DevTools WebView dan adb."""

    def __init__(self):
        self.ws = None
        self.no = 0

    def pid(self):
        return sh(f'pidof {PAKET}').split(' ')[0]

    def buka(self, tunggu=True):
        sh(f'am start -n {PAKET}/.Layar')
        if tunggu:
            self.sambung()

    def sambung(self, detik=240):
        akhir = time.time() + detik
        galat = None
        while time.time() < akhir:
            try:
                p = self.pid()
                if not p:
                    raise OSError('aplikasinya mati')
                adb('forward', 'tcp:9333', f'localabstract:webview_devtools_remote_{p}')
                h = [
                    x
                    for x in json.load(urllib.request.urlopen('http://127.0.0.1:9333/json', timeout=10))
                    if x['type'] == 'page'
                ]
                self.ws = websocket.create_connection(h[0]['webSocketDebuggerUrl'], timeout=150, suppress_origin=True)
                if self.js(
                    "import('/js/simpan.js').then(m=>!!document.body.dataset.layar&&!!window.urusAndroid&&m.semua.size>=0)"
                ):
                    return
            except Exception as e:
                galat = e
            time.sleep(0.5)
        raise AssertionError(f'aplikasi tidak kunjung siap: {galat!r}')

    def js(self, teks, *a):
        self.no += 1
        no = self.no
        if a:
            teks = f'({teks})(...{json.dumps(a)})'
        self.ws.send(
            json.dumps(
                {
                    'id': no,
                    'method': 'Runtime.evaluate',
                    'params': {'expression': teks, 'awaitPromise': True, 'returnByValue': True, 'userGesture': True},
                }
            )
        )
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') != no:
                continue
            if 'error' in m:
                raise RuntimeError(m['error'])
            r = m['result']
            if 'exceptionDetails' in r:
                raise RuntimeError(
                    r['exceptionDetails'].get('exception', {}).get('description') or r['exceptionDetails']
                )
            return r['result'].get('value')

    def bunuh(self):
        sh(f'kill -9 $(pidof {PAKET})')
        time.sleep(1.5)
        self.ws = None  # beri waktu Android mencatat matinya

    def tinggal(self):
        sh('input keyevent HOME')

    def pesawat(self, on):
        sh('cmd connectivity airplane-mode ' + ('enable' if on else 'disable'))

    def sinkron_latar(self, id=2):
        return sh(f'cmd jobscheduler run -f {PAKET} {id}')

    def berkas(self, map):
        return [x for x in sh(f'ls /data/user/0/{PAKET}/no_backup/{map} 2>/dev/null').split() if x]

    def masuk(self, email, cara='masuk'):
        self.js("(c,e,s)=>import('/js/sinkron.js').then(m=>m.masuk(c,e,s))", cara, email, SANDI)
        self.beres()

    def beres(self, detik=140):
        self.js(
            """(n)=>Promise.all([import('/js/sinkron.js'),import('/js/simpan.js')]).then(async([m,s])=>{const mulai=m.status.putaran;
          for(let i=0;i<n*5;i++){m.jadwal();await new Promise(r=>setTimeout(r,200));if(m.status.putaran>=mulai+2&&!await s.jumlahKotor())return}
          throw Error('tidak kunjung beres: '+JSON.stringify(m.status))})""",
            detik,
        )

    def isi(self):
        return self.js(
            "import('/js/simpan.js').then(m=>Object.fromEntries([...m.semua.values()].map(r=>[r.id,r.isi])))"
        )

    def tulis(self, id, jenis, data):
        self.js("(i,j,d)=>import('/js/simpan.js').then(m=>m.tulis(i,j,d))", id, jenis, data)

    # ---------- layar ----------
    def pohon(self):
        for _ in range(4):
            sh('uiautomator dump /data/local/tmp/u.xml')
            t = sh('cat /data/local/tmp/u.xml')
            if '<hierarchy' in t:
                return t
        return ''

    def ketuk(self, teks, coba=5):
        for _ in range(coba):
            m = re.search(
                rf'<node [^>]*text="{re.escape(teks)}"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', self.pohon(), re.I
            )
            if m:
                x, y, X, Y = map(int, m.groups())
                sh(f'input tap {(x + X) // 2} {(y + Y) // 2}')
                return x, y, X, Y
        raise AssertionError(f'tidak ada tombol {teks!r}')


def _ketuk_kalau(self, *teks):
    t = self.pohon()
    for x in teks:
        m = re.search(rf'text="{re.escape(x)}"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', t, re.I)
        if m:
            a, b, c, d = map(int, m.groups())
            sh(f'input tap {(a + c) // 2} {(b + d) // 2}')
            time.sleep(1)
            return


HP.ketuk_kalau = _ketuk_kalau


def pasang(apk, suara=None):
    adb('root')
    time.sleep(3)
    adb('wait-for-device')
    print(adb('install', '-r', '-g', apk, batas=300))
    if suara:
        print(adb('install', '-r', '-g', suara, batas=300))
        sh('settings put secure voice_recognition_service tiruan.suara/tiruan.Suara')
    sh('svc power stayon true; wm dismiss-keyguard')

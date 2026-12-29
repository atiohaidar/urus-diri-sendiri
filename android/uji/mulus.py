"""Kelancaran di HP sungguhan, dengan 1.000 catatan contoh. Memakai aplikasi uji yang terpisah (-Pdampingan), jadi data aslinya tidak tersentuh.
Pakai: python uji/mulus.py [apk]. Butuh server lokal di 8798. HP harus menyala dan tidak terkunci."""

import json, os, re, shutil, subprocess, sys, time, urllib.request
import websocket

ADB = shutil.which('adb') or os.path.join(os.environ.get('ANDROID_HOME', ''), 'platform-tools/adb')
PAKET = 'io.github.atiohaidar.urusdiri.uji'
LAYAR = PAKET + '/io.github.atiohaidar.urusdiri.Layar'


def adb(*a, batas=60):
    r = subprocess.run(
        [ADB, '-d', *a], capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=batas
    )
    return (r.stdout + r.stderr).strip()


sh = lambda t: adb('shell', t)


def didepan():
    f = sh('dumpsys window | grep mCurrentFocus')
    if PAKET not in f:
        sys.exit('BERHENTI: yang tampil bukan aplikasi uji (layar mati, terkunci, atau sedang dipakai).')


def geser(x, y, X, Y, ms):
    didepan()
    sh(f'input swipe {x} {y} {X} {Y} {ms}')


def ketuk(x, y):
    didepan()
    sh(f'input tap {x} {y}')


no = 0


def js(t):
    global no
    no += 1
    ws.send(
        json.dumps(
            {
                'id': no,
                'method': 'Runtime.evaluate',
                'params': {'expression': t, 'awaitPromise': True, 'returnByValue': True},
            }
        )
    )
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == no:
            if 'exceptionDetails' in m['result']:
                raise RuntimeError(m['result']['exceptionDetails'])
            return m['result']['result'].get('value')


def sambung():
    global ws
    for _ in range(60):
        try:
            p = sh(f'pidof {PAKET}').split()[0]
            adb('forward', 'tcp:9444', f'localabstract:webview_devtools_remote_{p}')
            h = [
                x
                for x in json.load(urllib.request.urlopen('http://127.0.0.1:9444/json', timeout=5))
                if x['type'] == 'page'
            ]
            ws = websocket.create_connection(h[0]['webSocketDebuggerUrl'], timeout=60, suppress_origin=True)
            if js("import('/js/simpan.js').then(m=>!!document.body.dataset.layar)"):
                return
        except Exception as e:
            galat = e
        time.sleep(0.3)
    raise SystemExit(f'tidak tersambung: {galat!r}')


# Tiap gambar dicatat dari utas halaman; HWUI (gfxinfo) mencatat yang benar-benar sampai ke layar.
REKAM = "window.G=[];window.TL=[];window.jalanG=true;(()=>{let l=performance.now();const f=n=>{G.push(n-l);l=n;if(jalanG)requestAnimationFrame(f)};requestAnimationFrame(f);new PerformanceObserver(x=>x.getEntries().forEach(e=>TL.push(Math.round(e.duration)))).observe({type:'longtask'})})()"


def ukur(nama, kerja, jeda=0.5):
    time.sleep(0.4)
    js(REKAM)
    sh(f'dumpsys gfxinfo {PAKET} reset')
    kerja()
    time.sleep(jeda)
    d = js('(jalanG=false,G.slice(2))')
    t = js('TL')
    g = sh(f'dumpsys gfxinfo {PAKET}')
    a = lambda p: (re.search(p + r':? (.*)', g) or [0, '?'])[1]
    d.sort()
    n = len(d)
    lambat = sum(x > 2.2 * d[n // 2] for x in d)
    print(
        f'{nama:<26} halaman: biasa {d[n // 2]:.1f} ms, p99 {d[int(n * 0.99)]:.0f}, terburuk {d[-1]:.0f}, tersendat {lambat}/{n}, tugas >50 ms {t} | layar: {a("Total frames rendered")} gambar, jank {a("Janky frames")}, p90 {a("90th percentile")}, p99 {a("99th percentile")}',
        flush=True,
    )


def posisi(sel):
    x, y, s = js(
        f"(()=>{{const r=document.querySelector('{sel}').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,devicePixelRatio]}})()"
    )
    return int(x * s), int(y * s) + ATAS


if __name__ == '__main__':
    if 'mWakefulness=Awake' not in sh('dumpsys power | grep mWakefulness=') or 'mDreamingLockscreen=true' in sh(
        'dumpsys window | grep mDreamingLockscreen'
    ):
        sys.exit('HP mati layarnya atau terkunci.')
    if len(sys.argv) > 1:
        print(adb('install', '-r', sys.argv[1], batas=120).splitlines()[-1])
    adb('reverse', 'tcp:8798', 'tcp:8798')
    sh(f'am force-stop {PAKET}; am start -n {LAYAR}')
    sambung()
    if js("import('/js/simpan.js').then(m=>m.semua.size)") < 900:
        t = time.time()
        js("""(async()=>{const s=await import('/js/simpan.js'),k='Ini kalimat biasa untuk mengisi sebuah catatan sehari-hari.',kini=Date.now();
          for(let i=0;i<1000;i+=50)await Promise.all([...Array(50)].map((_,j)=>s.tulis('u'+(i+j),'catatan',{dibuat:kini-(i+j)*4e6,diubah:kini-(i+j)*4e6,teks:'Catatan nomor '+(i+j)+'\\n'+k.repeat(1+(i+j)%12)+((i+j)%4?'':'\\n- [ ] beli susu\\n- [x] telepon')})));
          await s.tulis('panjang','catatan',{dibuat:kini,diubah:kini,teks:'Catatan panjang\\n'+[...Array(800)].map((_,i)=>(i%7==3?'- [ ] ':'')+i+' '+k).join('\\n')})})()""")
        print(f'1.000 catatan contoh dibuat dalam {time.time() - t:.1f} dtk')
    for i in range(3):
        sh(f'am force-stop {PAKET}')
        time.sleep(0.6)
        a = sh(f'am start -W -n {LAYAR}')
        sambung()
        e = js(
            "(()=>{const p=performance.getEntriesByType('paint'),n=performance.getEntriesByType('navigation')[0];return p.map(x=>x.name.replace('first-','')+' '+Math.round(x.startTime)).join(', ')+', muat '+Math.round(n.loadEventEnd)})()"
        )
        print('buka dari mati, 1.000 catatan:', re.search(r'TotalTime: (\d+)', a)[1], 'ms | halaman:', e)
    L, T = map(int, re.search(r'(\d+)x(\d+)', sh('wm size'))[0].split('x'))
    x = L // 2
    ATAS = int(
        (
            re.search(r'statusBars frame=\[0,0\]\[\d+,(\d+)\]', sh('dumpsys window | grep -m1 "statusBars frame"'))
            or [0, 0]
        )[1]
    )
    didepan()
    js("location.hash='#/catatan'")
    time.sleep(0.6)
    ukur(
        'geser daftar catatan',
        lambda: (
            [geser(x, int(T * 0.75), x, int(T * 0.25), 120) for _ in range(6)]
            + [geser(x, int(T * 0.3), x, int(T * 0.75), 120) for _ in range(3)]
        ),
        0.8,
    )
    js("document.querySelector('#gulir').scrollTop=0")
    time.sleep(0.4)
    p = posisi('.butir[data-id=panjang]')
    ukur('buka catatan panjang', lambda: ketuk(*p), 1)
    ukur('geser catatan panjang', lambda: [geser(x, int(T * 0.75), x, int(T * 0.25), 120) for _ in range(6)], 0.8)
    ukur('tombol kembali', lambda: (didepan(), sh('input keyevent BACK')), 0.8)
    js("location.hash='#/catatan/u3'")
    time.sleep(0.6)
    p = posisi('#editor > div:last-child')
    ukur('papan ketik muncul', lambda: ketuk(*p), 1.2)
    ukur('mengetik', lambda: (didepan(), sh('input text halo%sini%suji%smengetik%spanjang')), 0.8)
    adb('exec-out', 'true')
    sh('input keyevent BACK')
    time.sleep(0.8)
    js("location.hash='#/hari'")
    time.sleep(0.6)
    ukur('geser Hari ini', lambda: [geser(x, int(T * 0.7), x, int(T * 0.3), 120) for _ in range(3)], 0.8)
    ukur(
        'pindah Hari ini/Catatan',
        lambda: [js(f"location.hash='#/{h}'") or time.sleep(0.35) for h in ['catatan', 'hari'] * 3],
        0.3,
    )

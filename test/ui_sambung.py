"""Sambungkan ke Claude: halaman izin (juga saat service worker aktif), Pengaturan, dan catatan baru sampai ke perangkat lain.
Isi env FOTO dengan nama folder untuk menyimpan gambar layarnya."""

from alat import *
import base64, hashlib, http.server, json, re, secrets, threading, urllib.error, urllib.parse, urllib.request

FOTO = os.environ.get('FOTO')


# Situs lain yang meminta izin. 127.0.0.1 dan localhost dianggap dua situs berbeda oleh browser.
class Situs(http.server.BaseHTTPRequestHandler):
    tautan = ''

    def do_GET(self):
        self.send_response(200)
        self.send_header('content-type', 'text/html')
        self.end_headers()
        self.wfile.write(f'<a id="mulai" href="{Situs.tautan}">Connect</a>'.encode())

    def log_message(self, *a):
        pass


situs = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Situs)
threading.Thread(target=situs.serve_forever, daemon=True).start()
LUAR = f'http://127.0.0.1:{situs.server_port}'
KEMBALI = LUAR + '/callback'


def kirim(jalur, data, form=False, **kepala):
    isi = urllib.parse.urlencode(data) if form else json.dumps(data)
    r = urllib.request.Request(
        URL + jalur,
        isi.encode(),
        {'content-type': 'application/x-www-form-urlencoded' if form else 'application/json', **kepala},
    )
    try:
        with urllib.request.urlopen(r) as j:
            return j.status, json.loads(j.read() or 'null')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or 'null')


def alat_ai(token, nama, **masukan):
    s, j = kirim(
        '/api/mcp',
        {'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call', 'params': {'name': nama, 'arguments': masukan}},
        Authorization='Bearer ' + token,
        **{'MCP-Protocol-Version': '2025-11-25'},
    )
    return s, j['result']['content'][0]['text'] if s == 200 else ''


klien = kirim('/api/oauth/daftar', {'client_name': 'Claude Uji', 'redirect_uris': [KEMBALI]})[1]['client_id']


def mulai(g):
    """Buka halaman izin lewat tautan dari situs lain. Mengembalikan bukti PKCE-nya."""
    bukti = secrets.token_urlsafe(32)
    tantangan = base64.urlsafe_b64encode(hashlib.sha256(bukti.encode()).digest()).decode().rstrip('=')
    Situs.tautan = (
        URL
        + '/api/oauth/izin?'
        + urllib.parse.urlencode(
            {
                'response_type': 'code',
                'client_id': klien,
                'redirect_uri': KEMBALI,
                'state': 'abc',
                'code_challenge': tantangan,
                'code_challenge_method': 'S256',
                'scope': 'catatan',
                'resource': URL + '/api/mcp',
            }
        )
    ).replace('&', '&amp;')
    g.goto(LUAR + '/')
    g.click('#mulai')
    g.wait_for_selector('h1:has-text("Masuk dulu"), h1:has-text("ke catatanmu")')
    return bukti


def selesai(g, bukti):
    g.wait_for_url(KEMBALI + '*')
    q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(g.url).query))
    return q, kirim(
        '/api/oauth/token',
        {
            'grant_type': 'authorization_code',
            'code': q.get('code', ''),
            'client_id': klien,
            'redirect_uri': KEMBALI,
            'code_verifier': bukti,
        },
        form=True,
    )


tombol = lambda g, nama: g.get_by_role('button', name=nama, exact=True)


def buka_atur(g):
    g.goto(URL + '/#/hari')
    g.wait_for_selector('#hari .buka-atur', state='attached')
    g.evaluate(
        "document.querySelectorAll('dialog[open]').forEach(d=>d.close()); import('/js/atur.js').then(m=>m.bukaAturan())"
    )
    g.click('#atur-sambung')


def cek_tampilan(g, nama, wadah='document.documentElement'):
    """Lebar 390 dan 320, terang dan gelap: tidak ada yang melebar keluar layar."""
    asal = g.viewport_size
    for lebar in (390, 320):
        for tema in ('terang', 'gelap'):
            g.set_viewport_size({'width': lebar, 'height': 800})
            g.evaluate("t=>{document.documentElement.dataset.theme=t==='gelap'?'dark':'light'}", tema)
            g.wait_for_timeout(80)
            cek(
                f'{nama}: pas di {lebar} px, {tema}',
                g.evaluate(
                    f"(()=>{{const w={wadah};return w.scrollWidth<=w.clientWidth&&[...w.querySelectorAll('button,a,input,code,p,li')].every(e=>{{const r=e.getBoundingClientRect();return !r.width||r.right<=innerWidth+1}})}})()"
                ),
            )
            if FOTO:
                g.screenshot(path=f'{FOTO}/{nama}-{lebar}-{tema}.png', full_page=True)
    g.set_viewport_size(asal)


with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    email = f'sambung{uuid.uuid4().hex[:8]}@uji.test'
    hp = perangkat(b, hp=True, device_scale_factor=2)
    # belum punya akun
    buka_atur(hp)
    cek(
        'tanpa akun: diminta membuat akun',
        hp.locator('dialog.lembaran').last.get_by_role('link', name='Buat akun').is_visible(),
    )
    masuk(hp, email, 'daftar')
    laptop = perangkat(b)
    masuk(laptop, email)
    tulis(hp, 'c1', 'catatan', {'teks': 'Resep rendang\nsantan', 'dibuat': 1, 'diubah': 1})
    tulis(hp, 'c2', 'catatan', {'teks': 'Rahasia rendang', 'dibuat': 1, 'diubah': 1, 'tanpaAi': 1})
    tulis(hp, 'hari-2026-12-01', 'hari', {'momen': 'Makan rendang'})
    sinkron(hp, laptop)

    # pengaturan, belum tersambung
    buka_atur(hp)
    hp.wait_for_selector('#sambung-hari')
    cek('alamat sambungan tampil', hp.inner_text('#sambung-alamat') == URL + '/api/mcp')
    cek('cerita harian bawaannya mati', not hp.is_checked('#sambung-hari'))
    cek('mengubah catatan bawaannya mati', not hp.is_checked('#sambung-ubah'))
    cek_tampilan(hp, 'atur', "[...document.querySelectorAll('dialog')].at(-1)")

    # service worker aktif, lalu dibuka dari situs lain dalam keadaan sudah masuk di aplikasi
    hp.goto(URL)
    hp.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    hp.reload()
    tunggu(hp, '!!navigator.serviceWorker.controller')
    bukti = mulai(hp)
    cek('halaman izin tampil walau service worker aktif', 'Sambungkan Claude Uji ke catatanmu?' in hp.inner_text('h1'))
    cek(
        'yang sudah masuk tidak diminta sandi lagi',
        email in hp.inner_text('main') and hp.locator('input[type=password]').count() == 0,
    )
    t = hp.inner_text('main')
    cek(
        'jelas siapa, boleh apa, dan ke mana isinya pergi',
        all(
            x in t
            for x in [
                '127.0.0.1',
                'Menambah catatan dan tugas baru',
                'Mengubah atau menghapus catatan',
                'terkirim ke',
                'program di perangkat ini',
            ]
        ),
        t,
    )
    cek_tampilan(hp, 'izin')
    tombol(hp, 'Tolak').click()
    q, _ = selesai(hp, bukti)
    cek('ditolak: kembali tanpa kode', q.get('error') == 'access_denied' and 'code' not in q, q)
    bukti = mulai(hp)
    hp.get_by_role('link', name='Ganti akun').click()
    hp.wait_for_selector('input[type=password]')
    cek('ganti akun menampilkan halaman masuk', True)
    bukti = mulai(hp)
    tombol(hp, 'Izinkan').click()
    q, (s, token) = selesai(hp, bukti)
    cek('diizinkan: kode, state, dan iss kembali', s == 200 and q['state'] == 'abc' and q['iss'] == URL, [q, s, token])

    # belum masuk sama sekali, di browser yang pernah membuka aplikasinya
    tamu = perangkat(b, hp=True, device_scale_factor=2)
    tamu.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    tamu.reload()
    tunggu(tamu, '!!navigator.serviceWorker.controller')
    bukti = mulai(tamu)
    cek('belum masuk: halaman masuk tampil', 'Masuk dulu' in tamu.inner_text('h1'))
    cek_tampilan(tamu, 'masuk')
    tamu.fill('[name=email]', email)
    tamu.fill('[name=sandi]', 'salah-sekali')
    tombol(tamu, 'Masuk').click()
    tamu.wait_for_selector('.galat')
    cek(
        'sandi salah diberi tahu, emailnya tetap terisi',
        'salah' in tamu.inner_text('.galat') and tamu.input_value('[name=email]') == email,
    )
    tamu.fill('[name=sandi]', SANDI)
    tamu.press('[name=sandi]', 'Enter')
    tamu.wait_for_selector('h1:has-text("ke catatanmu")')
    tombol(tamu, 'Izinkan').click()
    q, (s, dua) = selesai(tamu, bukti)
    cek('masuk lewat halaman izin sampai selesai', s == 200, dua)
    tamu.goto(URL)
    tamu.wait_for_selector('.butir, .hampa-teks', state='attached')
    cek(
        'aplikasi di browser itu tidak ikut masuk',
        tamu.evaluate("import('/js/simpan.js').then(m=>m.meta.akun)") is None,
    )

    # dipakai
    A = token['access_token']
    s, t = alat_ai(A, 'cari_catatan', kata='rendang')
    cek('AI menemukan yang boleh saja', 'c1' in t and 'Rahasia' not in t and 'Makan' not in t, t)
    s, t = alat_ai(A, 'tambah_catatan', judul='Dari Claude', isi='- [ ] beli santan')
    i = re.search(r'id: (\w+)', t)[1]
    hp.goto(URL)
    hp.wait_for_selector('.butir', state='attached')
    sinkron(hp, laptop)
    cek(
        'catatan baru sampai ke dua perangkat',
        all(isi(g).get(i, {}).get('teks') == 'Dari Claude\n- [ ] beli santan' for g in (hp, laptop)),
    )
    buka(laptop, i)
    akhir(laptop)
    laptop.keyboard.type(' dan cabai')
    laptop.wait_for_timeout(500)
    sinkron(laptop, hp)
    cek('disunting di laptop, sampai di HP', isi(hp)[i]['teks'].endswith('beli santan dan cabai'), isi(hp)[i])
    cek('AI membaca suntingan terbaru', 'dan cabai' in alat_ai(A, 'baca_catatan', id=i)[1])

    # tugas dengan jam dan pengingat, untuk hari ini supaya langsung tampil di Hari ini
    kini = hp.evaluate("import('/js/tanggal.js').then(m=>m.tgl())")
    s, t = alat_ai(A, 'tambah_tugas', tugas='Bayar listrik', tanggal=kini, jam='23:50', pengingat='alarm')
    cek('tugas tersimpan dan harinya disebut lengkap', 'Bayar listrik' in t and 'pukul 23:50' in t, t)
    alat_ai(A, 'tambah_tugas', tugas='Beli galon', tanggal=kini)
    sinkron(hp, laptop)
    for g, nama in ((hp, 'HP'), (laptop, 'laptop')):
        g.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close()); location.hash='#/hari'")
        g.wait_for_selector('#h-tugas li')
        teks = g.inner_text('#h-tugas')
        cek(f'tugas tampil di Hari ini, {nama}', all(x in teks for x in ('Bayar listrik', '23:50', 'Beli galon')), teks)
    if FOTO:
        hp.screenshot(path=f'{FOTO}/tugas.png')
    hp.get_by_role('button', name='Ubah tugas Bayar listrik').click()
    cek('jamnya terisi di dialog ubah', hp.locator('dialog.tanya input[type=time]').input_value() == '23:50')
    hp.locator('dialog.tanya input[type=time]').fill('23:55')
    tombol(hp, 'Simpan').click()
    sinkron(hp, laptop)
    listrik = [x for x in isi(laptop).values() if x.get('teks') == 'Bayar listrik']
    cek(
        'diubah di HP, pilihan alarmnya tetap',
        len(listrik) == 1 and listrik[0]['jam'] == '23:55' and listrik[0]['ingat'] == 'alarm',
        listrik,
    )

    # sakelar dan putuskan
    buka_atur(hp)
    hp.wait_for_selector('.sambungan li')
    ubahan = {'id': i, 'cari': 'beli santan', 'ganti': 'beli santan kental'}
    cek('mengubah ditolak selama belum dinyalakan', 'belum mengizinkan' in alat_ai(A, 'ubah_catatan', **ubahan)[1])
    hp.click('#sambung-ubah')
    tunggu(hp, "document.querySelector('#sambung-ubah')?.checked&&!document.querySelector('#sambung-ubah').disabled")
    hp.wait_for_timeout(300)
    cek('dinyalakan: perubahan tersimpan', 'tersimpan' in alat_ai(A, 'ubah_catatan', **ubahan)[1])
    sinkron(hp, laptop)
    cek(
        'catatan yang diubah AI sampai ke dua perangkat',
        all(isi(g)[i]['teks'].endswith('beli santan kental dan cabai') for g in (hp, laptop)),
        isi(hp)[i],
    )
    cek('dua sambungan tampil', hp.locator('.sambungan li').count() == 2)
    cek_tampilan(hp, 'tersambung', "[...document.querySelectorAll('dialog')].at(-1)")
    hp.click('#sambung-hari')
    tunggu(hp, "document.querySelector('#sambung-hari')?.checked&&!document.querySelector('#sambung-hari').disabled")
    hp.wait_for_timeout(300)
    cek('sakelar menyala: cerita harian terbaca', 'Makan rendang' in alat_ai(A, 'lihat_terbaru', jenis='hari')[1])
    buka_atur(laptop)
    laptop.wait_for_selector('#sambung-hari')
    cek('sakelarnya sama di perangkat lain', laptop.is_checked('#sambung-hari'))
    hp.click('#sambung-hari')
    hp.wait_for_timeout(500)
    cek('dimatikan lagi: tidak terbaca', 'belum mengizinkan' in alat_ai(A, 'lihat_terbaru', jenis='hari')[1])
    hp.context.set_offline(True)
    hp.click('#sambung-hari')
    hp.wait_for_selector('#kabar:visible')
    cek(
        'offline: sakelar kembali dan diberi tahu',
        not hp.is_checked('#sambung-hari') and 'internet' in hp.inner_text('#kabar'),
        hp.inner_text('#kabar'),
    )
    hp.context.set_offline(False)
    for n in (1, 0):
        tombol(hp, 'Putuskan Claude Uji').first.click()
        hp.locator('dialog.tanya').get_by_role('button', name='Putuskan', exact=True).click()
        tunggu(hp, f"document.querySelectorAll('.sambungan li').length==={n}")
    cek('diputus langsung mati', [alat_ai(x['access_token'], 'lihat_terbaru')[0] for x in (token, dua)] == [401, 401])
    cek('kembali ke cara menyambungkan', hp.locator('.langkah').is_visible())
    galat = hp.galat + laptop.galat + tamu.galat
    cek('tanpa galat', not galat, galat)

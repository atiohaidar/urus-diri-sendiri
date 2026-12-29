"""AI: kunci, privasi, obrolan, dan rapikan tulisan, dengan penyedia tiruan (test/tiruan_ai.py). Tidak butuh kunci asli.
ui_ai.py [folder] menyimpan tangkapan layar ke folder itu; ui_ai.py webkit / firefox menguji jalur utamanya di sana."""

from alat import *
import alat, json, tiruan_ai as t

LAIN = sys.argv[1] if sys.argv[1:] in (['webkit'], ['firefox']) else None
FOTO = sys.argv[1] if len(sys.argv) > 1 and not LAIN else None
HARI = time.strftime('%Y-%m-%d')


def potret(g, nama):
    if FOTO:
        g.wait_for_timeout(350)
        g.screenshot(path=f'{FOTO}/{nama}.png')


def tanya(g, s, tunggu_selesai=True):
    g.fill('#ob-teks', s)
    g.click('#ob-kirim')
    if tunggu_selesai:
        tunggu(g, "document.querySelector('#ob-kirim').textContent==='Kirim'", 15)


akhirnya = lambda g: g.locator('.ob-jawab').last.inner_text()
kirim = lambda: json.dumps([d for _, p, d in t.catat if d], ensure_ascii=False)


def nyalakan(g, kunci=t.KUNCI, penyedia=None):
    g.evaluate("import('/js/ai-atur.js').then(m=>m.bukaAturAi())")
    g.wait_for_selector('#ai-penyedia', state='attached')
    g.wait_for_timeout(150)
    if penyedia:
        if g.locator('#ai-penyedia').is_hidden():
            g.click('dialog summary')
        g.select_option('#ai-penyedia', penyedia)
    g.fill('#ai-kunci', kunci)
    g.click('dialog form .utama')


def isiContoh(g):
    kini = int(time.time() * 1000)
    c = lambda teks, **o: {'teks': teks, 'dibuat': kini, 'diubah': kini, **o}
    tulis(g, 'f1', 'folder', {'nama': 'Perjalanan'})
    tulis(g, 'f2', 'folder', {'nama': 'Sangat pribadi', 'tanpaAi': 1})
    tulis(
        g,
        'c1',
        'catatan',
        c('Liburan Bali\nKe Pantai Sanur bersama Rani, naik kereta lalu kapal.\n![](foto:gx1)', folder='f1'),
    )
    tulis(g, 'c2', 'catatan', c('Pantai rahasia-sampah', buang=kini))
    tulis(g, 'c3', 'catatan', c('Pantai rahasia-tanda', tanpaAi=1))
    tulis(g, 'c4', 'catatan', c('Pantai rahasia-folder', folder='f2'))
    tulis(g, 'c5', 'catatan', c('Belanja\nbeli susu bsk\n![](foto:gx2)\n* roti'))
    tulis(g, 'c6', 'catatan', c('Pantai rahasia-kunci', kunci={'a': 1}))
    tulis(g, 'hari-' + HARI, 'hari', {'berhasil': 'Lari pagi sampai garis pantai'})


if LAIN:
    with browser(LAIN) as b:
        # Tanpa pekerja layanan: di WebKit ia membuat permintaan lolos dari pembelokan, dan tes tidak boleh menghubungi siapa pun.
        a = perangkat(b, hp=LAIN == 'webkit', service_workers='block')
        a.context.route('https://api.anthropic.com/**', t.tiru)
        isiContoh(a)
        nyalakan(a)
        a.wait_for_selector('#tanya-mulai')
        a.keyboard.press('Escape')
        a.locator('[data-ke=tanya]:visible').click()
        tanya(a, 'pantai')
        cek(
            LAIN + ': menjawab dengan sumber',
            'Pantai Sanur' in akhirnya(a) and a.locator('.ob-sumber a').count() == 2,
            akhirnya(a),
        )
        cek(LAIN + ': yang rahasia tidak terkirim', 'rahasia-' not in kirim())
        tanya(a, 'putus')
        cek(LAIN + ': terputus', 'terputus' in akhirnya(a), akhirnya(a))
        buka(a, 'c5')
        a.click('#lain')
        a.get_by_role('button', name='Rapikan tulisan').click()
        a.wait_for_selector('dialog .dua-pilihan')
        a.locator('dialog .utama').click()
        a.wait_for_timeout(700)
        cek(LAIN + ': dirapikan', 'besok' in isi(a)['c5']['teks'], isi(a)['c5'])
        cek(LAIN + ': tidak ada galat', not a.galat, a.galat)
    sys.exit(0)
with sync_playwright() as p:
    b = p.chromium.launch(args=t.nyalakan())
    a = perangkat(b, hp=True, ignore_https_errors=True)
    isiContoh(a)
    # ---------- mati: tidak mengganggu ----------
    cek('AI mati: menunya tidak ada', a.locator('.bawah [data-ke=tanya]').is_hidden())
    buka(a, 'c5')
    a.click('#lain')
    m = a.inner_text('dialog.menu')
    cek('AI mati: menu catatan bersih', 'AI' not in m and 'Rapikan' not in m, m)
    a.keyboard.press('Escape')
    a.evaluate("location.hash='#/tanya'")
    a.wait_for_selector('.ob-awal')
    cek(
        'halaman Tanya tanpa kunci menawarkan persiapan',
        'AI belum menyala' in a.inner_text('#tanya') and a.locator('#ob-form').is_hidden(),
    )
    a.evaluate("location.hash='#/hari'")
    a.locator('.buka-atur:visible').click()
    cek('pengaturan jujur saat mati', 'tidak dikirim ke layanan lain' in a.inner_text('dialog'))
    potret(a, 'atur-hp')
    a.click('#atur-ai')
    a.wait_for_selector('#ai-kunci')
    d = a.locator('dialog').last
    cek(
        'penjelasannya lengkap',
        all(
            x in d.inner_text()
            for x in [
                'dikirim ke Anthropic',
                'catatan terkunci',
                'Jangan dibaca AI',
                '30 hari',
                'tidak disimpan',
                'Rp700 sampai Rp2.000',
                'Create Key',
            ]
        ),
    )
    cek(
        'pilihan penyedia dan model tidak menghalangi',
        a.locator('#ai-penyedia').is_hidden() and a.locator('#ai-model').is_hidden(),
    )
    potret(a, 'ai-atur-hp')
    a.click('dialog summary')
    a.select_option('#ai-penyedia', 'gemini')
    cek(
        'Gemini gratis diperingatkan',
        'petugasnya bisa ikut membaca' in d.inner_text()
        and d.get_by_role('button', name='Pilih catatan yang rahasia').count() == 2,
    )
    a.select_option('#ai-penyedia', 'anthropic')
    # ---------- kunci ----------
    a.fill('#ai-kunci', 'pendek')
    a.click('dialog form .utama')
    cek('kunci ngawur ditolak di tempat', a.locator('dialog .galat:visible').count() == 1 and not t.catat, t.catat)
    a.fill('#ai-kunci', 'sk-ant-salah-9999')
    a.click('dialog form .utama')
    a.wait_for_selector('dialog .galat:visible')
    x = a.inner_text('dialog .galat:visible')
    cek('kunci salah: pesannya jelas, kuncinya tidak tampil', 'ditolak Claude' in x and '9999' not in x, x)
    cek('kunci salah tidak disimpan', not a.evaluate("import('/js/simpan.js').then(s=>s.bacaMeta('ai'))"))
    a.context.set_offline(True)
    a.fill('#ai-kunci', t.KUNCI)
    a.click('dialog form .utama')
    tunggu(a, "/offline/i.test(document.querySelector('dialog .galat:not([hidden])')?.textContent)")
    a.context.set_offline(False)
    a.click('dialog form .utama')
    a.wait_for_selector('#tanya-mulai')
    cek('menyala, model bawaannya Opus', a.input_value('#ai-model') == 'claude-opus-5-6')
    cek('model lain dari akun ikut tampil', a.locator('#ai-model option').count() == 4)
    a.evaluate("import('/js/ai-atur.js').then(m=>m.muatAi())")
    model = lambda m: (
        a.select_option('#ai-model', m),
        a.wait_for_timeout(150),
        a.evaluate("import('/js/simpan.js').then(s=>s.bacaMeta('ai')).then(x=>x.per.anthropic.model)"),
    )[-1]
    cek(
        'ganti model tersimpan',
        [model('claude-lama-1'), model('claude-opus-5-6')] == ['claude-lama-1', 'claude-opus-5-6'],
    )
    cek('kuncinya tidak ada di halaman', t.KUNCI not in a.content())
    potret(a, 'ai-atur-nyala-hp')
    a.locator('dialog').last.get_by_role('button', name='Tutup').click()
    a.wait_for_timeout(150)
    x = a.inner_text('dialog')
    cek('pengaturan jujur saat menyala', 'dikirim ke Anthropic setiap kali' in x and 'Menyala' in x, x)
    a.keyboard.press('Escape')
    cek('belum ada isi yang terkirim', kirim() == '[]')
    # ---------- obrolan ----------
    a.click('.bawah [data-ke=tanya]')
    a.wait_for_selector('.ob-contoh')
    potret(a, 'tanya-awal-hp')
    tanya(a, 'pantai')
    x = akhirnya(a)
    cek('menjawab dari catatan', 'Pantai Sanur' in x and 'bersama Rani' in x, x)
    cek('kalimat pembukanya dibuang', 'kucari dulu' not in x)
    cek(
        'yang rahasia tidak pernah terkirim',
        'rahasia-' not in kirim() and 'Sangat pribadi' not in kirim() and 'gx1' not in kirim(),
        kirim()[-900:],
    )
    cek(
        'sumbernya disebut',
        a.locator('.ob-sumber a').all_inner_texts() == ['1\nLiburan Bali']
        or 'Liburan Bali' in a.inner_text('.ob-sumber'),
        a.inner_text('.ob-sumber'),
    )
    potret(a, 'tanya-hp')
    a.locator('.rujuk').first.click()
    a.wait_for_selector('#naskah:visible')
    cek(
        'sumber membuka catatannya',
        a.evaluate('location.hash') == '#/catatan/c1' and a.inner_text('#kembali').strip() == 'Tanya',
        a.inner_text('#kembali'),
    )
    a.click('#kembali')
    a.wait_for_selector('.ob-jawab')
    cek('kembali: obrolannya masih ada', 'Pantai Sanur' in akhirnya(a))
    tanya(a, 'unta')
    cek(
        'tidak ada di catatan: bilang tidak tahu',
        'tidak ada di catatan' in akhirnya(a) and a.locator('.ob-jawab').last.locator('.ob-sumber').count() == 0,
        akhirnya(a),
    )
    q = [d for _, p2, d in t.catat if d]
    cek('riwayat hanya bertambah', q[-1]['messages'][: len(q[0]['messages'])] == q[0]['messages'])
    tanya(a, 'minggu ini')
    x = akhirnya(a)
    cek(
        'check-in terbaca dan bisa dibuka',
        a.locator('.ob-jawab').last.locator(f'.ob-sumber a[href="#/hari/{HARI}"]').count() == 1,
        x,
    )
    cek(
        'nomor karangan tidak jadi tautan',
        '[77]' in x and a.locator('.ob-jawab').last.locator('.rujuk').count() == 1,
        x,
    )
    luar = []
    a.on('request', lambda r: 'jahat' in r.url and luar.append(r.url))
    tanya(a, 'jahat')
    w = a.locator('.ob-jawab').last
    cek(
        'jawaban jahat tampil sebagai teks biasa',
        '<img src=x' in w.inner_text()
        and w.locator('img, b, a:not(.polos)').count() == 0
        and not luar
        and a.title() == 'Urus Diri',
        w.inner_html(),
    )
    tanya(a, 'jadikan catatan')
    n = len(isi(a))
    cek(
        'usulan belum tersimpan',
        a.locator('.ob-usul').count() == 1 and not any('Rencana minggu' in str(v) for v in isi(a).values()),
    )
    potret(a, 'tanya-usul-hp')
    a.click('.ob-usul button')
    a.wait_for_selector('.ob-usul a')
    v = [v['teks'] for v in isi(a).values() if 'Rencana minggu' in v.get('teks', '')]
    cek(
        'tersimpan setelah ditekan, formatnya benar',
        len(isi(a)) == n + 1 and v == ['Rencana minggu depan\n- [ ] beli **tiket**\n- [ ] telepon ibu'],
        v,
    )
    a.locator('.ob-jawab').first.get_by_role('button', name='Jadikan catatan').click()
    a.wait_for_timeout(300)
    v = [v['teks'] for v in isi(a).values() if v.get('teks', '').startswith('pantai\n')]
    cek(
        'jawaban jadi catatan, nomornya diganti nama sumber',
        v
        == [
            'pantai\nKamu ke **Pantai Sanur** bersama Rani.\n\nYang kamu syukuri:\n\n- sampai garis\n- nomor karangan [77]\n\nDari: Liburan Bali, Check-in '
            + v[0].split('Check-in ')[-1]
        ],
        v,
    )
    # ---------- gagal dan berhenti ----------
    tanya(a, 'putus')
    x = akhirnya(a)
    cek(
        'jawaban terputus: yang sampai tetap tampil, bisa dicoba lagi',
        'Jawaban setengah' in x and 'terputus' in x and 'Coba lagi' in x,
        x,
    )
    potret(a, 'tanya-putus-hp')
    tanya(a, 'saldo')
    x = akhirnya(a)
    cek('saldo habis', 'habis' in x and 'Isi dulu' in x and 'Buka pengaturan AI' in x, x)
    a.evaluate("import('/js/ai.js').then(m=>{m.waktu.ulang=[50,50]})")
    n = len(t.catat)
    tanya(a, 'sibuk')
    cek('sibuk: dicoba tiga kali lalu bilang', 'sibuk' in akhirnya(a) and len(t.catat) == n + 3, akhirnya(a))
    a.context.set_offline(True)
    tanya(a, 'halo')
    cek('offline', 'offline' in akhirnya(a).lower(), akhirnya(a))
    a.context.set_offline(False)
    a.locator('.ob-galat button').last.click()
    tunggu(a, "document.querySelector('#ob-kirim').textContent==='Kirim'")
    cek('coba lagi berhasil', 'offline' not in akhirnya(a).lower(), akhirnya(a))
    tanya(a, 'panjang', False)
    a.wait_for_timeout(700)
    x = akhirnya(a)
    cek('jawaban mengalir', 'Paragraf 0' in x and a.inner_text('#ob-kirim') == 'Berhenti', x)
    a.click('#ob-kirim')
    tunggu(a, "document.querySelector('#ob-kirim').textContent==='Kirim'")
    x = akhirnya(a)
    cek('bisa dihentikan', 'Dihentikan' in x and 'Paragraf 11' not in x, x[-200:])
    a.wait_for_timeout(500)
    cek('sambungannya ikut ditutup', any(p2 == 'DITUTUP' for _, p2, _ in t.catat))
    # ---------- privasi berubah di tengah jalan ----------
    buka(a, 'c1')
    a.click('#lain')
    a.get_by_role('button', name='Jangan dibaca AI').click()
    a.wait_for_timeout(200)
    a.evaluate("location.hash='#/tanya'")
    a.wait_for_selector('.ob-awal')
    cek(
        'menandai catatan membersihkan obrolan',
        'Pantai Sanur' not in a.inner_text('#tanya') and 'dibersihkan' in a.inner_text('#tanya'),
    )
    t.catat.clear()
    tanya(a, 'pantai')
    cek(
        'di layar disebut kalau ada yang cocok tapi ditandai',
        'judul dan isinya tidak dikirim ke AI' in akhirnya(a) and 'Kamu tandai rahasia' not in kirim(),
        akhirnya(a),
    )
    cek('yang ditandai tidak terkirim lagi', 'naik kereta' not in kirim(), kirim()[-300:])
    buka(a, 'c4')
    a.click('#lain')
    m = a.inner_text('dialog.menu')
    cek('catatan di folder pribadi: tidak bisa dirapikan', 'Rapikan' not in m and 'Tidak dibaca AI' in m, m)
    a.keyboard.press('Escape')
    a.evaluate("import('/js/catatan.js').then(m=>m.pindahkan('c4'))")
    a.wait_for_selector('#kabar button')
    a.click('#kabar button')
    a.wait_for_timeout(200)
    cek('keluar dari folder pribadi: diberi tahu dan bisa ditandai', isi(a)['c4'].get('tanpaAi') == 1)
    tulis(a, 'c7', 'catatan', {'teks': 'Pantai titipan', 'folder': 'f2', 'dibuat': 1, 'diubah': 1})
    a.evaluate("import('/js/catatan.js').then(m=>{m.pilihMap('f2');location.hash='#/catatan'})")
    a.click('#map-lain')
    a.get_by_role('button', name='Hapus folder').click()
    a.locator('dialog .utama').click()
    a.wait_for_timeout(300)
    cek(
        'folder pribadi dihapus: tandanya pindah ke catatannya',
        isi(a)['c7'].get('tanpaAi') == 1 and 'folder' not in isi(a)['c7'],
        isi(a)['c7'],
    )
    a.evaluate("import('/js/ai-atur.js').then(m=>m.bukaAturAi())")
    a.click('#ai-rahasia')
    a.wait_for_selector('.daftar-rahasia')
    q = a.locator('.daftar-rahasia label')
    n0 = q.filter(has_text='Belanja').locator('input')
    n0.check()
    a.wait_for_timeout(200)
    potret(a, 'rahasia-hp')
    cek(
        'daftar rahasia: menandai tanpa membuka catatannya',
        isi(a)['c5'].get('tanpaAi') == 1
        and 'rahasia-kunci' not in a.locator('.daftar-rahasia').inner_text()
        and q.filter(has_text='rahasia-tanda').locator('input').is_checked(),
    )
    n0.uncheck()
    a.wait_for_timeout(200)
    cek('dan melepasnya', 'tanpaAi' not in isi(a)['c5'])
    a.keyboard.press('Escape')
    a.keyboard.press('Escape')
    a.wait_for_timeout(200)
    # ---------- rapikan ----------
    buka(a, 'c5')
    asli = isi(a)['c5']['teks']
    rapi = lambda: (a.click('#lain'), a.get_by_role('button', name='Rapikan tulisan').click())
    rapi()
    a.wait_for_selector('dialog .dua-pilihan')
    cek(
        'hasilnya diperlihatkan dulu, catatannya belum berubah',
        isi(a)['c5']['teks'] == asli and 'besok' in a.inner_text('dialog pre'),
        a.inner_text('dialog'),
    )
    cek('foto tidak dikirim', 'gx2' not in kirim())
    potret(a, 'rapikan-hp')
    a.get_by_role('button', name='Yang sekarang').click()
    cek('bisa dibandingkan', 'bsk' in a.inner_text('dialog pre'))
    a.locator('dialog .utama').click()
    a.wait_for_timeout(700)
    cek(
        'diganti, fotonya tetap',
        isi(a)['c5']['teks'] == 'Belanja\nbeli susu besok\n![](foto:gx2)\n- roti',
        isi(a)['c5']['teks'],
    )
    a.click('#kabar button')
    a.wait_for_timeout(700)
    cek('bisa diurungkan', isi(a)['c5']['teks'] == asli, isi(a)['c5']['teks'])
    a.click('#lain')
    a.get_by_role('button', name='Versi sebelumnya').click()
    a.wait_for_selector('.versi')
    a.wait_for_timeout(200)
    vs = a.evaluate("import('/js/simpan.js').then(s=>s.versi('c5')).then(v=>v.map(x=>x.teks))")
    cek('isi lama ada di Versi sebelumnya', asli in vs, vs)
    a.keyboard.press('Escape')
    rapi()
    a.wait_for_selector('dialog .dua-pilihan')
    tulis(a, 'c5', 'catatan', {**isi(a)['c5'], 'teks': 'Belanja\nPUTUS dari perangkat lain'})
    a.wait_for_timeout(300)
    a.locator('dialog .utama').click()
    a.wait_for_timeout(400)
    cek('catatan berubah sementara itu: tidak ditimpa', 'PUTUS' in isi(a)['c5']['teks'], isi(a)['c5']['teks'])
    rapi()
    a.wait_for_selector('dialog .galat')
    cek(
        'terputus: catatan tidak diganti',
        'tidak berubah' in a.inner_text('dialog') and a.locator('dialog .dua-pilihan').count() == 0,
    )
    a.keyboard.press('Escape')
    # ---------- penyedia lain ----------
    for k, nama in (('openai', 'ChatGPT'), ('gemini', 'Gemini')):
        nyalakan(a, 'kunci-salah-123', k)
        a.wait_for_selector('dialog .galat:visible')
        cek(nama + ': kunci salah', 'ditolak ' + nama in a.inner_text('dialog .galat:visible'))
        a.fill('#ai-kunci', t.KUNCI + k)
        a.click('dialog form .utama')
        a.wait_for_selector('#tanya-mulai')
        a.keyboard.press('Escape')
        t.catat.clear()
        a.evaluate("location.hash='#/tanya'")
        a.wait_for_selector('#ob-form:visible')
        tanya(a, 'minggu ini')
        cek(
            nama + ': menjawab dengan alat',
            a.locator('.ob-sumber').count() == 1 and len([1 for _, _, d in t.catat if d]) == 2,
            akhirnya(a),
        )
        tanya(a, 'unta')
        cek(nama + ': pertanyaan lanjutan', 'tidak ada di catatan' in akhirnya(a), akhirnya(a))
    # ---------- kunci tidak ke mana-mana ----------
    email = f'uji-{uuid.uuid4().hex[:8]}@uji.test'
    masuk(a, email, 'daftar')
    server = a.evaluate(
        "async()=>{const s=await import('/js/simpan.js');return JSON.stringify(await (await fetch('/api/sinkron?sejak=0',{headers:{'x-akun':s.meta.akun.id}})).json())}"
    )
    cek('kunci tidak sampai ke server', 'tiruan-0001' not in server and 'tanpaAi' in server)
    a.locator('.buka-atur:visible').first.click() if a.locator('.buka-atur:visible').count() else (
        a.evaluate("location.hash='#/hari'"),
        a.locator('.buka-atur:visible').click(),
    )
    with a.expect_download() as u:
        a.get_by_role('button', name='Unduh cadangan').click()
    cek('kunci tidak ikut cadangan', 'tiruan-0001' not in open(u.value.path(), encoding='utf-8').read())
    a.get_by_role('button', name='Keluar', exact=True).click()
    cek('diberi tahu kuncinya ikut dihapus', 'Kunci API' in a.inner_text('dialog.tanya'))
    a.locator('dialog.tanya .utama').click()
    a.wait_for_timeout(1500)
    a.wait_for_selector('.hampa-teks, .butir', state='attached')
    cek(
        'keluar akun: kunci terhapus, AI mati',
        not a.evaluate("import('/js/simpan.js').then(s=>s.bacaMeta('ai'))")
        and a.locator('.bawah [data-ke=tanya]').is_hidden(),
    )
    # menitipkan tulisan tanpa akun: kuncinya ikut disisihkan, lalu kembali
    tulis(a, 'cz', 'catatan', {'teks': 'tanpa akun', 'dibuat': 1, 'diubah': 1})
    nyalakan(a)
    a.wait_for_selector('#tanya-mulai')
    a.keyboard.press('Escape')
    x = a.evaluate(
        "async()=>{const s=await import('/js/simpan.js');await s.titipkan();const a=await s.bacaMeta('ai');await s.kosongkan();return [!!a,!!(await s.bacaMeta('ai'))]}"
    )
    cek('kunci orang tanpa akun tidak dipakai akun lain, dan kembali sesudahnya', x == [False, True], x)
    nyalakan_lagi = a.evaluate("import('/js/ai-atur.js').then(m=>m.bukaAturAi())")
    a.wait_for_selector('#tanya-mulai')
    a.get_by_role('button', name='Matikan AI').click()
    a.locator('dialog.tanya .utama').click()
    a.wait_for_selector('#ai-kunci')
    cek(
        'mematikan menghapus kunci',
        'tiruan-0001' not in json.dumps(a.evaluate("import('/js/simpan.js').then(s=>s.bacaMeta('ai'))")),
    )
    cek('tidak ada galat JavaScript', not a.galat, a.galat)
    # ---------- laptop ----------
    c = perangkat(b, ignore_https_errors=True)
    isiContoh(c)
    nyalakan(c)
    c.wait_for_selector('#tanya-mulai')
    potret(c, 'ai-atur-laptop')
    c.keyboard.press('Escape')
    c.click('.menu-atas [data-ke=tanya]')
    c.wait_for_selector('.ob-contoh')
    potret(c, 'tanya-awal-laptop')
    c.keyboard.type('pantai')
    c.keyboard.press('Enter')
    tunggu(c, "document.querySelector('.ob-sumber')")
    cek('laptop: Enter mengirim', 'Pantai Sanur' in akhirnya(c))
    tanya(c, 'minggu ini')
    potret(c, 'tanya-laptop')
    c.evaluate("pasangTema('gelap')")
    potret(c, 'tanya-laptop-gelap')
    buka(c, 'c5')
    c.click('#lain')
    potret(c, 'menu-laptop-gelap')
    c.get_by_role('button', name='Rapikan tulisan').click()
    c.wait_for_selector('.dua-pilihan')
    potret(c, 'rapikan-laptop-gelap')
    c.keyboard.press('Escape')
    if FOTO:
        g = perangkat(b, hp=True, ignore_https_errors=True)
        isiContoh(g)
        g.evaluate("pasangTema('gelap')")
        nyalakan(g)
        g.wait_for_selector('#tanya-mulai')
        potret(g, 'ai-atur-hp-gelap')
        g.keyboard.press('Escape')
        g.click('.bawah [data-ke=tanya]')
        tanya(g, 'minggu ini')
        tanya(g, 'jadikan catatan')
        potret(g, 'tanya-hp-gelap')
    cek('laptop: tidak ada galat JavaScript', not c.galat, c.galat)
    b.close()
sys.exit(1 if alat.gagal else 0)

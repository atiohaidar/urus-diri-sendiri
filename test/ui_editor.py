from alat import *
import json

with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    g = perangkat(b)
    k = g.keyboard
    g.evaluate("location.hash='#/catatan'")
    cek('sapaan muncul', 'Contoh catatan' in g.inner_text('#butir'))
    g.click('#baru')
    k.type('Belanja')
    k.press('Enter')
    k.type('[] susu')
    k.press('Enter')
    k.type('roti')
    k.press('Enter')
    k.press('Tab')
    k.type('tawar')
    k.press('Enter')
    k.press('Enter')
    k.press('Enter')
    k.type('catatan biasa')
    cek(
        'ceklis, menjorok, keluar daftar',
        layar(g) == ['p:Belanja', 'c:susu', 'c:roti', 'c1:tawar', 'p:catatan biasa'],
        layar(g),
    )
    kotak = g.locator('#editor [data-t=c]').first.bounding_box()
    g.mouse.click(kotak['x'] + 10, kotak['y'] + 14)
    cek('ketuk kotak ceklis', layar(g)[1] == 'cx:susu', layar(g))
    k.press('Control+z')
    cek('urungkan', layar(g)[1] == 'c:susu', layar(g))
    k.press('Control+Shift+z')
    cek('ulangi', layar(g)[1] == 'cx:susu', layar(g))
    akhir(g)
    k.press('Enter')
    k.press('Control+b')
    k.type('tebal')
    k.press('Control+b')
    k.type(' tidak')
    g.wait_for_timeout(500)
    teks = lambda: next(v['teks'] for v in isi(g).values() if v.get('teks', '').startswith('Belanja'))
    cek(
        'format tersimpan',
        teks() == 'Belanja\n- [x] susu\n- [ ] roti\n  - [ ] tawar\ncatatan biasa\n**tebal** tidak',
        teks(),
    )
    cek('judul di daftar', g.inner_text('#tab a[aria-current]') == 'Belanja', g.inner_text('#butir'))
    g.reload()
    g.wait_for_selector('#editor > div')
    cek(
        'tetap ada setelah dimuat ulang',
        layar(g)[-1] == 'p:tebal tidak' and g.locator('#editor b').inner_text() == 'tebal',
        layar(g),
    )

    # sambung, hapus lintas baris, ganti pilihan
    g.click('#baru')
    k.type('satu')
    k.press('Enter')
    k.type('dua')
    k.press('Enter')
    k.type('tiga')
    k.press('Home')
    k.press('Backspace')
    cek('sambung dua baris', layar(g) == ['p:satu', 'p:duatiga'], layar(g))
    k.press('Enter')
    cek('belah baris', layar(g) == ['p:satu', 'p:dua', 'p:tiga'], layar(g))
    g.evaluate(
        "()=>{const e=document.querySelector('#editor').children;getSelection().setBaseAndExtent(e[0].firstChild,3,e[2].firstChild,3)}"
    )
    k.type('X')
    cek('ketik menimpa beberapa baris', layar(g) == ['p:satXa'], layar(g))
    k.press('Control+z')
    cek('urungkan timpaan', layar(g) == ['p:satu', 'p:dua', 'p:tiga'], layar(g))
    k.press('Control+a')
    k.press('Backspace')
    cek('hapus semua', layar(g) == ['p:'], layar(g))

    # tempel
    def tempel(html, polos):
        g.evaluate(
            """([h,p])=>{const d=new DataTransfer();if(h)d.setData('text/html',h);d.setData('text/plain',p);const e=new Event('paste',{bubbles:true,cancelable:true});Object.defineProperty(e,'clipboardData',{value:d});document.querySelector('#editor').dispatchEvent(e)}""",
            [html, polos],
        )

    tempel(
        '<h1>Resep</h1><p>Bahan <b>utama</b>:</p><ul><li>telur</li><li>gula<ul><li>aren</li></ul></li></ul><ol><li>kocok</li></ol><script>window.jahat=1</script><img src=x onerror="window.jahat=1">',
        'x',
    )
    cek(
        'tempel dari web',
        layar(g) == ['j:Resep', 'p:Bahan utama:', 'l:telur', 'l:gula', 'l1:aren', 'n:kocok'],
        layar(g),
    )
    cek('skrip tempelan tidak jalan', g.evaluate('window.jahat') is None)
    k.press('Enter')
    k.press('Enter')
    tempel('', 'baris a\nbaris b')
    cek('tempel teks biasa', layar(g)[-2:] == ['p:baris a', 'p:baris b'], layar(g))
    k.press('ArrowLeft')
    tempel('', 'ZZ')
    cek('tempel di tengah kata', layar(g)[-1] == 'p:baris ZZb', layar(g))
    k.type('!')
    cek('kursor sesudah tempelan', layar(g)[-1] == 'p:baris ZZ!b', layar(g))

    # salin–tempel sendiri
    k.press('Control+a')
    d = g.evaluate(
        """()=>{const d=new DataTransfer();const e=new Event('copy',{bubbles:true,cancelable:true});Object.defineProperty(e,'clipboardData',{value:d});document.querySelector('#editor').dispatchEvent(e);return [d.getData('text/html'),d.getData('text/plain')]}"""
    )
    lama = layar(g)
    g.click('#baru')
    tempel(*d)
    cek('salin antar catatan sama persis', layar(g) == lama, [d[0][:200], layar(g), lama])

    # foto
    g.click('#baru')
    k.type('Liburan')
    k.press('Enter')
    g.set_input_files('#pilih-foto', 'public/ikon-512.png')
    g.wait_for_selector('#editor img[src^=blob]')
    k.type('di pantai')
    cek('foto masuk', [x[0] for x in layar(g)] == ['p', 'f', 'p'] and layar(g)[-1] == 'p:di pantai', layar(g))
    k.press('Home')
    k.press('Backspace')
    cek('hapus foto dengan backspace', layar(g) == ['p:Liburan', 'p:di pantai'], layar(g))

    # baris berawalan tanda tetap apa adanya, tag HTML tetap teks
    g.click('#baru')
    k.type('<b>bukan</b> *html* \\ ya')
    g.wait_for_timeout(400)
    g.reload()
    g.wait_for_selector('#editor > div')
    cek('huruf khusus utuh', layar(g) == ['p:<b>bukan</b> *html* \\ ya'], layar(g))
    # ketuk ruang kosong di bawah daftar: baris baru, bukan menempel di kata terakhir
    g.click('#baru')
    k.type('Belanja')
    k.press('Enter')
    g.click('#alat [data-a=c]')
    k.type('gula')
    g.click('#kertas', position={'x': 200, 'y': 420})
    k.type('vanili')
    g.wait_for_timeout(400)
    cek('ketuk di bawah daftar memulai butir baru', layar(g) == ['p:Belanja', 'c:gula', 'c:vanili'], layar(g))
    # catatan kosong tidak ditinggal
    g.click('#kembali')
    g.evaluate("location.hash='#/catatan'")
    g.wait_for_timeout(200)
    n = g.locator('#butir .butir').count()
    g.click('#baru')
    k.type('a')
    g.wait_for_timeout(350)
    k.press('Backspace')
    g.click('#kembali')
    g.wait_for_timeout(300)
    cek('catatan kosong dibersihkan', g.locator('#butir .butir').count() == n, [n, g.locator('#butir .butir').count()])
    # cari
    k.press('Control+k')
    k.type('gula aren')
    g.wait_for_timeout(200)
    cek('cari semua kata', g.locator('#butir .butir').count() == 2, g.inner_text('#butir'))
    cek('tanpa galat', not g.galat, g.galat)

"""Cari di dalam satu catatan."""

from alat import *

with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    g = perangkat(b, hp=True)
    k = g.keyboard
    J = lambda: g.inner_text('#cari-jumlah')
    isi1 = (
        'Resep panjang\n'
        + '\n'.join(f'baris {i} biasa' for i in range(120))
        + '\nMasukkan **gu**la aren\n'
        + '\n'.join(f'lagi {i}' for i in range(80))
        + '\n- [ ] beli Gula pasir\ngula gula'
    )
    tulis(g, 'c1', 'catatan', {'teks': isi1, 'dibuat': 1, 'diubah': 1})
    buka(g, 'c1')
    g.click('#lain')
    g.get_by_role('button', name='Cari di catatan ini').click()
    k.type('gula')
    cek('jumlah temuan, termasuk lintas tebal', J() == '1 dari 4', J())
    tampak = lambda: g.evaluate(
        "()=>{const w=document.querySelector('#kertas').getBoundingClientRect(),r=[...CSS.highlights.get('cari-kini')][0].getBoundingClientRect();return r.top>=w.top&&r.bottom<=w.bottom}"
    )
    cek('temuan pertama tergulir ke layar', tampak())
    k.press('Enter')
    cek('berikutnya', J() == '2 dari 4' and tampak(), J())
    g.click('#cari-naik')
    g.click('#cari-naik')
    cek('memutar ke belakang', J() == '4 dari 4', J())
    g.fill('#cari-dalam', 'tidakada')
    cek('tidak ada', J() == 'Tidak ada', J())
    g.fill('#cari-dalam', 'pasir')
    k.press('Escape')
    k.type('!')
    cek('Esc menaruh kursor di temuan', any(x == 'c:beli Gula pasir!' for x in layar(g)), layar(g)[-3:])
    cek('bilah tertutup', g.locator('#cari-bilah').is_hidden())
    g.wait_for_timeout(400)
    cek('isi tidak berubah selain ketikan', isi(g)['c1']['teks'] == isi1.replace('pasir', 'pasir!'))
    k.press('Control+f')
    cek('Ctrl+F membuka', g.locator('#cari-bilah').is_visible())
    g.click('#kembali')
    g.evaluate("location.hash='#/catatan'")
    g.fill('#cari', 'gula')
    g.wait_for_timeout(200)
    g.locator('#butir .butir').first.click()
    g.wait_for_selector('#cari-bilah:visible')
    cek('dari hasil cari langsung ke kata', J() == '1 dari 4' and tampak(), J())
    cek('tanpa galat', not g.galat, g.galat)

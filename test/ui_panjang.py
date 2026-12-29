"""Catatan sangat panjang di HP lambat: CPU diperlambat, lalu diukur waktu dari ketukan sampai layar berubah.
Pakai: python test/ui_panjang.py [jumlah baris] [kali lambat]"""

from alat import *

baris = int(sys.argv[1]) if len(sys.argv) > 1 else 2000
lambat = int(sys.argv[2]) if len(sys.argv) > 2 else 6


def med(a):
    a = sorted(a)
    return a[len(a) // 2] if a else 0


def p95(a):
    a = sorted(a)
    return a[min(len(a) - 1, int(len(a) * 0.95))] if a else 0


with browser() as b:
    g = perangkat(b, hp=True)
    k = g.keyboard
    kal = 'Ini kalimat yang cukup biasa untuk sebuah catatan kuliah'
    T = 'Catatan panjang\n' + '\n'.join(
        ('- [ ] ' if i % 7 == 3 else '- ' if i % 5 == 0 else '# ' if i % 40 == 0 else '')
        + (f'**bagian {i}** ' if i % 9 == 0 else f'{i} ')
        + (kal if i % 11 else '')
        for i in range(baris)
    )
    tulis(g, 'c1', 'catatan', {'teks': T, 'dibuat': 1, 'diubah': 1})
    for i in range(300):
        tulis(g, f'x{i}', 'catatan', {'teks': f'Catatan {i}\n' + kal, 'dibuat': 1, 'diubah': i + 2}) if i < 40 else None
    c = g.context.new_cdp_session(g)
    c.send('Emulation.setCPUThrottlingRate', {'rate': lambat})
    buka1 = g.evaluate(
        "async()=>{const t=performance.now();location.hash='#/catatan/c1';await new Promise(r=>addEventListener('hashchange',r,{once:true}));await new Promise(r=>requestAnimationFrame(()=>setTimeout(r)));return Math.round(performance.now()-t)}"
    )
    g.evaluate("""()=>{window.E=[];window.LT=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>E.push([e.name,Math.round(e.duration),Math.round(e.processingEnd-e.processingStart)]))).observe({type:'event',durationThreshold:16});
      new PerformanceObserver(l=>l.getEntries().forEach(e=>LT.push(Math.round(e.duration)))).observe({type:'longtask'})}""")

    def ukur(nama, kerja, ev, batas):
        g.wait_for_timeout(600)
        g.evaluate('E.length=LT.length=0')
        kerja()
        g.wait_for_timeout(900)
        d = [x[1] for x in g.evaluate('E') if x[0] in ev]
        lt = g.evaluate('LT')
        m, p = med(d) if d else 16, p95(d) if d else 16
        cek(f'{nama}: biasanya {m} ms, terburuk {p} ms (tugas terpanjang {max(lt or [0])} ms)', p <= batas, d[-15:])

    def taruh(n):
        g.evaluate(
            "n=>{const e=document.querySelector('#editor');e.focus();const b=e.children[n];b.scrollIntoView({block:'center'});const s=getSelection();s.selectAllChildren(b);s.collapseToEnd()}",
            n,
        )

    cek(f'{baris} baris, {len(T) // 1000} ribu huruf, CPU {lambat}x lebih lambat: buka {buka1} ms', buka1 < 2500, buka1)
    taruh(5)
    ukur(
        'ketik begitu terbuka',
        lambda: [k.type(x, delay=0) or g.wait_for_timeout(110) for x in ' halo semua'],
        ('keydown', 'keypress', 'input', 'beforeinput'),
        200,
    )
    cek(
        'semua baris ikut tersimpan walau belum tampil',
        g.evaluate("import('/js/simpan.js').then(m=>m.semua.get('c1').isi.teks.split('\\n').length)") == baris + 1,
    )
    tunggu(g, "!document.querySelector('.nanti')", 40)
    taruh(baris // 2)
    ukur(
        'ketik di tengah',
        lambda: [k.type(x, delay=0) or g.wait_for_timeout(110) for x in ' halo semua ini'],
        ('keydown', 'keypress', 'input', 'beforeinput'),
        200,
    )
    ukur(
        'Enter',
        lambda: [k.press('Enter') or g.wait_for_timeout(200) for _ in range(4)],
        ('keydown', 'beforeinput'),
        250,
    )
    ukur(
        'hapus baris',
        lambda: [k.press('Backspace') or g.wait_for_timeout(200) for _ in range(4)],
        ('keydown', 'beforeinput'),
        250,
    )
    g.evaluate(
        "()=>{const x=document.querySelectorAll('#editor [data-t=c]');x[x.length>>1].scrollIntoView({block:'center'})}"
    )
    kot = g.evaluate(
        "()=>{const x=document.querySelectorAll('#editor [data-t=c]'),r=x[x.length>>1].getBoundingClientRect();return [r.left+10,r.top+14]}"
    )
    ukur(
        'centang',
        lambda: [g.mouse.click(*kot) or g.wait_for_timeout(300) for _ in range(4)],
        ('click', 'pointerup'),
        250,
    )
    ukur('urungkan', lambda: [k.press('Control+z') or g.wait_for_timeout(300) for _ in range(3)], ('keydown',), 350)
    k.press('Control+f')
    ukur('cari', lambda: [k.type(x) or g.wait_for_timeout(250) for x in 'kul'], ('keydown', 'keypress', 'input'), 400)
    k.press('Escape')
    gul = g.evaluate(
        """async()=>{const k=document.querySelector('#kertas');k.scrollTop=0;const d=[];let l=performance.now();for(let i=0;i<90;i++){k.scrollTop+=140;await new Promise(requestAnimationFrame);const n=performance.now();d.push(n-l);l=n}d.sort((a,b)=>a-b);return [Math.round(d[45]),Math.round(d[85])]}"""
    )
    cek(f'gulir: biasanya {gul[0]} ms per gambar, terburuk {gul[1]} ms', gul[1] < 100, gul)
    g.wait_for_timeout(600)
    harap = layar(g)
    c.send('Emulation.setCPUThrottlingRate', {'rate': 1})
    g.reload()
    g.wait_for_selector('#editor > div')
    cek('isi utuh setelah dimuat ulang', layar(g) == harap)
    cek('tanpa galat', not g.galat, g.galat)

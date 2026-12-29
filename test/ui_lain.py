from alat import *


def selesai(g):
    # tunggu putaran sinkron yang berjalan benar-benar tuntas: kunci tab dilepas dan tidak ada sisa
    g.evaluate("""async()=>{const [m,s]=await Promise.all([import('/js/sinkron.js'),import('/js/simpan.js')]);const t=Date.now();
      while(Date.now()-t<40000){await new Promise(r=>setTimeout(r,100));const k=await navigator.locks.query();if(!k.held.length&&!k.pending.length&&m.status.kode==='beres'&&s.meta.sampai&&!await s.jumlahKotor())return}throw Error('belum selesai '+JSON.stringify(m.status))}""")


with browser() as b:
    # offline penuh
    g = perangkat(b, hp=True)
    g.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    g.wait_for_timeout(300)
    g.context.set_offline(True)
    g.reload()
    g.wait_for_selector('.butir', state='attached')
    cek('terbuka tanpa internet', 'Contoh catatan' in g.inner_text('#butir'))
    g.click('#baru-hp')
    g.keyboard.type('ditulis offline')
    g.click('#kembali')
    g.wait_for_timeout(300)
    cek('menulis tanpa internet', 'ditulis offline' in g.inner_text('#butir'), g.inner_text('#butir'))
    g.reload()
    g.wait_for_selector('.butir', state='attached')
    cek('tetap ada setelah ditutup', 'ditulis offline' in g.inner_text('#butir'))
    g.go_back()
    g.context.set_offline(False)

    # hari ini, tepat setelah tengah malam WIB (versi lama menganggapnya masih kemarin karena memakai UTC)
    h = b.new_context(viewport={'width': 390, 'height': 800}, timezone_id='Asia/Jakarta', locale='id-ID').new_page()
    h.set_default_timeout(8000)
    h.clock.install(time='2026-12-27T22:30:00Z')  # 28 Des 05.30 WIB
    h.goto(URL + '/#/hari')
    h.wait_for_selector('#h-tugas-baru')
    cek('tanggal setempat', '28 Desember' in h.inner_text('#h-tanggal'), h.inner_text('#h-tanggal'))
    h.fill('#h-tugas-baru', 'bayar listrik')
    h.press('#h-tugas-baru', 'Enter')
    h.fill('#h-tugas-baru', 'cuci motor')
    h.press('#h-tugas-baru', 'Enter')
    h.get_by_label('bayar listrik', exact=True).click()
    h.wait_for_timeout(200)
    h.get_by_role('button', name='Tambah', exact=True).click()
    h.get_by_label('Nama rutin').fill('Olahraga')
    h.get_by_label('Jam').fill('05:30')
    h.get_by_role('button', name='Simpan').click()
    h.locator('#h-rutin input').check()
    h.clock.run_for(1000)
    h.evaluate(
        "import('/js/simpan.js').then(m=>{const i='hari-2026-12-28';return m.tulis(i,'hari',{...m.semua.get(i)?.isi,besok:'tidur lebih awal'})})"
    )
    h.get_by_role('button', name='Ubah tugas cuci motor').click()
    h.fill('dialog input[type=time]', '16:30')
    h.locator('dialog .utama').click()
    h.wait_for_timeout(150)
    cek(
        'jam tugas tampil',
        h.locator('#h-tugas time').all_inner_texts() == ['16:30'],
        h.locator('#h-tugas time').all_inner_texts(),
    )
    cek(
        'tugas selesai turun ke bawah',
        h.locator('#h-tugas li span').all_inner_texts() == ['cuci motor', 'bayar listrik'],
        h.locator('#h-tugas li span').all_inner_texts(),
    )
    h.clock.fast_forward(20 * 3600_000)
    h.wait_for_timeout(200)
    cek('lewat tengah malam pindah hari', '29 Desember' in h.inner_text('#h-tanggal'), h.inner_text('#h-tanggal'))
    cek(
        'tugas belum selesai terbawa',
        h.locator('#h-tugas li span').all_inner_texts() == ['cuci motor'],
        h.locator('#h-tugas li span').all_inner_texts(),
    )
    cek('niat kemarin muncul', 'tidur lebih awal' in h.inner_text('#h-kecil'))
    h.locator('#h-rutin input').check()
    h.clock.run_for(300)
    h.wait_for_timeout(300)
    cek('hitungan berturut-turut', '2×' in h.inner_text('#h-rutin'), h.inner_text('#h-rutin'))

    # pindahan dari aplikasi lama
    lama = {
        'notes': [
            {
                'id': 'n1',
                'title': 'Ide',
                'content': '<p>Halo <strong>dunia</strong></p><ol><li data-list="bullet">satu</li><li data-list="checked">dua</li></ol>',
                'category': 'Kerja',
                'createdAt': '2026-01-01T00:00:00Z',
                'updatedAt': '2026-01-02T00:00:00Z',
            }
        ],
        'priorities': [{'id': 'p1', 'text': 'tugas lama', 'completed': False, 'updatedAt': '2026-01-01T00:00:00Z'}],
        'habits': [{'id': 'h1', 'name': 'Baca', 'frequency': 'daily', 'createdAt': '2026-01-01T00:00:00Z'}],
        'habitLogs': [{'id': 'x', 'habitId': 'h1', 'date': '2026-01-03', 'completed': True}],
        'routines': [{'id': 'r1', 'activity': 'Subuh', 'startTime': '04:30'}],
        'reflections': [
            {'id': 'f', 'date': '2026-01-03T11:00:00Z', 'winOfDay': 'menang', 'hurdle': '', 'smallChange': 'x'}
        ],
        'logs': [],
    }
    p = perangkat(b)
    n1 = p.evaluate("j=>import('/js/impor.js').then(m=>m.imporLama(j))", lama)
    n2 = p.evaluate("j=>import('/js/impor.js').then(m=>m.imporLama(j))", lama)
    d = isi(p)
    cek(
        'impor cadangan lama',
        d['l-n1']['teks'] == 'Ide\nHalo **dunia**\n- satu\n- [x] dua'
        and d['hari-2026-01-03'] == {'berhasil': 'menang', 'hambatan': '', 'besok': 'x', 'cek': {'l-h1': 1}},
        [d.get('l-n1'), d.get('hari-2026-01-03')],
    )
    cek('impor dua kali tidak menggandakan', n1 > 0 and n2 == 0, [n1, n2])

    # performa: 5.000 catatan
    p.evaluate("""()=>new Promise(ok=>{const r=indexedDB.open('urus-diri-2');r.onsuccess=()=>{const t=r.result.transaction('rekaman','readwrite'),s=t.objectStore('rekaman');
      for(let i=0;i<5000;i++)s.put({id:'p'+i,jenis:'catatan',rev:0,kotor:1,isi:{teks:'Catatan '+i+'\\n'+('kata nomor '+i+' ').repeat(60),dibuat:1e12+i*1e6,diubah:1.7e12+i*1e6}});t.oncomplete=()=>{r.result.close();ok()}}})""")
    p.reload()
    p.wait_for_selector('.butir', state='attached')
    print(
        '      buka aplikasi, 5.000 catatan:',
        p.evaluate('Math.round(performance.now())'),
        'ms (batas atas, termasuk jeda alat uji)',
    )
    ukur = lambda js: p.evaluate(
        'async()=>{const a=[];for(let i=0;i<7;i++){const t=performance.now();await('
        + js
        + ')(i);document.body.offsetHeight;a.push(performance.now()-t)}return +a.sort((x,y)=>x-y)[3].toFixed(1)}'
    )
    pindah = ukur(
        "async i=>{location.hash='#/catatan/p'+(4000+i);await new Promise(r=>addEventListener('hashchange',r,{once:true}))}"
    )
    cek(f'pindah catatan {pindah} ms', pindah < 60, pindah)
    cari = (
        ukur(
            "async i=>{const c=await import('/js/catatan.js');const k=document.querySelector('#cari');k.value='nomor 49'+i;k.dispatchEvent(new Event('input'));await new Promise(r=>setTimeout(r,60));}"
        )
        - 60
    )
    cek(f'cari di 5.000 catatan ~{cari:.0f} ms', cari < 100, cari)
    gambar = ukur("async()=>(await import('/js/catatan.js')).gambarDaftar()")
    cek(f'gambar ulang daftar {gambar} ms', gambar < 50, gambar)
    email = f'besar{uuid.uuid4().hex[:8]}@uji.test'
    t = time.time()
    p.evaluate("([e,s])=>import('/js/sinkron.js').then(m=>m.masuk('daftar',e,s))", [email, SANDI])
    selesai(p)
    print(f'      kirim 5.000 catatan: {time.time() - t:.1f} s')
    q = perangkat(b)
    t = time.time()
    q.evaluate("([e,s])=>import('/js/sinkron.js').then(m=>m.masuk('masuk',e,s))", [email, SANDI])
    selesai(q)
    cek('5.000 catatan lengkap di perangkat baru', len(isi(q)) >= 5000, len(isi(q)))
    print(f'      tarik 5.000 catatan ke perangkat baru: {time.time() - t:.1f} s')
    byte = []
    q.on('response', lambda r: '/api/sinkron' in r.url and byte.append(len(r.body())))
    sinkron(q)
    q.wait_for_timeout(300)
    byte.clear()
    sinkron(q)
    q.wait_for_timeout(300)
    cek(f'sinkron tanpa perubahan {max(byte) if byte else 0} byte', byte and max(byte) < 200, byte)
    for x in (g, p, q):
        cek('tanpa galat', not x.galat, x.galat)

"""Uji kekacauan: tiga perangkat menulis bergantian sambil sinyal putus, jawaban server hilang, aplikasi ditutup mendadak,
dan catatan dirapikan AI (penyedia tiruan) lalu kadang diurungkan.
Setiap tulisan punya kode unik. Di akhir, semua kode harus ada tepat satu kali di semua perangkat.
Pakai: python test/ui_kacau.py [benih] [detik]"""

from alat import *
import random, collections, re, tiruan_ai as t_ai

benih = int(sys.argv[1]) if len(sys.argv) > 1 else 1
lama = int(sys.argv[2]) if len(sys.argv) > 2 else 40
R = random.Random(benih)
hitung = collections.Counter()
SISIP = """async([i,k,p,ujung])=>{const s=await import('/js/simpan.js');const r=s.semua.get(i);if(!r)return false;const b=r.isi.teks.split('\\n');
  if(ujung){const n=1+Math.floor(p*(b.length-1));if(b.length>1)b[n]+=' '+k;else b.push(k)}else b.splice(1+Math.floor(p*b.length),0,k);
  await s.tulis(i,'catatan',{...r.isi,teks:b.join('\\n'),diubah:Date.now()});return true}"""


# AI tiruan mengubah hampir setiap baris, dan kadang urutannya, tapi tidak membuang kata.
def rencana(d):
    baris = re.search(r'<catatan>\n([\s\S]*)\n</catatan>', t_ai.terakhir(d)[0]).group(1).split('\n')
    badan = [x if x.startswith('- ') else '- ' + x for x in baris[1:] if x.strip()]
    if URUT and R.random() < 0.3:
        badan.reverse()
    return '\n'.join(baris[:1] + badan), None, 'biasa'


URUT = len(sys.argv) > 3 and sys.argv[3] == 'urut'
t_ai.rencana = rencana


def nyalakan(g):
    g.evaluate(
        "k=>import('/js/simpan.js').then(s=>s.tulisMeta('ai',{aktif:'anthropic',hari:true,per:{anthropic:{kunci:k,model:'claude-opus-5-6',daftar:[]}}})).then(()=>import('/js/ai-atur.js')).then(m=>m.muatAi())",
        t_ai.KUNCI,
    )


def dirapikan(g, i, sela):
    g.evaluate("i=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());location.hash='#/catatan/'+i}", i)
    g.wait_for_timeout(60)
    g.click('#lain')
    g.get_by_role('button', name='Rapikan tulisan').click()
    g.wait_for_selector('dialog .dua-pilihan, dialog .galat, dialog .versi p:not([role=status])', timeout=4000)
    if R.random() < 0.5:
        sela()  # perangkat lain menulis selagi hasilnya diperiksa
    if g.locator('dialog .dua-pilihan').count() == 0:
        hitung['rapikan gagal'] += 1
    else:
        g.locator('dialog .utama').click()
        g.wait_for_timeout(120)
        if 'dirapikan.' not in g.inner_text('#kabar'):
            hitung['rapikan batal karena berubah'] += 1
        else:
            hitung['dirapikan'] += 1
            if R.random() < 0.4:
                sela()
                g.wait_for_timeout(R.choice([0, 400]))
                g.click('#kabar button')
                hitung['diurungkan'] += 1
    g.evaluate("()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());location.hash='#/catatan'}")


with sync_playwright() as p:
    b = p.chromium.launch(args=t_ai.nyalakan())
    email = f'kacau{uuid.uuid4().hex[:8]}@uji.test'
    G = []
    putus = [False] * 3
    rusak = [0.0] * 3
    for n in range(3):
        g = perangkat(b, service_workers='block', ignore_https_errors=True)
        masuk(g, email, 'masuk' if n else 'daftar')
        nyalakan(g)
        G.append(g)

        def ganggu(route, _, n=n):
            x = R.random()
            if x < rusak[n] / 2:
                hitung['permintaan gagal'] += 1
                return route.abort()
            if x < rusak[n]:  # server sudah menyimpan, tapi jawabannya hilang
                try:
                    route.fetch()
                except Exception:
                    pass
                hitung['jawaban hilang'] += 1
                return route.abort()
            route.continue_()

        g.context.route('**/api/sinkron*', ganggu)
    ids = [f'k{i}-{uuid.uuid4().hex[:6]}' for i in range(4)]
    for i in ids:
        tulis(G[0], i, 'catatan', {'teks': 'Judul ' + i, 'dibuat': 1, 'diubah': 1})
    sinkron(*G)
    kode, tugas, centang = {}, [], []
    H = 'hari-2026-10-05'
    t = time.time()
    u = 0
    rusak = [0.35] * 3
    while time.time() - t < lama:
        n = R.randrange(3)
        g = G[n]
        x = R.random()
        u += 1

        def tulisan(g, i, k):
            if g.evaluate(SISIP, [i, k, R.random(), R.random() < 0.4]):
                kode[k] = i
                hitung['tulisan'] += 1

        if x < 0.56:
            tulisan(g, R.choice(ids), f'T{u}x')
        elif x < 0.62:
            i = R.choice(ids)
            m = [0]

            def sela():
                m[0] += 1
                h = G[(n + 1) % 3]
                tulisan(h, i, f'S{u}x{m[0]}')
                h.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
                g.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
                g.wait_for_timeout(150)

            dirapikan(g, i, sela)
        elif x < 0.70:
            k = f't{u}-{benih}-{email[5:13]}'
            tulis(g, k, 'tugas', {'teks': k, 'tanggal': '2026-10-05', 'selesai': None, 'dibuat': u})
            tugas.append(k)
        elif x < 0.78:
            k = f'r{u}'
            g.evaluate(
                "async([h,k])=>{const s=await import('/js/simpan.js');const i=s.semua.get(h)?.isi||{};await s.tulis(h,'hari',{...i,cek:{...i.cek,[k]:1}})}",
                [H, k],
            )
            centang.append(k)
        elif x < 0.90:
            putus[n] = not putus[n]
            g.context.set_offline(putus[n])
            hitung['sinyal putus/nyambung'] += 1
        elif x < 0.94 and not putus[n]:
            try:
                g.reload(wait_until='commit')
                g.wait_for_selector('.butir', state='attached')
                hitung['ditutup mendadak'] += 1
            except Exception as e:
                print('muat ulang:', str(e)[:80])
        else:
            g.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
    rusak = [0.0] * 3
    for g in G:
        g.context.set_offline(False)
    sinkron(*G)
    sinkron(*G)
    rev = lambda g: g.evaluate(
        "import('/js/simpan.js').then(s=>[...s.semua.values()].map(r=>r.id+':'+r.rev).sort().join())"
    )
    r0 = rev(G[0])
    sinkron(*G)
    sinkron(*G)
    cek('sinkron berhenti sendiri sesudah beres', all(rev(g) == r0 for g in G))
    baru = perangkat(b)
    masuk(baru, email)
    sinkron(baru)
    G.append(baru)  # perangkat keempat, mulai dari nol
    D = [isi(g) for g in G]
    ambil = lambda d: {i: d.get(i) for i in ids + tugas + [H]}
    print(f'      benih {benih}:', dict(hitung), f'{len(tugas)} tugas, {len(centang)} centang')
    cek('semua perangkat sama persis', all(ambil(d) == ambil(D[0]) for d in D))
    semua = collections.Counter(w for i in ids for w in D[0][i]['teks'].split())
    hilang = [k for k in kode if not semua[k]]
    dobel = [k for k in kode if semua[k] > 1]
    cek(f'{len(kode)} tulisan: tidak ada yang hilang', not hilang, hilang[:10])
    cek('tidak ada yang dobel', not dobel, [(k, semua[k]) for k in dobel[:10]])
    cek('semua tugas dan centang ada', all(k in D[0] for k in tugas) and all(k in D[0][H]['cek'] for k in centang))
    cek('tanpa galat', not [e for g in G for e in g.galat], [g.galat[:3] for g in G])
    b.close()
import alat

sys.exit(1 if alat.gagal else 0)

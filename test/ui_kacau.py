"""Uji kekacauan: tiga perangkat menulis bergantian sambil sinyal putus, jawaban server hilang, dan aplikasi ditutup mendadak.
Setiap tulisan punya kode unik. Di akhir, semua kode harus ada tepat satu kali di semua perangkat.
Pakai: python test/ui_kacau.py [benih] [detik]"""
from alat import *
import random, collections
benih = int(sys.argv[1]) if len(sys.argv) > 1 else 1; lama = int(sys.argv[2]) if len(sys.argv) > 2 else 40
R = random.Random(benih); hitung = collections.Counter()
SISIP = """async([i,k,p,ujung])=>{const s=await import('/js/simpan.js');const r=s.semua.get(i);if(!r)return false;const b=r.isi.teks.split('\\n');
  if(ujung){const n=1+Math.floor(p*(b.length-1));if(b.length>1)b[n]+=' '+k;else b.push(k)}else b.splice(1+Math.floor(p*b.length),0,k);
  await s.tulis(i,'catatan',{...r.isi,teks:b.join('\\n'),diubah:Date.now()});return true}"""
with browser() as b:
    email = f'kacau{uuid.uuid4().hex[:8]}@uji.test'; G = []; putus = [False] * 3; rusak = [0.0] * 3
    for n in range(3):
        g = perangkat(b, service_workers='block'); masuk(g, email, 'masuk' if n else 'daftar'); G.append(g)
        def ganggu(route, _, n=n):
            x = R.random()
            if x < rusak[n] / 2: hitung['permintaan gagal'] += 1; return route.abort()
            if x < rusak[n]:                       # server sudah menyimpan, tapi jawabannya hilang
                try: route.fetch()
                except Exception: pass
                hitung['jawaban hilang'] += 1; return route.abort()
            route.continue_()
        g.context.route('**/api/sinkron*', ganggu)
    ids = [f'k{i}-{uuid.uuid4().hex[:6]}' for i in range(4)]
    for i in ids: tulis(G[0], i, 'catatan', {'teks': 'Judul ' + i, 'dibuat': 1, 'diubah': 1})
    sinkron(*G); kode, tugas, centang = {}, [], []; H = 'hari-2026-10-05'; t = time.time(); u = 0
    rusak = [.35] * 3
    while time.time() - t < lama:
        n = R.randrange(3); g = G[n]; x = R.random(); u += 1
        if x < .62:
            i, k = R.choice(ids), f'T{u}x'
            if g.evaluate(SISIP, [i, k, R.random(), R.random() < .4]): kode[k] = i; hitung['tulisan'] += 1
        elif x < .70: k = f't{u}-{benih}-{email[5:13]}'; tulis(g, k, 'tugas', {'teks': k, 'tanggal': '2026-10-05', 'selesai': None, 'dibuat': u}); tugas.append(k)
        elif x < .78:
            k = f'r{u}'; g.evaluate("async([h,k])=>{const s=await import('/js/simpan.js');const i=s.semua.get(h)?.isi||{};await s.tulis(h,'hari',{...i,cek:{...i.cek,[k]:1}})}", [H, k]); centang.append(k)
        elif x < .90: putus[n] = not putus[n]; g.context.set_offline(putus[n]); hitung['sinyal putus/nyambung'] += 1
        elif x < .94 and not putus[n]:
            try: g.reload(wait_until='commit'); g.wait_for_selector('.butir', state='attached'); hitung['ditutup mendadak'] += 1
            except Exception as e: print('muat ulang:', str(e)[:80])
        else: g.evaluate("import('/js/sinkron.js').then(m=>m.jadwal())")
    rusak = [0.0] * 3
    for g in G: g.context.set_offline(False)
    sinkron(*G); sinkron(*G)
    baru = perangkat(b); masuk(baru, email); sinkron(baru); G.append(baru)      # perangkat keempat, mulai dari nol
    D = [isi(g) for g in G]; ambil = lambda d: {i: d.get(i) for i in ids + tugas + [H]}
    print(f'      benih {benih}:', dict(hitung), f'{len(tugas)} tugas, {len(centang)} centang')
    cek('semua perangkat sama persis', all(ambil(d) == ambil(D[0]) for d in D))
    semua = collections.Counter(w for i in ids for w in D[0][i]['teks'].split())
    hilang = [k for k in kode if not semua[k]]; dobel = [k for k in kode if semua[k] > 1]
    cek(f'{len(kode)} tulisan: tidak ada yang hilang', not hilang, hilang[:10]); cek('tidak ada yang dobel', not dobel, [(k, semua[k]) for k in dobel[:10]])
    cek('semua tugas dan centang ada', all(k in D[0] for k in tugas) and all(k in D[0][H]['cek'] for k in centang))
    cek('tanpa galat', not [e for g in G for e in g.galat], [g.galat[:3] for g in G])

"""Kekacauan acak dengan aplikasi Android sungguhan di emulator: benih yang sama mengulang urutan yang sama.
Aplikasi dan satu "laptop" menulis bergantian sambil jaringan rusak, mode pesawat, dan aplikasi dibunuh mendadak.
Pakai: python uji/kacau.py [benih] [langkah]"""

import collections, random
from hp import *

benih = int(sys.argv[1]) if len(sys.argv) > 1 else 1
langkah = int(sys.argv[2]) if len(sys.argv) > 2 else 40
R = random.Random(benih)
hitung = collections.Counter()
SISIP = """async(i,k)=>{const s=await import('/js/simpan.js');const r=s.semua.get(i);if(!r)return false;await s.tulis(i,'catatan',{...r.isi,teks:r.isi.teks+' '+k,diubah:Date.now()});return true}"""


def bagikan(t):
    sh(
        f"am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Kiriman {t}' -n {PAKET}/.Catat"
    )
    hp.ketuk('Simpan')
    time.sleep(1)
    return True


jalur = Perantara()
hp = HP()
with browser() as b:
    adb_sql('DELETE FROM percobaan')
    hp.pesawat(False)
    sh(f'pm clear {PAKET}')
    hp.buka()
    email = f'kacau{uuid.uuid4().hex[:8]}@uji.test'
    hp.masuk(email, 'daftar')
    lap = perangkat(b)
    masuk(lap, email)
    ids = [f'c{n}{uuid.uuid4().hex[:6]}' for n in range(3)]
    kode, hidup, pesawat = [], True, False
    for i in ids:
        tulis(lap, i, 'catatan', {'teks': 'Judul ' + i, 'dibuat': 1, 'diubah': 1})
    sinkron(lap)
    hp.beres()
    for u in range(langkah):
        x, t = R.random(), time.time()
        k, i = f'T{u}x', R.choice(ids)
        mode = R.choice(['ok', 'ok', 'putus', 'hilang', 'gantung'])
        kerja = ''
        if x < 0.25 and hidup:
            hp.js(SISIP, i, k) and kode.append(k)
            kerja = 'tulis di HP'
        elif x < 0.45:
            lap.evaluate(f'([i,k])=>({SISIP})(i,k)', [i, k]) and kode.append(k)
            kerja = 'tulis di laptop'
        elif x < 0.58:
            bagikan(k)
            kode.append(k)
            kerja = 'Bagikan'
            hidup = False
            hp.ws = None
        elif x < 0.75:
            if not hidup:
                hp.buka()
                hidup = True
                kerja = 'buka'
            elif R.random() < 0.5:
                hp.bunuh()
                hidup = False
                kerja = 'dibunuh'
            else:
                hp.tinggal()
                time.sleep(R.choice([1, 9]))
                hidup = False
                hp.ws = None
                kerja = 'ditinggal'
        elif x < 0.85:
            jalur.mode = mode
            kerja = 'jaringan ' + mode
        elif x < 0.92:
            pesawat = not pesawat
            hp.pesawat(pesawat)
            kerja = 'mode pesawat ' + ('nyala' if pesawat else 'mati')
        else:
            hp.sinkron_latar(R.choice([1, 2]))
            time.sleep(2)
            kerja = 'sinkron latar'
        hitung[kerja.split(' ')[0] if kerja.startswith('jaringan') else kerja] += 1
        print(f'{u:3} {kerja} ({time.time() - t:.0f} dtk)', flush=True)
    jalur.mode = 'ok'
    hp.pesawat(False)
    time.sleep(4)
    hp.buka()
    hp.beres()
    sinkron(lap)
    hp.beres()
    sinkron(lap)
    n = perangkat(b)
    masuk(n, email)
    sinkron(n)
    D = [
        {i: v for i, v in d.items() if 'teks' in v and not i.startswith('hari-')} for d in (hp.isi(), isi(lap), isi(n))
    ]
    print(f'      benih {benih}:', dict(hitung), jalur.hitung)
    cek('ketiga perangkat sama persis', D[0] == D[1] == D[2])
    jumlah = collections.Counter(w for v in D[0].values() for w in v['teks'].split())
    cek(f'{len(kode)} tulisan: tidak ada yang hilang', all(jumlah[k] for k in kode), [k for k in kode if not jumlah[k]])
    cek('tidak ada yang dobel', all(jumlah[k] < 2 for k in kode), [k for k in kode if jumlah[k] > 1])
    cek('titipan habis diambil', not hp.berkas('titipan'), hp.berkas('titipan'))

"""Bagian Kotlin saja, tanpa membuka layar web: Bagikan, Bicara, sinkron latar, dan pengingat. Jalan juga di emulator yang WebView-nya macet.
Pakai: python uji/tanpa_web.py [bagikan bicara pengingat]. Tanpa nama: semuanya."""
from hp import *
import tempfile
P = os.path.join(tempfile.gettempdir(), 'urus-prefs.xml')
import datetime
DATA = f'/data/user/0/{PAKET}'; JADWAL = f'/data/user_de/0/{PAKET}/shared_prefs'
def titipan(): return [json.loads(sh(f'cat {DATA}/no_backup/titipan/{f}')) for f in hp.berkas('titipan') if f.endswith('.json')]
def sampai(syarat, detik=60):
    t = time.time()
    while time.time() - t < detik:
        if (h := syarat()): return h
        time.sleep(1)
def prefs(map, nama, isi):
    """Tulis setelan aplikasi selagi ia mati."""
    x = '<map>' + ''.join(f'<{t} name="{k}" value="{v}" />' if t != 'string' else f'<string name="{k}">{str(v).replace("&", "&amp;").replace("<", "&lt;")}</string>' for t, k, v in isi) + '</map>'
    with open(P, 'w', encoding='utf-8') as f: f.write(x)
    sh(f'mkdir -p {map}'); adb('push', P, f'{map}/{nama}.xml'); u = sh(f'stat -c %u {DATA}'); sh(f'chown -R {u}:{u} {map}; chmod 660 {map}/{nama}.xml; restorecon -RF {map}')
def kabar(): return sh(f'dumpsys notification --noredact | grep -A60 "pkg={PAKET}" | grep -E "android.title=|android.text="')
def mati(): sh(f'am kill {PAKET}; kill -9 $(pidof {PAKET})'); time.sleep(1)
def api(jalur, data=None, kue='', akun=''):
    r = urllib.request.urlopen(urllib.request.Request('http://localhost:8798' + jalur, data and json.dumps(data).encode(), {'content-type': 'application/json', 'Cookie': kue, 'x-akun': akun})); return json.load(r), r.headers.get('set-cookie', '').split(';')[0]

jalur = Perantara(); hp = HP(); adb_sql('DELETE FROM percobaan'); sh(f'pm clear {PAKET}'); sh(f'pm grant {PAKET} android.permission.POST_NOTIFICATIONS; pm grant {PAKET} android.permission.RECORD_AUDIO')
r, kue = api('/api/daftar', {'email': f'nat{uuid.uuid4().hex[:8]}@uji.test', 'sandi': SANDI}); akun = r['akun']['id']
server = lambda: [json.loads(d['isi']) | {'id': d['id']} for d in api('/api/sinkron?sejak=0', None, kue, akun)[0]['data'] if d['isi']]
mati(); prefs(f'{DATA}/shared_prefs', 'sinkron', [('string', 'akun', akun), ('string', 'kue', kue), ('long', 'sampai', 0)])

BAGIAN = sys.argv[1:] or ['bagikan', 'bicara', 'pengingat']
if 'bagikan' in BAGIAN:
    k = 'K' + uuid.uuid4().hex[:6]; t = time.time(); sh(f"am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Beli susu {k}' -n {PAKET}/.Catat"); hp.ketuk('Simpan')
    cek('Bagikan: satu ketukan, tersimpan sebagai berkas', sampai(lambda: any(k in x['teks'] for x in titipan())), titipan())
    # Sinkron latar: jawaban hilang, lalu diulang
    jalur.mode = 'hilang'; hp.sinkron_latar(2); cek('sampai server walau jawabannya hilang', sampai(lambda: any(k in x['teks'] for x in server())))
    jalur.mode = 'ok'; hp.sinkron_latar(2); cek('diulang, lalu tertanda terkirim', sampai(lambda: all(x.get('terkirim') for x in titipan())), titipan())
    cek('di server tetap satu', len([x for x in server() if k in x['teks']]) == 1); cek('tarikan tersimpan dan titipannya ditandai tiba', sampai(lambda: hp.berkas('tarikan') and all(x.get('tiba') for x in titipan())), [hp.berkas('tarikan'), titipan()])
    n = len(jalur.lewat); time.sleep(10); cek('sesudah beres tidak ada permintaan lagi', len(jalur.lewat) == n, jalur.lewat[n:])

if 'bicara' in BAGIAN:
    def bicara(naskah): sh(f'settings put global urus_suara "{uuid.uuid4().hex[:4]}:{naskah}"'); sh(f'am start -n {PAKET}/.Bicara')
    bicara('besok|telepon ibu'); hp.ketuk('Mulai bicara'); cek('Bicara: tersimpan tanpa menekan simpan', sampai(lambda: any('telepon ibu' in x['teks'] and x.get('suara') for x in titipan()), 90), titipan())
    bicara('ide yang belum selesai#'); sampai(lambda: any('belum selesai' in sh(f'cat {DATA}/no_backup/ucapan/*.json') for _ in [0])); mati()
    b = sampai(lambda: 'belum selesai' in sh(f'cat {DATA}/no_backup/ucapan/*.json'), 5); hp.buka()             # hidup lagi: ucapan yang terpotong diserahkan ke halaman web
    cek('dibunuh saat bicara: ucapannya jadi catatan', b and sampai(lambda: any('ide yang belum selesai' in v.get('teks', '').lower() for v in hp.isi().values()), 30), [b, hp.isi()])

if 'pengingat' in BAGIAN:
    def pengingat(cek_, cerita='true'):
        sh(f'am force-stop {PAKET}'); time.sleep(1)             # sekalian menghapus notifikasi dan alarm dari langkah sebelumnya
        kini = int(time.time() * 1000)
        rutin = [{'id': 'r1', 'nama': 'Minum obat', 'jam': (datetime.datetime.fromtimestamp(time.time() - 120, datetime.timezone.utc)).strftime('%H:%M'), 'hari': [], 'mulai': '2020-01-01', 'arsip': '', 'ingat': 'notif'}]
        prefs(JADWAL, 'jadwal', [('string', 'rutin', json.dumps(rutin)), ('string', 'cek', json.dumps(cek_)), ('boolean', 'rutinNyala', 'true'), ('boolean', 'cekin', 'true'), ('boolean', 'cerita', cerita), ('string', 'kota', 'Jakarta'), ('int', 'jeda', 0), ('long', 'terakhir', kini - 600_000)])
        sh(f'am broadcast --include-stopped-packages -a io.github.atiohaidar.urusdiri.BUNYI -n {PAKET}/.Pengingat')
    sh('cmd alarm set-timezone UTC; setprop persist.sys.timezone UTC'); time.sleep(1)          # hitungan di bawah memakai UTC
    hari = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
    pengingat({}); cek('rutin: notifikasi muncul', sampai(lambda: 'Minum obat' in kabar()), kabar())
    pengingat({'tanggal': hari, 'sudah': ['r1'], 'terisi': True}); time.sleep(6); cek('sudah dicentang: tidak muncul', 'Minum obat' not in kabar(), kabar())
    alarm = lambda: sorted(set(re.findall(r'(Alarm\{\w+) type \d+ (?:when|origWhen) \d+ (?:whenElapsed \d+ )?'+re.escape(PAKET)+r'\}', sh('dumpsys alarm'))))      # dicacah per alarm: dumpsys menulis satu alarm di beberapa tempat
    pengingat({'tanggal': hari, 'sudah': ['r1'], 'terisi': True}); a = sampai(alarm); pengingat({'tanggal': hari, 'sudah': ['r1'], 'terisi': True}, 'false'); time.sleep(5); b = alarm()
    cek('satu alarm terpasang', a and len(a) == 1, a); cek('tetap satu waktu cerita disembunyikan', len(b) == 1, b)
print('      permintaan jaringan:', jalur.hitung); sys.exit(1 if __import__('alat').gagal else 0)

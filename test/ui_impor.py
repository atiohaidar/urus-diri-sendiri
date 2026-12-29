"""Memasukkan banyak .txt, satu folder, dan ZIP seperti dari iCloud."""

from alat import *
import io, json, tempfile, zipfile, pathlib
from PIL import Image


def zipkan(isi):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED) as z:
        for nama, data in isi.items():
            z.writestr(
                zipfile.ZipInfo(nama, (2024, 3, 5, 10, 30, 0)),
                data,
                zipfile.ZIP_DEFLATED if len(data) % 2 else zipfile.ZIP_STORED,
            )
    return b.getvalue()


def buka_impor(g):
    g.evaluate("import('/js/impor.js').then(m => m.bukaImpor())")
    g.wait_for_selector('.impor')


def pilih(g, apa, tombol='Pilih file'):
    with g.expect_file_chooser() as f:
        g.get_by_role('button', name=tombol, exact=True).click()
    f.value.set_files(apa)
    g.wait_for_selector('.impor h2:has-text("Ketemu"), .impor h2:has-text("Tidak ada")')


def lanjut(g):
    g.get_by_role('button', name='Masukkan', exact=True).click()
    g.wait_for_selector('.impor h2:has-text("sudah masuk"), .impor h2:has-text("Tidak ada yang baru")', timeout=40000)
    return g.inner_text('.impor')


def catatan(g):
    return {i['teks'].split('\n')[0]: i for k, i in isi(g).items() if k.startswith('i-')}


F = lambda nama, data: {'name': nama, 'mimeType': 'text/plain', 'buffer': data}
with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    g = perangkat(b)
    buka_impor(g)
    # banyak .txt sekaligus
    pilih(
        g,
        [
            F('Belanja.txt', 'Belanja\r\n- sabun\r\n[x] kopi\r\n'.encode()),
            F('Ide.txt', 'baris satu\n2 * 3 = 6'.encode('utf-16')),
            F('Kafe.txt', 'Café résumé'.encode('cp1252')),
            F('kosong.txt', b''),
            F('rusak.txt', b'\x00\x01\x02\x03'),
            F('daftar.pdf', b'%PDF'),
        ],
    )
    cek(
        'jumlah disebut sebelum masuk',
        'Ketemu 5 catatan' in g.inner_text('.impor')
        and '1 file jenis lain' in g.inner_text('.impor')
        and not catatan(g),
        g.inner_text('.impor'),
    )
    t = lanjut(g)
    c = catatan(g)
    cek('laporannya jujur', '4 catatan sudah masuk' in t and '1 file tidak terbaca: rusak.txt' in t, t)
    cek('judul tidak dobel, ceklis terbaca', c['Belanja']['teks'] == 'Belanja\n- sabun\n- [x] kopi', c.get('Belanja'))
    cek('UTF-16', c['Ide']['teks'] == 'Ide\nbaris satu\n2 \\* 3 = 6', c.get('Ide'))
    cek('huruf Windows lama', c['Kafe']['teks'] == 'Kafe\nCafé résumé', c.get('Kafe'))
    cek('file kosong tetap jadi judul', 'kosong' in c)
    g.get_by_role('button', name='Urungkan').click()
    g.wait_for_selector('#kabar:visible')
    cek('bisa diurungkan', not catatan(g), catatan(g))
    # ZIP bentuk iCloud
    gb = io.BytesIO()
    Image.new('RGB', (300, 200), '#5E8C7C').save(gb, 'JPEG')
    foto = gb.getvalue()
    N = 'iCloud Notes/Notes/'
    dalam = {
        N + 'Resep-2021-06-10T08:15:00Z/Resep.txt': 'Resep\nnasi goreng'.encode(),
        N + 'Resep-2021-06-10T08:15:00Z/foto1.jpg': foto,
        N + 'Kerja/Rapat Senin/Rapat Senin.txt': 'Rapat Senin\nbahas gaji'.encode(),
        N + 'Kerja/Rapat Senin/x.heic': b'bukan foto',
        N + 'Kerja/Rapat Senin/suara.m4a': b'abc',
        '__MACOSX/Notes/._Resep.txt': b'x',
        N + 'Judul/Judul.txt': 'Judul\nkota: Āé 日本'.encode(),
    }
    z = zipkan({'iCloud Notes.zip': zipkan(dalam)})
    Z = {'name': 'data.zip', 'mimeType': 'application/zip', 'buffer': z}
    buka_impor(g)
    pilih(g, [Z])
    cek(
        'ZIP di dalam ZIP terbaca',
        'Ketemu 3 catatan' in g.inner_text('.impor') and 'Folder ikut dibawa (1)' in g.inner_text('.impor'),
        g.inner_text('.impor'),
    )
    t = lanjut(g)
    c = catatan(g)
    r = c['Resep']
    cek(
        'foto ikut menempel di catatannya',
        r['teks'].startswith('Resep\nnasi goreng\n![](foto:') and '1 foto ikut dibawa' in t,
        [r, t],
    )
    cek(
        'foto yang tak terbaca ditandai',
        '[foto x.heic tidak bisa dibawa]' in c['Rapat Senin']['teks'] and '1 foto tidak bisa' in t,
        c['Rapat Senin'],
    )
    cek('tanggal asli dipakai', r['diubah'] == 1623312900000, r)
    f = {k: v['nama'] for k, v in isi(g).items() if 'nama' in v}
    cek(
        'folder Kerja dibuat, pembungkus tidak',
        list(f.values()) == ['Kerja'] and f[c['Rapat Senin']['folder']] == 'Kerja' and 'folder' not in r,
        f,
    )
    cek('huruf lain utuh', 'Āé 日本' in c['Judul']['teks'], c['Judul'])
    g.get_by_role('link', name='Lihat catatan').click()
    g.wait_for_selector('.butir:visible')
    cek('langsung terlihat di daftar', 'Resep' in g.inner_text('#butir'))
    buka_impor(g)
    pilih(g, [Z])
    t = lanjut(g)
    cek('dua kali tidak menggandakan', 'Tidak ada yang baru' in t and '3 sudah pernah' in t and len(catatan(g)) == 3, t)
    g.keyboard.press('Escape')
    # file rusak dan bukan catatan
    buka_impor(g)
    pilih(g, [{**Z, 'buffer': z[: len(z) // 2]}])
    cek('ZIP terpotong dijelaskan', 'rusak atau belum selesai' in g.inner_text('.impor'), g.inner_text('.impor'))
    g.keyboard.press('Escape')
    # sangat panjang: dibagi, tidak ada yang hilang
    p = '\n'.join(f'baris ke {i} ' + 'isi ' * 12 for i in range(12000))
    buka_impor(g)
    pilih(g, [F('Panjang.txt', p.encode())])
    lanjut(g)
    g.keyboard.press('Escape')
    bagian = sorted(
        (i['teks'] for i in catatan(g).values() if i['teks'].startswith('Panjang')),
        key=lambda x: int(x.split('(')[1].split()[0]),
    )
    gabung = '\n'.join(x.split('\n', 1)[1] for x in bagian)
    cek(
        'catatan raksasa dibagi utuh',
        len(bagian) > 1
        and gabung.rstrip() == p.rstrip()
        and max(len(json.dumps(x, ensure_ascii=False).encode()) for x in bagian) < 600_000,
        [len(bagian), len(gabung), len(p)],
    )
    # sampai ke perangkat lain
    email = f'uji-{uuid.uuid4().hex[:8]}@uji.test'
    masuk(g, email, 'daftar')
    beres(g)
    h = perangkat(b, hp=True)
    masuk(h, email)
    sinkron(h)
    cek(
        'sampai lengkap ke perangkat lain',
        catatan(h).keys() == catatan(g).keys() and len(catatan(h)) == 3 + len(bagian),
        [len(catatan(h)), len(catatan(g))],
    )
    # 1.000 file; ID dan isinya dari satu folder
    with tempfile.TemporaryDirectory() as d:
        a = pathlib.Path(d, 'Tulisan')
        [(a / x).mkdir(parents=True) for x in ('Kuliah', 'Rumah/Dapur')]
        for i in range(1000):
            (a / ('Kuliah' if i % 2 else 'Rumah/Dapur') / f'catatan {i}.txt').write_text(f'isi nomor {i}', 'utf-8')
        (a / 'Kuliah' / 'gambar.md').write_text('awal ![x](foto%20a.jpg) akhir', 'utf-8')
        (a / 'Kuliah' / 'foto a.jpg').write_bytes(foto)
        q = perangkat(b)
        buka_impor(q)
        if len(sys.argv) < 2:
            pilih(q, str(a), 'Pilih satu folder')
            t0 = time.time()
            t = lanjut(q)
            lama = time.time() - t0
            c = catatan(q)
            f = sorted(v['nama'] for v in isi(q).values() if 'nama' in v)
            cek(f'1.001 file dari folder ({lama:.1f} detik)', '1001 catatan sudah masuk' in t and lama < 20, [t, lama])
            cek('folder bertingkat', f == ['Kuliah', 'Rumah / Dapur'], f)
            cek(
                'gambar Markdown di tempatnya',
                c['gambar']['teks'].split('\n')[1].strip() == 'awal'
                and '![](foto:' in c['gambar']['teks']
                and c['gambar']['teks'].endswith('akhir'),
                c['gambar'],
            )
    cek('tanpa galat', not (g.galat + h.galat + q.galat), g.galat + h.galat + q.galat)

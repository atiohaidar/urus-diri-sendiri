"""Pembantu uji layar. Butuh: pip install playwright, dan `npm run dev` berjalan (atau URL lain lewat env UJI_URL)."""

import os, sys, time, uuid, contextlib
from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding='utf-8')
URL = os.environ.get('UJI_URL', 'http://localhost:8797')
SANDI = 'uji-' + uuid.uuid4().hex[:10]
gagal = 0


def cek(nama, benar, lihat=''):
    global gagal
    if not benar:
        gagal += 1
    print(('ok    ' if benar else 'GAGAL ') + nama + ('' if benar else f'  -> {lihat!r}'), flush=True)


@contextlib.contextmanager
def browser(jenis='chromium'):
    with sync_playwright() as p:
        b = getattr(p, jenis).launch()
        yield b
        b.close()
    if gagal:
        sys.exit(1)


def perangkat(b, hp=False, **o):
    c = b.new_context(
        viewport={'width': 390, 'height': 800} if hp else {'width': 1280, 'height': 800},
        has_touch=hp,
        locale='id-ID',
        timezone_id='Asia/Jakarta',
        **o,
    )
    g = c.new_page()
    g.set_default_timeout(8000)
    g.galat = []
    g.on('pageerror', lambda e: g.galat.append(str(e)))
    g.on(
        'console',
        lambda m: (
            g.galat.append(m.text)
            if m.type == 'error' and 'Failed to load resource' not in m.text and 'interactive-widget' not in m.text
            else None
        ),
    )
    g.goto(URL)
    g.wait_for_selector('.butir, .hampa-teks', state='attached')
    return g


def masuk(g, email, cara='masuk'):
    g.evaluate("([c,e,s])=>import('/js/sinkron.js').then(m=>m.masuk(c,e,s))", [cara, email, SANDI])
    beres(g)


def beres(g):
    g.evaluate(
        """async()=>{const m=await import('/js/sinkron.js');for(let i=0;i<300;i++){if(m.status.kode==='beres'&&!m.status.belum)return;await new Promise(r=>setTimeout(r,50))}throw Error('tidak kunjung beres: '+JSON.stringify(m.status))}"""
    )


def tunggu(g, syarat, detik=8):
    """Tunggu sampai ungkapan JS bernilai benar. wait_for_function tidak bisa dipakai karena CSP melarang eval."""
    for _ in range(detik * 20):
        if g.evaluate(syarat):
            return
        g.wait_for_timeout(50)
    raise AssertionError('tidak kunjung benar: ' + syarat)


def sinkron(*gs):
    for g in gs:
        g.evaluate("import('/js/catatan.js').then(m=>m.simpanSekarang())")
        g.evaluate("""()=>Promise.all([import('/js/sinkron.js'),import('/js/simpan.js')]).then(async([m,s])=>{
          // Putaran yang sedang berjalan mungkin mulai sebelum panggilan ini, jadi tunggu dua putaran tuntas.
          const mulai=m.status.putaran;
          for(let i=0;i<300;i++){ m.jadwal(); await new Promise(r=>setTimeout(r,50)); if(m.status.putaran>=mulai+2&&!await s.jumlahKotor()) return }
          throw Error('tidak kunjung beres: '+JSON.stringify(m.status)) })""")


def isi(g):
    return g.evaluate("import('/js/simpan.js').then(m=>Object.fromEntries([...m.semua.values()].map(r=>[r.id,r.isi])))")


def tulis(g, id, jenis, data):
    g.evaluate("([i,j,d])=>import('/js/simpan.js').then(m=>m.tulis(i,j,d))", [id, jenis, data])


def buka(g, id):
    g.evaluate('h=>{location.hash=h}', '#/catatan/' + id)
    g.wait_for_function("i=>location.hash.endsWith(i)&&!document.querySelector('#naskah').hidden", arg=id)
    g.wait_for_timeout(40)


def layar(g):
    return g.evaluate(
        "[...document.querySelectorAll('#editor > div')].map(d=>(d.dataset.t+('on' in d.dataset?'x':'')+(d.dataset.lv||''))+':'+d.textContent)"
    )


def akhir(g):
    g.evaluate(
        """()=>{const e=document.querySelector('#editor');e.focus();const s=getSelection();s.selectAllChildren(e);s.collapseToEnd()}"""
    )

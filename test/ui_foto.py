"""Foto besar dikecilkan sebelum disimpan, dan tetap sampai di perangkat lain."""

from alat import *
import io, random
from PIL import Image, ImageFilter


def foto(w, h, ramai):
    r = random.Random(1)
    im = Image.effect_noise((w // 4, h // 4), 90 if ramai else 30).resize((w, h)).convert('RGB')
    grad = Image.linear_gradient('L').resize((w, h))
    im = Image.merge('RGB', (im.getchannel(0), grad, grad.transpose(Image.ROTATE_180)))
    b = io.BytesIO()
    im.save(b, 'JPEG', quality=93)
    return b.getvalue()


with browser(sys.argv[1] if len(sys.argv) > 1 else 'chromium') as b:
    email = f'uji-{uuid.uuid4().hex[:8]}@uji.test'
    a = perangkat(b, hp=True)
    masuk(a, email, 'daftar')
    a.click('#baru-hp')
    a.keyboard.type('Foto')
    for nama, w, h, ramai in (
        ('biasa', 4000, 3000, False),
        ('paling ramai', 4000, 3000, True),
        ('tegak', 2400, 4200, False),
    ):
        f = foto(w, h, ramai)
        a.set_input_files('#pilih-foto', {'name': 'f.jpg', 'mimeType': 'image/jpeg', 'buffer': f})
        n = a.locator('#editor [data-t=f]').count()
        for _ in range(100):
            if a.locator('#editor [data-t=f]').count() > n:
                break
            a.wait_for_timeout(60)
        a.wait_for_timeout(500)
        id = (
            [x for x in isi(a)[a.evaluate("location.hash.split('/')[2]")]['teks'].split('\n') if 'foto:' in x][-1]
            .split('foto:')[1]
            .rstrip(')')
        )
        r = a.evaluate(
            "async i=>{const s=await import('/js/simpan.js'),b=await s.bacaFoto(i),g=await createImageBitmap(b);return [b.size,b.type,g.width,g.height]}",
            id,
        )
        cek(
            f'foto {nama}: {len(f) // 1024} KB jadi {r[0] // 1024} KB, {r[2]}x{r[3]} {r[1]}',
            r[0] <= 600_000 and max(r[2:]) >= 800,
            r,
        )
        akhir(a)
        a.keyboard.press('Enter')
    sinkron(a)
    c = perangkat(b)
    masuk(c, email)
    buka(c, a.evaluate("location.hash.split('/')[2]"))
    c.wait_for_timeout(1500)
    cek(
        'foto muncul di perangkat lain',
        c.evaluate("[...document.querySelectorAll('#editor img')].filter(i=>i.naturalWidth>0).length") == 3,
    )
    cek('tanpa galat', not a.galat + c.galat, a.galat + c.galat)

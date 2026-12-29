package io.github.atiohaidar.urusdiri

import android.app.StatusBarManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/**
 * Percakapan dengan public/js/android.js. WebView hanya memasang jembatan ini di alamat aplikasi
 * sendiri. Permintaan: { no, aksi, ... }. Jawaban: { no, hasil } atau { no, galat }. Kabar dari
 * sini: { kabar }.
 */
class Jembatan(private val l: Layar) : WebViewCompat.WebMessageListener {
    @Volatile private var kueLalu: String? = null
    private var halaman: JavaScriptReplyProxy? = null
    private var tungguKembali: ((Boolean) -> Unit)? = null
    private val c
        get() = l.applicationContext

    fun kabari(kabar: String) {
        halaman?.postMessage(JSONObject().put("kabar", kabar).toString())
    }

    /**
     * Tanya web dulu: mungkin ada dialog yang harus ditutup. Kalau web diam, WebView yang mundur.
     */
    fun kembali(hasil: (Boolean) -> Unit) {
        if (halaman == null) return hasil(false)
        tungguKembali = hasil
        kabari("kembali")
        Kerja.layar.postDelayed({ jawabKembali(false, hasil) }, 400)
    }

    private fun jawabKembali(ya: Boolean, yang: ((Boolean) -> Unit)?) {
        if (yang != null && tungguKembali === yang) {
            tungguKembali = null
            yang(ya)
        }
    }

    override fun onPostMessage(
        w: WebView,
        pesan: WebMessageCompat,
        asal: Uri,
        utama: Boolean,
        balas: JavaScriptReplyProxy,
    ) {
        if (!utama || "${asal.scheme}://${asal.encodedAuthority}" != BuildConfig.ASAL) return
        val o =
            try {
                JSONObject(pesan.data ?: return)
            } catch (_: Exception) {
                return
            }
        val no = o.optInt("no")
        fun jawab(hasil: Any?) =
            Kerja.layar.post {
                balas.postMessage(
                    JSONObject().put("no", no).put("hasil", hasil ?: JSONObject.NULL).toString()
                )
            }
        fun galat(e: Throwable) =
            Kerja.layar.post {
                balas.postMessage(
                    JSONObject()
                        .put("no", no)
                        .put(
                            "galat",
                            if (e is Sidik.Gagal) e.message else "Belum berhasil. Coba lagi.",
                        )
                        .toString()
                )
            }
        /** Pekerjaan disk dan jaringan tidak pernah di utas layar. */
        fun belakang(f: () -> Any?) =
            Kerja.jalan {
                try {
                    jawab(f())
                } catch (e: Exception) {
                    galat(e)
                }
            }
        try {
            when (o.getString("aksi")) {
                "mulai" -> {
                    halaman = balas
                    Titipan.lepas()
                    jawab(
                        JSONObject()
                            .put("versi", 1)
                            .put("sidik", sidik())
                            .put("buka", ambilTujuan())
                    )
                }
                "tujuan" -> jawab(ambilTujuan())
                "kembali" -> {
                    jawab(null)
                    jawabKembali(o.getBoolean("ya"), tungguKembali)
                }
                "warna" -> {
                    l.warnai(
                        Color.parseColor(o.getString("atas")),
                        Color.parseColor(o.getString("bawah")),
                    )
                    jawab(null)
                }

                // Sinkron dan titipan
                "keadaan" -> {
                    val akun = o.optString("akun").takeIf { it.isNotEmpty() }
                    val kue =
                        CookieManager.getInstance().getCookie(BuildConfig.ASAL + "/api/sinkron")
                    belakang {
                        // Tanda masuk langsung ke penyimpanan, supaya tidak hilang kalau
                        // aplikasinya mati mendadak.
                        if (kue != kueLalu) {
                            CookieManager.getInstance().flush()
                            kueLalu = kue
                        }
                        Server.keadaan(c, akun, kue, o.getLong("sampai"))
                        Alarm.dariWeb(
                            c,
                            o.getJSONArray("rutin"),
                            o.getJSONObject("cek"),
                            o.optBoolean("cerita", true),
                            o.optJSONArray("pilihan"),
                        )
                        o.getJSONArray("kunci").let { k ->
                            Sidik.sisakan(c, (0 until k.length()).map { k.getString(it) }.toSet())
                        }
                    }
                }
                "keluar" ->
                    belakang {
                        CookieManager.getInstance().flush()
                        kueLalu = null
                        Server.keadaan(c, null, null, 0)
                        Alarm.lupakan(c)
                        Sidik.lupakan(c)
                    }
                "ambil" ->
                    belakang {
                        JSONObject()
                            .put("tarikan", Server.ambilTarikan(c))
                            .put("titipan", JSONArray(Titipan.semua(c)))
                            .put("centang", Alarm.centang(c))
                            .put("jawaban", Alarm.jawaban(c))
                    }
                "foto" ->
                    belakang {
                        Titipan.foto(c, o.getString("id"))?.let {
                            Base64.encodeToString(it, Base64.NO_WRAP)
                        }
                    }
                "diambil" ->
                    belakang {
                        o.getJSONArray("titipan").let { a ->
                            for (i in 0 until a.length()) Titipan.hapus(c, a.getString(i))
                        }
                        Alarm.centangDiambil(c, o.getInt("centang"))
                        Alarm.jawabanDiambil(c, o.optInt("jawaban"))
                    }
                "lepaskan" -> belakang { Server.lepaskan(c) }
                "titip" -> belakang { Server.titip(c, o) }

                // Pengingat
                "pengingat" ->
                    belakang {
                        Alarm.keadaan(c)
                            .put("semuaKota", if (o.optBoolean("kota")) Kota.json() else null)
                            .put("tombol", Build.VERSION.SDK_INT >= 33)
                    }
                "atur" -> {
                    val sesudah = {
                        belakang {
                            Alarm.atur(c, o)
                            Alarm.keadaan(c)
                        }
                        Unit
                    }
                    if (o.optBoolean("cekin") || o.optBoolean("rutin")) l.mintaIzinKabar(sesudah)
                    else sesudah()
                }
                "izinkan" -> {
                    l.startActivity(
                        Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                            .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, l.packageName)
                    )
                    jawab(null)
                }
                "coba" ->
                    l.mintaIzinKabar {
                        Alarm.coba(c)
                        jawab(Alarm.bolehKabar(c))
                    }
                "tombol" ->
                    if (Build.VERSION.SDK_INT >= 33)
                        l.getSystemService(StatusBarManager::class.java).let { m ->
                            val b = o.optBoolean("bicara")
                            m.requestAddTileService(
                                ComponentName(
                                    l,
                                    if (b) TombolBicara::class.java else TombolCatat::class.java,
                                ),
                                l.getString(if (b) R.string.bicara else R.string.catat_cepat),
                                Icon.createWithResource(
                                    l,
                                    if (b) R.drawable.mik else R.drawable.tulis,
                                ),
                                l.mainExecutor,
                            ) {
                                jawab(it)
                            }
                        }
                    else jawab(null)

                // Suara
                "bicara" -> {
                    l.startActivity(Intent(l, Bicara::class.java))
                    jawab(null)
                }
                "suara" ->
                    l.suara { id, teks ->
                        jawab(teks?.let { JSONObject().put("id", id).put("teks", it) })
                    }
                "suaraSampai" -> belakang { Titipan.buangUcapan(c, o.getString("id")) }

                // Sidik jari
                "sidik" -> jawab(sidik())
                "sidikSimpan" ->
                    Sidik.simpan(l, o.getString("nama"), o.getString("sandi")) { r ->
                        r.fold({ jawab(sidik()) }, ::galat)
                    }
                "sidikBuka" -> Sidik.buka(l, o.getString("nama")) { r -> r.fold(::jawab, ::galat) }
                "sidikLupakan" -> {
                    Sidik.lupakan(c)
                    jawab(sidik())
                }

                // Yang biasanya dikerjakan browser
                "bagikan" -> {
                    l.startActivity(
                        Intent.createChooser(
                            Intent(Intent.ACTION_SEND)
                                .setType("text/plain")
                                .putExtra(Intent.EXTRA_TEXT, o.getString("teks").take(100_000)),
                            null,
                        )
                    )
                    jawab(null)
                }
                "berkas" ->
                    belakang {
                        File(c.cacheDir, "keluar.json").let { f ->
                            if (o.optBoolean("awal")) f.delete()
                            f.appendText(o.getString("isi"))
                        }
                        null
                    }
                "simpanBerkas" ->
                    l.simpanBerkas(File(c.cacheDir, "keluar.json"), o.getString("nama")) {
                        jawab(it)
                    }
                else -> galat(IllegalArgumentException())
            }
        } catch (e: Exception) {
            galat(e)
        }
    }

    private fun ambilTujuan() = l.tujuan.also { l.tujuan = null }

    private fun sidik() =
        JSONObject().put("bisa", Sidik.tersedia(c)).put("nama", JSONArray(Sidik.daftar(c)))
}

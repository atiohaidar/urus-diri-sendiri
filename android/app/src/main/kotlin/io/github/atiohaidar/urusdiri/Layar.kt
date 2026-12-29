package io.github.atiohaidar.urusdiri

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsAnimation
import android.view.WindowInsetsController
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
import androidx.annotation.RequiresApi
import androidx.core.content.FileProvider
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.File
import java.io.IOException
import java.lang.ref.WeakReference

/** Layar utama: aplikasi web yang sama, di WebView bawaan HP. */
class Layar : Activity() {
    private lateinit var akar: LinearLayout
    private lateinit var atas: View
    private lateinit var bawah: View
    var web: WebView? = null
    private var jembatan: Jembatan? = null
    private var pilihBerkas: ValueCallback<Array<Uri>>? = null
    private var jawabIzin: (() -> Unit)? = null
    private var berkasKeluar: File? = null
    private var jawabBerkas: ((Boolean) -> Unit)? = null
    private var jepretan: Pair<File, Uri>? = null
    private var jawabSuara: ((String?, String?) -> Unit)? = null
    /** Halaman yang diminta notifikasi; diambil web saat siap. */
    var tujuan: String? = null

    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        akar = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        atas = View(this)
        bawah = View(this)
        akar.addView(atas, ViewGroup.LayoutParams.MATCH_PARENT, 0)
        akar.addView(bawah, ViewGroup.LayoutParams.MATCH_PARENT, 0)
        setContentView(akar)
        if (Build.VERSION.SDK_INT >= 30) window.setDecorFitsSystemWindows(false)
        else
            @Suppress("DEPRECATION")
            {
                window.decorView.systemUiVisibility =
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                        View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                        View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            }
        akar.setOnApplyWindowInsetsListener { _, i ->
            jarak(i)
            if (Build.VERSION.SDK_INT >= 30) WindowInsets.CONSUMED
            else @Suppress("DEPRECATION") i.consumeSystemWindowInsets()
        }
        if (Build.VERSION.SDK_INT >= 30) akar.setWindowInsetsAnimationCallback(IkutPapanKetik())
        val p = Simpan.tampilan(this)
        warnai(
            p.getInt("atas", getColor(R.color.dasar)),
            p.getInt("bawah", getColor(R.color.kertas)),
        )
        if (Build.VERSION.SDK_INT >= 33)
            onBackInvokedDispatcher.registerOnBackInvokedCallback(0) { kembali() }
        tujuan = tujuanDari(intent)
        pasangWeb()
    }

    private fun tujuanDari(i: Intent) =
        i.getStringExtra("buka")?.takeIf {
            it == "cekin" || it == "hari" || Regex("catatan/[\\w-]{1,64}").matches(it)
        }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        tujuan = tujuanDari(i) ?: return
        jembatan?.kabari("buka")
    }

    // ---------- tampilan ----------
    private fun jarak(i: WindowInsets) {
        val (kiri, a, kanan, b) =
            if (Build.VERSION.SDK_INT >= 30)
                i.getInsets(
                        WindowInsets.Type.systemBars() or
                            WindowInsets.Type.displayCutout() or
                            WindowInsets.Type.ime()
                    )
                    .let { listOf(it.left, it.top, it.right, it.bottom) }
            else
                @Suppress("DEPRECATION")
                listOf(
                    i.systemWindowInsetLeft,
                    i.systemWindowInsetTop,
                    i.systemWindowInsetRight,
                    i.systemWindowInsetBottom,
                )
        akar.setPadding(kiri, 0, kanan, 0)
        atas.layoutParams = atas.layoutParams.apply { height = a }
        akhirBawah = b
        if (!papanBergerak) tinggiBawah(b)
    }

    private fun tinggiBawah(t: Int) {
        if (bawah.layoutParams.height != t)
            bawah.layoutParams = bawah.layoutParams.apply { height = t }
    }

    private var papanBergerak = false
    private var akhirBawah = 0

    /**
     * Halaman naik dan turun bersama papan ketik, gambar demi gambar, bukan melompat lebih dulu.
     * Mesin web baru tampil sekitar tiga gambar sesudah ukurannya diganti, jadi ukurannya
     * mendahului sebanyak itu.
     */
    @RequiresApi(30)
    private inner class IkutPapanKetik : WindowInsetsAnimation.Callback(DISPATCH_MODE_STOP) {
        private var awal = 0
        private val selesai = Runnable {
            papanBergerak = false
            akar.requestApplyInsets()
        }

        private fun papan(a: WindowInsetsAnimation) = a.typeMask and WindowInsets.Type.ime() != 0

        override fun onPrepare(a: WindowInsetsAnimation) {
            if (!papan(a)) return
            papanBergerak = true
            awal = bawah.layoutParams.height
            akar.removeCallbacks(selesai)
            akar.postDelayed(selesai, 1500) // di Android 11 animasi yang batal tidak dikabarkan
        }

        override fun onProgress(i: WindowInsets, semua: List<WindowInsetsAnimation>): WindowInsets {
            val a = semua.find(::papan) ?: return i
            val gerak = a.interpolator
            tinggiBawah(
                if (gerak == null || a.durationMillis <= 0)
                    i.getInsets(
                            WindowInsets.Type.systemBars() or
                                WindowInsets.Type.displayCutout() or
                                WindowInsets.Type.ime()
                        )
                        .bottom
                else
                    awal +
                        ((akhirBawah - awal) *
                                gerak.getInterpolation(
                                    (a.fraction + DAHULU / a.durationMillis).coerceAtMost(1f)
                                ))
                            .toInt()
            )
            return i
        }

        override fun onEnd(a: WindowInsetsAnimation) {
            if (papan(a)) {
                akar.removeCallbacks(selesai)
                selesai.run()
            }
        }
    }

    /** Baris status dan tombol HP mengikuti warna halaman, juga saat aplikasi dibuka lagi. */
    fun warnai(a: Int, b: Int) {
        atas.setBackgroundColor(a)
        bawah.setBackgroundColor(b)
        akar.setBackgroundColor(a)
        web?.setBackgroundColor(a)
        val terang = Color.luminance(a) > .5f
        if (Build.VERSION.SDK_INT >= 30) {
            val t =
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                    WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (terang) t else 0, t)
        } else
            @Suppress("DEPRECATION")
            {
                val t =
                    View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                window.decorView.systemUiVisibility =
                    window.decorView.systemUiVisibility.let {
                        if (terang) it or t else it and t.inv()
                    }
            }
        Simpan.tampilan(this).edit().putInt("atas", a).putInt("bawah", b).apply()
    }

    // ---------- web ----------
    @SuppressLint("SetJavaScriptEnabled")
    private fun pasangWeb() {
        if (BuildConfig.ASAL.startsWith("http:"))
            WebView.setWebContentsDebuggingEnabled(true) // hanya APK uji
        val w =
            try {
                WebView(this)
            } catch (_: Exception) {
                null
            }
        if (w == null || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            akar.addView(
                TextView(this).apply {
                    text =
                        "Perbarui dulu “Android System WebView” di Play Store, lalu buka lagi Urus Diri."
                    textSize = 17f
                    setTextColor(getColor(R.color.teks))
                    setPadding(48, 96, 48, 48)
                },
                1,
            )
            return
        }
        web = w
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setGeolocationEnabled(false)
            setSupportMultipleWindows(false)
            if (Build.VERSION.SDK_INT < 30)
                @Suppress("DEPRECATION")
                {
                    allowFileAccessFromFileURLs = false
                    allowUniversalAccessFromFileURLs = false
                }
        }
        w.overScrollMode = View.OVER_SCROLL_NEVER
        // Mesin web boleh dimatikan sistem selama aplikasinya tidak tampak, supaya memori HP lega.
        w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, false)
        w.webViewClient = klien
        w.webChromeClient = kromium
        jembatan =
            Jembatan(this).also {
                WebViewCompat.addWebMessageListener(
                    w,
                    "AndroidUrusDiri",
                    setOf(BuildConfig.ASAL),
                    it,
                )
            }
        akar.addView(w, 1, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        w.setBackgroundColor(Simpan.tampilan(this).getInt("atas", getColor(R.color.dasar)))
        w.requestFocus()
        w.loadUrl(BuildConfig.ASAL + "/")
    }

    private fun lepasWeb() {
        jembatan = null
        web?.let {
            akar.removeView(it)
            it.destroy()
        }
        web = null
    }

    private fun punyaSendiri(u: Uri) = "${u.scheme}://${u.encodedAuthority}" == BuildConfig.ASAL

    private val klien =
        object : WebViewClient() {
            /** Tautan ke luar dibuka di browser, dan hanya kalau diketuk. */
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (punyaSendiri(r.url)) return false
                if (
                    r.isForMainFrame &&
                        r.hasGesture() &&
                        r.url.scheme in setOf("http", "https", "mailto", "tel")
                )
                    try {
                        startActivity(
                            Intent(Intent.ACTION_VIEW, r.url).addCategory(Intent.CATEGORY_BROWSABLE)
                        )
                    } catch (_: ActivityNotFoundException) {}
                return true
            }

            /**
             * Hanya terpakai sebelum service worker memegang halamannya (buka pertama kali):
             * kerangka diambil dari dalam APK, jadi tetap terbuka tanpa internet. Sesudah itu
             * service worker yang melayani dan memperbarui dari situsnya.
             */
            override fun shouldInterceptRequest(
                v: WebView,
                r: WebResourceRequest,
            ): WebResourceResponse? {
                val p = r.url.path ?: return null
                if (r.method != "GET" || !punyaSendiri(r.url) || p.startsWith("/api/")) return null
                val nama = if (p == "/") "index.html" else p.drop(1)
                if (".." in nama) return null
                val isi =
                    try {
                        assets.open("web/$nama")
                    } catch (_: IOException) {
                        return null
                    }
                val tipe =
                    when (nama.substringAfterLast('.')) {
                        "html" -> "text/html"
                        "js" -> "text/javascript"
                        "css" -> "text/css"
                        "svg" -> "image/svg+xml"
                        "png" -> "image/png"
                        "webmanifest" -> "application/manifest+json"
                        else -> "application/octet-stream"
                    }
                return WebResourceResponse(
                    tipe,
                    "utf-8",
                    200,
                    "OK",
                    mapOf(
                        "Content-Security-Policy" to BuildConfig.CSP,
                        "X-Content-Type-Options" to "nosniff",
                        "Referrer-Policy" to "no-referrer",
                        "Cache-Control" to "no-store",
                    ),
                    isi,
                )
            }

            /**
             * Mesin web dimatikan sistem atau macet: pasang lagi. Tulisan sudah aman di IndexedDB.
             */
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
                lepasWeb()
                if (terlihat) pasangWeb()
                return true
            }
        }
    private val kromium =
        object : WebChromeClient() {
            override fun onShowFileChooser(
                v: WebView,
                jawab: ValueCallback<Array<Uri>>,
                p: FileChooserParams,
            ): Boolean {
                pilihBerkas?.onReceiveValue(null)
                pilihBerkas = jawab
                val gambar = p.acceptTypes.any { it.startsWith("image/") }
                val i =
                    Intent(Intent.ACTION_GET_CONTENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(if (gambar) "image/*" else "*/*")
                        .putExtra(
                            Intent.EXTRA_ALLOW_MULTIPLE,
                            p.mode == FileChooserParams.MODE_OPEN_MULTIPLE,
                        )
                // Kamera ikut ditawarkan. Fotonya ditulis aplikasi kamera ke berkas sementara, jadi
                // tidak perlu izin kamera.
                jepretan = null
                val pilih =
                    if (!gambar) i
                    else
                        try {
                            val f =
                                File(cacheDir, "kamera")
                                    .apply {
                                        mkdirs()
                                        listFiles()?.forEach { it.delete() }
                                    }
                                    .resolve("foto-${System.currentTimeMillis()}.jpg")
                            val u = FileProvider.getUriForFile(this@Layar, "$packageName.berkas", f)
                            jepretan = f to u
                            val k =
                                Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                                    .putExtra(MediaStore.EXTRA_OUTPUT, u)
                                    .addFlags(
                                        Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                                            Intent.FLAG_GRANT_READ_URI_PERMISSION
                                    )
                            k.clipData = ClipData.newRawUri("", u)
                            // Tombol kamera di halaman: langsung ke kamera, tanpa memilih dulu.
                            if (p.isCaptureEnabled && k.resolveActivity(packageManager) != null) k
                            else
                                Intent.createChooser(i, "Ambil foto dari")
                                    .putExtra(
                                        Intent.EXTRA_INITIAL_INTENTS,
                                        if (k.resolveActivity(packageManager) != null) arrayOf(k)
                                        else emptyArray(),
                                    )
                        } catch (_: IllegalArgumentException) {
                            i
                        }
                return try {
                    mulai(pilih, 1)
                    true
                } catch (_: ActivityNotFoundException) {
                    pilihBerkas = null
                    false
                }
            }
        }

    // ---------- hidup dan mati ----------
    override fun onStart() {
        super.onStart()
        terlihat = true
        kini = WeakReference(this)
        if (web == null) pasangWeb() else web?.onResume()
    }

    override fun onStop() {
        terlihat = false
        CookieManager.getInstance().flush()
        web?.onPause() // JavaScript masih sempat menyimpan dan menitipkan kiriman
        super.onStop()
    }

    override fun onDestroy() {
        pilihBerkas?.onReceiveValue(null)
        lepasWeb()
        super.onDestroy()
    }

    @Suppress("OVERRIDE_DEPRECATION") override fun onBackPressed() = kembali()

    private fun kembali() {
        val j = jembatan ?: return finish()
        j.kembali { ditangani ->
            if (!ditangani) {
                val w = web
                if (w != null && w.canGoBack()) w.goBack() else moveTaskToBack(true)
            }
        }
    }

    // ---------- bantuan untuk jembatan ----------
    @Suppress("DEPRECATION")
    private fun mulai(i: Intent, kode: Int) = startActivityForResult(i, kode)

    fun mintaIzinKabar(sesudah: () -> Unit) {
        if (Build.VERSION.SDK_INT < 33 || Alarm.bolehKabar(this)) return sesudah()
        jawabIzin = sesudah
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
    }

    override fun onRequestPermissionsResult(kode: Int, izin: Array<out String>, hasil: IntArray) {
        jawabIzin?.invoke()
        jawabIzin = null
    }

    fun suara(jawab: (String?, String?) -> Unit) {
        jawabSuara?.invoke(null, null)
        jawabSuara = jawab
        mulai(Intent(this, Bicara::class.java).putExtra("untuk", "isian"), 3)
    }

    fun simpanBerkas(f: File, nama: String, jawab: (Boolean) -> Unit) {
        berkasKeluar = f
        jawabBerkas = jawab
        try {
            mulai(
                Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE, nama),
                2,
            )
        } catch (_: ActivityNotFoundException) {
            jawab(false)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(minta: Int, kode: Int, data: Intent?) {
        if (minta == 1) {
            val klip = data?.clipData
            val u =
                if (kode != RESULT_OK) null
                else if (klip != null) Array(klip.itemCount) { klip.getItemAt(it).uri }
                else data?.data?.let { arrayOf(it) }
            val asli = u?.filter { it.scheme == "content" }.orEmpty()
            val foto =
                jepretan
                    ?.takeIf { asli.isEmpty() && kode == RESULT_OK && it.first.length() > 0 }
                    ?.second
            pilihBerkas?.onReceiveValue(
                if (foto != null) arrayOf(foto) else asli.toTypedArray().takeIf { it.isNotEmpty() }
            )
            pilihBerkas = null
        } else if (minta == 3) {
            // Layar sempat dimatikan sistem: tidak ada lagi yang menunggu, jadi ucapannya dijadikan
            // catatan.
            val id = data?.getStringExtra("id")
            val teks = data?.getStringExtra("teks")?.takeIf { kode == RESULT_OK }
            val jawab = jawabSuara
            jawabSuara = null
            if (jawab != null) jawab(id, teks)
            else if (id != null) {
                Titipan.jadikan(this, id)
                adaTitipan()
            }
        } else if (minta == 2) {
            val f = berkasKeluar
            val jawab = jawabBerkas
            val u = data?.data
            berkasKeluar = null
            jawabBerkas = null
            if (kode != RESULT_OK || f == null || u == null) {
                f?.delete()
                jawab?.invoke(false)
                return
            }
            Kerja.jalan {
                val ok =
                    try {
                        contentResolver.openOutputStream(u, "wt")!!.use { o ->
                            f.inputStream().use { it.copyTo(o) }
                        }
                        true
                    } catch (_: Exception) {
                        false
                    }
                f.delete()
                Kerja.layar.post { jawab?.invoke(ok) }
            }
        }
    }

    companion object {
        @Volatile var terlihat = false
        private const val DAHULU = 45f // milidetik
        private var kini = WeakReference<Layar>(null)

        /** Ada catatan baru dari lembar catat cepat selagi layar utama terbuka. */
        fun adaTitipan() {
            kini.get()?.jembatan?.kabari("titipan")
        }
    }
}

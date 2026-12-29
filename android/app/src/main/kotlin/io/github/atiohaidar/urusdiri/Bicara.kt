package io.github.atiohaidar.urusdiri

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import android.widget.Button
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.lang.ref.WeakReference

/**
 * Bicara, lalu langsung jadi catatan. Tidak ada yang harus diisi atau disetujui; sesudahnya ada
 * Urungkan dan Buka. Setiap kata yang tertangkap langsung ditulis ke disk (Titipan.pegang), jadi
 * ditutup paksa pun tidak hilang. Dengan extra "untuk" = "isian", teksnya dikembalikan ke yang
 * meminta dan tidak dijadikan catatan.
 */
class Bicara : Activity(), RecognitionListener {
    private enum class Tahap {
        JELASKAN,
        DENGAR,
        SELESAI,
        BUNTU,
    }

    private var tahap = Tahap.JELASKAN
    private lateinit var status: TextView
    private lateinit var teks: TextView
    private lateinit var gulung: ScrollView
    private lateinit var mik: View
    private lateinit var utama: Button
    private lateinit var kedua: Button

    private var alat: SpeechRecognizer? = null
    private var id = ""
    private var waktu = 0L
    private var pasti = "" // potongan yang sudah final
    private var sementara = "" // tebakan yang masih bisa berubah
    private var tanpaInternet = false
    private var ulang = 0
    private var diminta = false // Selesai sudah ditekan, tinggal menunggu kata terakhir
    private var dimulai = 0L
    private val isian
        get() = intent.getStringExtra("untuk") == "isian"

    private val semua
        get() =
            listOf(pasti, sementara)
                .filter { it.isNotBlank() }
                .joinToString(" ")
                .replaceFirstChar { it.uppercase() }

    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        kini.get()?.takeIf { it !== this }?.finish() // hanya satu yang boleh memegang mikrofon
        kini = WeakReference(this)
        setContentView(R.layout.bicara)
        window.setGravity(Gravity.BOTTOM)
        window.setLayout(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
        )
        status = findViewById(R.id.status)
        teks = findViewById(R.id.teks)
        gulung = findViewById(R.id.gulung)
        mik = findViewById(R.id.mik)
        utama = findViewById(R.id.utama)
        kedua = findViewById(R.id.kedua)
        siapkan()
    }

    /**
     * Ditekan lagi dari panel. Selagi merekam diabaikan, supaya tekan dua kali tidak memutus
     * ucapan.
     */
    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        if (tahap == Tahap.SELESAI) {
            simpan()
            siapkan()
        } else if (tahap == Tahap.BUNTU) siapkan()
    }

    private fun tampil(
        t: Tahap,
        judul: String,
        isi: String,
        tombol: String,
        saat: () -> Unit,
        lain: String?,
        saatLain: () -> Unit = {},
    ) {
        tahap = t
        status.text = judul
        teks.text = isi
        utama.text = tombol
        utama.isEnabled = true
        utama.setOnClickListener { saat() }
        kedua.visibility = if (lain == null) View.GONE else View.VISIBLE
        kedua.text = lain
        kedua.setOnClickListener { saatLain() }
        mik.visibility = if (t == Tahap.DENGAR) View.VISIBLE else View.GONE
        if (t == Tahap.DENGAR) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    // ---------- sebelum merekam ----------
    private fun siapkan() {
        Kerja.layar.removeCallbacksAndMessages(this)
        id = Titipan.idBaru("c")
        waktu = System.currentTimeMillis()
        pasti = ""
        sementara = ""
        ulang = 0
        diminta = false
        dimulai = waktu
        tanpaInternet = !adaInternet()
        if (!SpeechRecognizer.isRecognitionAvailable(this))
            return buntu(
                "HP ini belum punya layanan suara",
                "Kamu tetap bisa mengetik. Papan ketikmu mungkin juga punya tombol mikrofon.",
            )
        if (!Simpan.tampilan(this).getBoolean("tahuSuara", false))
            return tampil(
                Tahap.JELASKAN,
                "Bicara, lalu jadi catatan",
                "Supaya jadi tulisan, suaramu diolah layanan suara bawaan HP ini, biasanya Google, dan bisa dikirim ke sana. Urus Diri hanya menyimpan tulisannya, bukan suaranya.",
                "Mulai bicara",
                {
                    Simpan.tampilan(this).edit().putBoolean("tahuSuara", true).apply()
                    izin()
                },
                lainnya(),
                ::lain,
            )
        izin()
    }

    private fun izin() {
        if (
            checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED
        ) {
            dimulai = System.currentTimeMillis()
            dengar()
        } else requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 1)
    }

    override fun onRequestPermissionsResult(kode: Int, izin: Array<out String>, hasil: IntArray) {
        if (hasil.isEmpty()) return
        if (hasil[0] == PackageManager.PERMISSION_GRANTED) {
            dimulai = System.currentTimeMillis()
            return dengar()
        }
        // Ditolak seterusnya: HP tidak akan bertanya lagi, jadi tunjukkan tempat menyalakannya.
        val bisaTanya = shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)
        tampil(
            Tahap.BUNTU,
            "Mikrofon belum diizinkan",
            "Tanpa itu ucapanmu tidak bisa didengar. Mengetik tetap bisa.",
            lainnyaPanjang(),
            ::lain,
            if (bisaTanya) "Izinkan" else "Buka pengaturan",
        ) {
            if (bisaTanya) izin()
            else {
                startActivity(
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.fromParts("package", packageName, null),
                    )
                )
                finish()
            }
        }
    }

    private fun lainnya() = if (isian) "Batal" else "Ketik saja"

    private fun lainnyaPanjang() = if (isian) "Kembali" else "Ketik saja"

    /** Pindah ke lembar tulis, membawa yang sudah terucap. Untuk isian: batal. */
    private fun lain() {
        henti()
        if (!isian) {
            val p = Simpan.tampilan(this)
            val lama = p.getString("draf", "").orEmpty()
            if (semua.isNotBlank())
                p.edit()
                    .putString(
                        "draf",
                        listOf(lama, semua).filter { it.isNotBlank() }.joinToString("\n"),
                    )
                    .putBoolean("drafSuara", true)
                    .commit()
            startActivity(Intent(this, Catat::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        kosongkan()
        finish()
    }

    private fun kosongkan() {
        Titipan.buangUcapan(this, id)
        pasti = ""
        sementara = ""
    }

    // ---------- merekam ----------
    private fun dengar() {
        if (isFinishing) return
        if (tahap != Tahap.DENGAR)
            tampil(Tahap.DENGAR, "Silakan bicara…", semua, "Selesai", ::selesai, lainnya(), ::lain)
        henti()
        alat =
            SpeechRecognizer.createSpeechRecognizer(this).also {
                it.setRecognitionListener(this)
                it.startListening(
                    Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(
                            RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM,
                        )
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "id-ID")
                        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                        .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                        .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, packageName)
                        .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, tanpaInternet)
                )
            }
    }

    private fun henti() {
        alat?.let {
            it.setRecognitionListener(null)
            it.destroy()
        }
        alat = null
    }

    private fun adaInternet() =
        getSystemService(ConnectivityManager::class.java).let {
            it.getNetworkCapabilities(it.activeNetwork)
                ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        }

    private fun baca(b: Bundle?) =
        b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()

    private fun catat() {
        teks.text = semua
        gulung.post { gulung.fullScroll(View.FOCUS_DOWN) }
        if (semua.isNotBlank()) Titipan.pegang(this, id, semua, waktu)
    }

    override fun onReadyForSpeech(p: Bundle?) {
        if (tahap == Tahap.DENGAR && !diminta) status.text = "Silakan bicara…"
    }

    override fun onBeginningOfSpeech() {
        if (!diminta) status.text = "Mendengarkan…"
    }

    override fun onRmsChanged(db: Float) {
        val s = 1f + (db.coerceIn(0f, 10f) / 10f) * .25f
        mik.scaleX = s
        mik.scaleY = s
    }

    override fun onBufferReceived(b: ByteArray?) {}

    override fun onEndOfSpeech() {}

    override fun onEvent(t: Int, p: Bundle?) {}

    override fun onPartialResults(b: Bundle?) {
        val t = baca(b)
        if (t.isNotEmpty()) {
            sementara = t
            ulang = 0
            catat()
        }
    }

    override fun onResults(b: Bundle?) {
        val t = baca(b)
        if (t.isNotEmpty()) sementara = t
        tetapkan()
        // Berhenti sebentar untuk berpikir tidak menutup rekaman. Baru selesai kalau sesudah itu
        // tetap diam.
        if (diminta || System.currentTimeMillis() - dimulai > TERLAMA) beres() else dengar()
    }

    private fun tetapkan() {
        pasti = listOf(pasti, sementara).filter { it.isNotBlank() }.joinToString(" ")
        sementara = ""
        catat()
    }

    override fun onError(e: Int) {
        tetapkan()
        if (diminta) return beres()
        val ada = pasti.isNotBlank()
        when (e) {
            SpeechRecognizer.ERROR_NO_MATCH,
            SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                if (ada) beres()
                else
                    buntu(
                        "Belum terdengar apa-apa",
                        "Coba lagi agak dekat dengan HP, atau ketik saja.",
                        lagi = true,
                    )
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                when {
                    ada -> beres()
                    checkSelfPermission(Manifest.permission.RECORD_AUDIO) !=
                        PackageManager.PERMISSION_GRANTED -> izin()
                    else ->
                        gagal(
                            "Layanan suara belum boleh memakai mikrofon",
                            "Izinnya ada di pengaturan layanan suara HP, biasanya aplikasi Google. Kamu tetap bisa mengetik.",
                        )
                }
            SpeechRecognizer.ERROR_NETWORK,
            SpeechRecognizer.ERROR_NETWORK_TIMEOUT,
            SpeechRecognizer.ERROR_SERVER,
            SERVER_PUTUS ->
                if (!tanpaInternet) {
                    tanpaInternet = true
                    dengar()
                } else
                    gagal(
                        "Belum bisa tanpa internet",
                        "Layanan suara HP ini butuh internet. Ketik saja dulu, nanti terkirim sendiri.",
                    )
            BAHASA_TAK_ADA,
            BAHASA_BELUM ->
                if (tanpaInternet)
                    gagal(
                        "Belum bisa tanpa internet",
                        "Bahasa Indonesia belum terpasang di layanan suara HP ini. Ketik saja dulu, nanti terkirim sendiri.",
                    )
                else
                    gagal(
                        "Belum bisa bahasa Indonesia",
                        "Layanan suara HP ini belum mendukung bahasa Indonesia. Kamu tetap bisa mengetik.",
                    )
            SpeechRecognizer.ERROR_AUDIO ->
                gagal(
                    "Mikrofon sedang dipakai",
                    "Mungkin sedang ada telepon atau aplikasi lain yang merekam.",
                )
            else ->
                if (ulang++ < 2)
                    Kerja.layar.postDelayed(
                        { if (tahap == Tahap.DENGAR && !diminta) dengar() },
                        this,
                        400,
                    )
                else
                    gagal(
                        "Layanan suara sedang bermasalah",
                        "Coba lagi sebentar lagi, atau ketik saja.",
                    )
        }
    }

    /** Yang sudah tertangkap tetap disimpan, walau pengenalannya terputus. */
    private fun gagal(judul: String, isi: String) =
        if (pasti.isNotBlank()) beres("Terputus, tapi sudah tersimpan")
        else buntu(judul, isi, lagi = true)

    private fun buntu(judul: String, isi: String, lagi: Boolean = false) {
        henti()
        tampil(Tahap.BUNTU, judul, isi, lainnyaPanjang(), ::lain, if (lagi) "Coba lagi" else null) {
            siapkan()
        }
    }

    // ---------- selesai ----------
    private fun selesai() {
        if (diminta) return
        diminta = true
        utama.isEnabled = false
        status.text = "Menyimpan…"
        alat?.stopListening()
        // layanan suaranya tidak menjawab
        Kerja.layar.postDelayed(
            {
                if (tahap == Tahap.DENGAR) {
                    tetapkan()
                    beres()
                }
            },
            this,
            2500,
        )
    }

    private fun beres(judul: String = "Tersimpan") {
        Kerja.layar.removeCallbacksAndMessages(this)
        henti()
        if (semua.isBlank())
            return buntu(
                "Belum terdengar apa-apa",
                "Coba lagi agak dekat dengan HP, atau ketik saja.",
                lagi = true,
            )
        if (isian) return kembalikan()
        tampil(
            Tahap.SELESAI,
            judul,
            semua,
            "Buka",
            {
                simpan().let {
                    startActivity(
                        Intent(this, Layar::class.java)
                            .putExtra("buka", "catatan/$id")
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                }
                finish()
            },
            "Urungkan",
        ) {
            kosongkan()
            tahap = Tahap.BUNTU
            Toast.makeText(this, "Tidak jadi disimpan", Toast.LENGTH_SHORT).show()
            finish()
        }
        gulung.scrollTo(0, 0)
        val lama =
            if (Build.VERSION.SDK_INT >= 29)
                getSystemService(AccessibilityManager::class.java)
                    .getRecommendedTimeoutMillis(
                        LAMA_KABAR,
                        AccessibilityManager.FLAG_CONTENT_CONTROLS or
                            AccessibilityManager.FLAG_CONTENT_TEXT,
                    )
            else LAMA_KABAR
        Kerja.layar.postDelayed({ finish() }, this, lama.toLong())
    }

    /**
     * Ucapannya jadi catatan sungguhan. Sebelum ini ia sudah aman di disk, hanya belum dikirim ke
     * mana-mana supaya Urungkan bersih.
     */
    private fun simpan() {
        if (semua.isBlank() || isian) return
        Titipan.jadikan(this, id)
        pasti = ""
        sementara = ""
        Sinkron.sekali(this)
        Layar.adaTitipan()
    }

    private fun kembalikan() {
        setResult(RESULT_OK, Intent().putExtra("id", id).putExtra("teks", semua))
        tahap = Tahap.BUNTU
        pasti = ""
        sementara = ""
        super.finish()
    }

    /** Tombol kembali atau ketuk di luar lembar: yang sudah terucap tetap disimpan. */
    override fun finish() {
        Kerja.layar.removeCallbacksAndMessages(this)
        henti()
        if (semua.isNotBlank()) {
            if (isian) return kembalikan()
            val baru = tahap == Tahap.DENGAR
            simpan()
            if (baru)
                Toast.makeText(applicationContext, "Tersimpan di Urus Diri", Toast.LENGTH_SHORT)
                    .show()
        }
        super.finish()
    }

    /** Pindah aplikasi, telepon masuk, atau layar mati: mikrofon langsung dilepas. */
    override fun onStop() {
        super.onStop()
        if (!isFinishing && tahap != Tahap.JELASKAN) finish()
    }

    override fun onDestroy() {
        Kerja.layar.removeCallbacksAndMessages(this)
        henti()
        super.onDestroy()
    }

    companion object {
        private var kini = WeakReference<Bicara>(null)
        val terbuka
            get() = kini.get()?.let { !it.isFinishing && !it.isDestroyed } == true

        private const val TERLAMA = 5 * 60_000L
        private const val LAMA_KABAR = 8000
        private const val SERVER_PUTUS = 11 // tetapannya baru ada di API 31
        private const val BAHASA_TAK_ADA = 12
        private const val BAHASA_BELUM = 13
    }
}

package io.github.atiohaidar.urusdiri

import android.app.Activity
import android.content.ContentResolver
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import java.io.ByteArrayOutputStream

/**
 * Lembar kecil untuk catat cepat, bicara, dan kiriman dari aplikasi lain. Sengaja tanpa WebView
 * supaya muncul seketika. Kiriman dari luar tidak dipercaya: hanya teks dan gambar, dan baru
 * tersimpan sesudah pengguna menekan Simpan.
 */
class Catat : Activity() {
    private lateinit var isi: EditText
    private lateinit var simpan: Button
    private lateinit var ketFoto: TextView
    private val foto = mutableListOf<ByteArray>()
    private var kiriman = false
    private var asli = ""
    private var beres = false
    private var suara = false

    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        suara = s?.getBoolean("suara") ?: Simpan.tampilan(this).getBoolean("drafSuara", false)
        setContentView(R.layout.catat)
        window.setGravity(Gravity.BOTTOM)
        window.setLayout(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
        )
        isi = findViewById(R.id.isi)
        simpan = findViewById(R.id.simpan)
        ketFoto = findViewById(R.id.foto)
        isi.maxHeight = resources.displayMetrics.heightPixels * 2 / 5
        findViewById<View>(R.id.batal).setOnClickListener {
            beres = true
            draf("")
            finish()
        }
        findViewById<View>(R.id.bicara).setOnClickListener { bicara() }
        simpan.setOnClickListener { simpanlah() }

        kiriman =
            intent.action == Intent.ACTION_SEND || intent.action == Intent.ACTION_SEND_MULTIPLE
        if (kiriman) terima(baru = s == null)
        else {
            window.setSoftInputMode(
                WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE or
                    WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
            )
            if (s == null) {
                isi.setText(Simpan.tampilan(this).getString("draf", ""))
                isi.setSelection(isi.length())
            }
            isi.requestFocus()
        }
    }

    // ---------- kiriman ----------
    private fun terima(baru: Boolean) {
        findViewById<TextView>(R.id.judul).text = "Simpan ke Urus Diri"
        findViewById<View>(R.id.bicara).visibility = View.GONE
        val alamat =
            try {
                gambar()
            } catch (_: RuntimeException) {
                emptyList()
            } // isi intent rusak
        if (baru) {
            val teks =
                try {
                        intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString().orEmpty()
                    } catch (_: RuntimeException) {
                        ""
                    }
                    .trim()
            val judul =
                try {
                        intent.getStringExtra(Intent.EXTRA_SUBJECT).orEmpty()
                    } catch (_: RuntimeException) {
                        ""
                    }
                    .replace(Regex("\\s+"), " ")
                    .trim()
                    .take(300)
            val jadi =
                if (judul.isEmpty() || teks.startsWith(judul)) teks else "$judul\n$teks".trim()
            if (jadi.length > Teks.MAKS)
                Toast.makeText(
                        this,
                        "Teksnya terlalu panjang, hanya bagian awal yang dibawa.",
                        Toast.LENGTH_LONG,
                    )
                    .show()
            isi.setText(jadi.take(Teks.MAKS))
            asli = isi.text.toString()
        }
        if (alamat.isEmpty()) {
            if (isi.text.isBlank()) {
                Toast.makeText(
                        this,
                        "Tidak ada teks atau foto yang bisa disimpan.",
                        Toast.LENGTH_LONG,
                    )
                    .show()
                beres = true
                finish()
            }
            return
        }
        isi.hint = "Tambah keterangan, boleh kosong"
        ketFoto.visibility = View.VISIBLE
        ketFoto.text = "Menyiapkan foto…"
        simpan.isEnabled = false
        val pr = contentResolver
        Kerja.jalan {
            val hasil =
                alamat.mapNotNull {
                    try {
                        Foto.kecilkan(pr, it)
                    } catch (_: Exception) {
                        null
                    } catch (_: OutOfMemoryError) {
                        null
                    }
                }
            Kerja.layar.post {
                foto += hasil
                val gagal = alamat.size - hasil.size
                ketFoto.text =
                    listOfNotNull(
                            if (hasil.isNotEmpty()) "${hasil.size} foto ikut disimpan." else null,
                            if (gagal > 0) "$gagal foto tidak bisa dibuka." else null,
                        )
                        .joinToString(" ")
                simpan.isEnabled = true
            }
        }
    }

    /**
     * Hanya content:// milik aplikasi lain. Alamat berkas langsung ditolak supaya isi aplikasi ini
     * tidak bisa dipancing keluar.
     */
    @Suppress("DEPRECATION")
    private fun gambar(): List<Uri> {
        val a =
            if (intent.action == Intent.ACTION_SEND_MULTIPLE)
                intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
            else listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
        if (a.size > 10)
            Toast.makeText(this, "Paling banyak 10 foto sekali kirim.", Toast.LENGTH_LONG).show()
        return a.filter {
                it.scheme == ContentResolver.SCHEME_CONTENT &&
                    it.authority?.startsWith(packageName) != true
            }
            .take(10)
    }

    // ---------- bicara ----------
    @Suppress("DEPRECATION")
    private fun bicara() =
        startActivityForResult(Intent(this, Bicara::class.java).putExtra("untuk", "isian"), 1)

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(minta: Int, kode: Int, data: Intent?) {
        val teks = data?.getStringExtra("teks").orEmpty()
        if (minta != 1 || kode != RESULT_OK || teks.isEmpty()) return
        val lama = isi.text.toString().trimEnd()
        isi.setText(if (lama.isEmpty()) teks else "$lama $teks")
        isi.setSelection(isi.length())
        suara = true
        draf(isi.text.toString())
        data?.getStringExtra("id")?.let { Titipan.buangUcapan(this, it) }
    }

    // ---------- simpan ----------
    private fun simpanlah(): Boolean {
        val teks = Teks.dariPolos(isi.text.toString())
        if (beres) return true
        if (teks.isBlank() && foto.isEmpty()) {
            finish()
            return true
        }
        try {
            val id = foto.map { b -> Titipan.idBaru("g").also { Titipan.simpanFoto(this, it, b) } }
            Titipan.simpan(
                this,
                (listOf(teks).filter { it.isNotBlank() } + id.map { "![](foto:$it)" }).joinToString(
                    "\n"
                ),
                id,
                suara,
            )
        } catch (_: Exception) {
            Toast.makeText(
                    this,
                    "Belum tersimpan. Penyimpanan HP mungkin penuh.",
                    Toast.LENGTH_LONG,
                )
                .show()
            return false
        }
        beres = true
        draf("")
        Sinkron.sekali(this)
        Layar.adaTitipan()
        Toast.makeText(this, "Tersimpan di Urus Diri", Toast.LENGTH_SHORT).show()
        finish()
        return true
    }

    private fun draf(t: String) =
        Simpan.tampilan(this)
            .edit()
            .putString("draf", t)
            .putBoolean("drafSuara", suara && t.isNotBlank())
            .commit()

    /**
     * Ditutup tanpa menekan Batal: yang sudah diketik tetap disimpan. Kiriman yang belum disentuh
     * dianggap batal.
     */
    override fun finish() {
        if (
            !beres && !kiriman && isi.text.isNotBlank() ||
                !beres && kiriman && isi.text.toString() != asli
        ) {
            if (simpanlah()) return
            beres = true
        }
        super.finish()
    }

    override fun onSaveInstanceState(s: Bundle) {
        super.onSaveInstanceState(s)
        s.putBoolean("suara", suara)
    }

    override fun onStop() {
        super.onStop()
        if (!beres && !kiriman) draf(isi.text.toString())
    }
}

/**
 * Ukuran dan mutunya sama dengan `kecilkan` di public/js/catatan.js. Menulis ulang gambar juga
 * membuang info lokasi di dalamnya.
 */
object Foto {
    private const val MAKS = 260_000

    fun kecilkan(r: ContentResolver, u: Uri): ByteArray? {
        val b =
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(r, u)) { d, info, _ ->
                val s = minOf(1.0, 1400.0 / maxOf(info.size.width, info.size.height))
                d.setTargetSize(
                    maxOf(1, (info.size.width * s).toInt()),
                    maxOf(1, (info.size.height * s).toInt()),
                )
                d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            }
        var hasil: ByteArray? = null
        for ((sisi, mutu) in listOf(1400 to 72, 1200 to 62, 1000 to 55, 800 to 45)) {
            val s = minOf(1.0, sisi.toDouble() / maxOf(b.width, b.height))
            val k =
                if (s < 1)
                    Bitmap.createScaledBitmap(
                        b,
                        maxOf(1, (b.width * s).toInt()),
                        maxOf(1, (b.height * s).toInt()),
                        true,
                    )
                else b
            val o = ByteArrayOutputStream()
            @Suppress("DEPRECATION")
            k.compress(
                if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY
                else Bitmap.CompressFormat.WEBP,
                mutu,
                o,
            )
            hasil = o.toByteArray()
            if (hasil.size <= MAKS) break
        }
        return hasil?.takeIf { it.size <= 600_000 }
    }
}

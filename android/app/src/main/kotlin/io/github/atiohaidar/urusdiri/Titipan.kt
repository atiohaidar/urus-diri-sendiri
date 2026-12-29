package io.github.atiohaidar.urusdiri

import android.content.Context
import java.io.File
import java.security.SecureRandom
import org.json.JSONArray
import org.json.JSONObject

/**
 * Catatan yang dibuat di luar layar web (catat cepat, kiriman aplikasi lain). Disimpan sebagai
 * berkas sampai layar web mengambilnya dan melapor sudah tersimpan. ID-nya dibuat di sini, jadi
 * mengambil dua kali tidak menggandakan.
 */
object Titipan {
    private fun map(c: Context) = Simpan.map(c, "titipan")

    private fun aman(id: String) = id.takeIf { Regex("[\\w-]{1,64}").matches(it) }

    fun idBaru(awalan: String) =
        awalan +
            System.currentTimeMillis().toString(36) +
            ByteArray(6)
                .also { SecureRandom().nextBytes(it) }
                .joinToString("") { (it.toInt() and 255).toString(36).padStart(2, '0') }

    fun simpanFoto(c: Context, id: String, isi: ByteArray) =
        Simpan.tulis(File(map(c), "$id.webp"), isi)

    fun foto(c: Context, id: String): ByteArray? =
        aman(id)?.let { File(map(c), "$it.webp") }?.takeIf { it.exists() }?.readBytes()

    /** `teks` sudah dalam format catatan. */
    fun simpan(
        c: Context,
        teks: String,
        foto: List<String>,
        suara: Boolean = false,
        id: String = idBaru("c"),
        waktu: Long = System.currentTimeMillis(),
    ) =
        Simpan.tulis(
            File(map(c), "$id.json"),
            JSONObject()
                .put("id", id)
                .put("teks", teks)
                .put("waktu", waktu)
                .put("foto", JSONArray(foto))
                .apply { if (suara) put("suara", 1) }
                .toString()
                .toByteArray(),
        )

    // ---------- ucapan yang belum selesai ----------
    /**
     * Ucapan yang masih dipegang layar bicara. Yang tidak dipegang siapa-siapa berarti tertinggal,
     * dan dijadikan catatan.
     */
    @Volatile private var dipegang: String? = null

    private fun ucapan(c: Context) = Simpan.map(c, "ucapan")

    /**
     * Ditulis tiap kata bertambah. Aplikasi boleh mati kapan saja; yang sudah tertangkap tetap ada.
     */
    @Synchronized
    fun pegang(c: Context, id: String, teks: String, waktu: Long) {
        dipegang = id
        val f = File(ucapan(c), "$id.json")
        val s = File(ucapan(c), "$id.tmp")
        s.writeText(JSONObject().put("teks", teks).put("waktu", waktu).toString())
        s.renameTo(f)
    }

    @Synchronized
    fun buangUcapan(c: Context, id: String) {
        aman(id)?.let { File(ucapan(c), "$it.json").delete() }
        if (dipegang == id) dipegang = null
    }

    @Synchronized
    fun jadikan(c: Context, id: String) {
        val f = File(ucapan(c), "$id.json")
        val o =
            try {
                JSONObject(f.readText())
            } catch (_: Exception) {
                null
            }
        if (o != null && o.optString("teks").isNotBlank())
            simpan(
                c,
                Teks.dariPolos(o.getString("teks")),
                emptyList(),
                true,
                id,
                o.getLong("waktu"),
            )
        f.delete()
        if (dipegang == id) dipegang = null
    }

    /** Halaman web dimuat ulang, jadi tidak ada lagi yang menunggu ucapannya. */
    @Synchronized
    fun lepas() {
        if (!Bicara.terbuka) dipegang = null
    }

    @Synchronized
    fun pulihkan(c: Context) {
        ucapan(c)
            .listFiles { f -> f.name.endsWith(".json") }
            ?.forEach { f ->
                f.name.removeSuffix(".json").let { if (it != dipegang) jadikan(c, it) }
            }
    }

    fun semua(c: Context): List<JSONObject> =
        pulihkan(c)
            .let { map(c).listFiles { f -> f.name.endsWith(".json") } ?: emptyArray() }
            .sortedBy { it.name }
            .mapNotNull {
                try {
                    JSONObject(it.readText())
                } catch (_: Exception) {
                    null
                }
            }

    /**
     * terkirim: sudah diterima server. tiba: salinannya sudah ada di tarikan, jadi web tidak perlu
     * membuatnya lagi.
     */
    fun tandai(c: Context, id: String, tanda: String) {
        val f = File(map(c), (aman(id) ?: return) + ".json")
        if (f.exists())
            Simpan.tulis(f, JSONObject(f.readText()).put(tanda, true).toString().toByteArray())
    }

    fun hapus(c: Context, id: String) {
        val f = File(map(c), (aman(id) ?: return) + ".json")
        val foto =
            try {
                JSONObject(f.readText()).getJSONArray("foto")
            } catch (_: Exception) {
                JSONArray()
            }
        f.delete()
        for (i in 0 until foto.length()) aman(foto.getString(i))?.let {
            File(map(c), "$it.webp").delete()
        }
    }
}

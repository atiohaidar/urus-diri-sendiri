package io.github.atiohaidar.urusdiri

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.util.Base64
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

/**
 * Sinkron di belakang layar, tanpa menyalakan WebView. Penggabungan tetap hanya di web (sinkron.js
 * dan gabung.js):
 * - Yang ditarik dari server disimpan mentah, lalu diserahkan ke web saat aplikasi dibuka.
 * - Yang dikirim adalah paket yang sudah disusun web. Kalau web nanti melihat paket itu sudah
 *   sampai, ia memperlakukannya seperti kiriman yang jawabannya sempat hilang, dan itu sudah
 *   ditangani dengan aman.
 */
class Sinkron : JobService() {
    @Volatile private var berhenti = false

    override fun onStartJob(p: JobParameters): Boolean {
        berhenti = false
        Kerja.jalan {
            val lagi =
                try {
                    Server.jalankan(applicationContext) { berhenti }
                } catch (_: Exception) {
                    true
                }
            if (!berhenti) jobFinished(p, lagi && p.jobId == SEKALI)
        }
        return true
    }

    override fun onStopJob(p: JobParameters): Boolean {
        berhenti = true
        return p.jobId == SEKALI
    }

    companion object {
        const val BERKALA = 1
        const val SEKALI = 2
        private const val JARAK = 4 * 3600_000L

        /** Berkala: tiap empat jam, hanya kalau ada jaringan dan baterai tidak lemah. */
        fun pasang(c: Context) {
            val j = c.getSystemService(JobScheduler::class.java)
            if (Simpan.sinkron(c).getString("akun", null) == null) {
                j.cancel(BERKALA)
                j.cancel(SEKALI)
                return
            }
            if (j.getPendingJob(BERKALA) == null)
                j.schedule(
                    JobInfo.Builder(BERKALA, ComponentName(c, Sinkron::class.java))
                        .setPeriodic(JARAK, JARAK / 4)
                        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                        .setRequiresBatteryNotLow(true)
                        .setPersisted(true)
                        .build()
                )
        }

        /** Ada yang perlu dikirim: sekali saja, begitu ada jaringan. */
        fun sekali(c: Context) {
            if (Simpan.sinkron(c).getString("akun", null) == null) return
            c.getSystemService(JobScheduler::class.java)
                .schedule(
                    JobInfo.Builder(SEKALI, ComponentName(c, Sinkron::class.java))
                        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                        .setBackoffCriteria(60_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                        .setPersisted(true)
                        .build()
                )
        }
    }
}

object Server {
    private const val MAKS_TARIKAN = 4_000_000L
    /**
     * Dipegang selama bicara dengan server. Web menunggu kunci ini sebelum menyinkronkan sendiri.
     */
    private val kunci = Any()

    private class PerluMasuk : Exception()

    private fun kiriman(c: Context) = File(Simpan.map(c, "sinkron"), "kiriman.json")

    private fun tarikan(c: Context) = Simpan.map(c, "tarikan")

    /** true kalau perlu dicoba lagi nanti. */
    fun jalankan(c: Context, berhenti: () -> Boolean): Boolean =
        synchronized(kunci) {
            val stop = { berhenti() || Layar.terlihat }
            try {
                if (!stop()) kirimPaket(c)
                if (!stop()) kirimTitipan(c)
                if (!stop()) tarik(c, stop)
                false
            } catch (_: PerluMasuk) {
                false
            } catch (_: IOException) {
                true
            }
        }

    private fun minta(
        c: Context,
        metode: String,
        jalur: String,
        badan: ByteArray? = null,
        tipe: String? = null,
    ): String {
        val p = Simpan.sinkron(c)
        val h = URL(BuildConfig.ASAL + jalur).openConnection() as HttpURLConnection
        var tuntas = false
        try {
            h.requestMethod = metode
            h.connectTimeout = 15_000
            h.readTimeout = 20_000
            h.instanceFollowRedirects = false
            h.useCaches = false
            h.setRequestProperty("Cookie", p.getString("kue", ""))
            h.setRequestProperty("x-akun", p.getString("akun", ""))
            if (badan != null) {
                h.doOutput = true
                h.setRequestProperty("content-type", tipe)
                h.setFixedLengthStreamingMode(badan.size)
                h.outputStream.use { it.write(badan) }
            }
            val kode = h.responseCode
            if (kode == 401) throw PerluMasuk()
            if (kode !in 200..299) throw IOException("HTTP $kode")
            val isi = h.inputStream.use { it.readBytes() }.toString(Charsets.UTF_8)
            tuntas = true
            return isi
        } finally {
            // Yang tuntas dibiarkan: permintaan berikutnya memakai sambungan yang sama, tanpa salaman TLS lagi.
            if (!tuntas) h.disconnect()
        }
    }

    // ---------- keluar ----------
    private fun kirimPaket(c: Context) {
        val f = kiriman(c)
        if (!f.exists()) return
        val o = JSONObject(f.readText())
        if (o.getString("akun") != Simpan.sinkron(c).getString("akun", null)) {
            f.delete()
            return
        }
        val foto = o.getJSONArray("foto")
        for (i in 0 until foto.length()) foto.getJSONObject(i).let {
            minta(
                c,
                "PUT",
                "/api/foto/" + it.getString("id"),
                Base64.decode(it.getString("data"), Base64.DEFAULT),
                it.getString("tipe"),
            )
        }
        // Ditolak karena bentrok pun tidak apa-apa: web yang menggabungkannya nanti.
        o.optString("badan")
            .takeIf { it.isNotEmpty() }
            ?.let { minta(c, "POST", "/api/sinkron", it.toByteArray(), "application/json") }
        f.delete()
    }

    /**
     * Catatan dari catat cepat selalu baru dan ID-nya unik, jadi bisa dikirim tanpa menggabungkan
     * apa pun.
     */
    private fun kirimTitipan(c: Context) {
        for (t in Titipan.semua(c)) {
            if (t.optBoolean("terkirim")) continue
            val id = t.getString("id")
            val foto = t.getJSONArray("foto")
            for (i in 0 until foto.length()) Titipan.foto(c, foto.getString(i))?.let {
                minta(c, "PUT", "/api/foto/" + foto.getString(i), it, "image/webp")
            }
            val w = t.getLong("waktu")
            val isi =
                """{"dibuat":$w,"diubah":$w,${if (t.has("suara")) "\"suara\":1," else ""}"teks":${Teks.kutip(t.getString("teks"))}}"""
            minta(
                c,
                "POST",
                "/api/sinkron",
                """{"data":[{"id":"$id","jenis":"catatan","isi":${Teks.kutip(isi)},"dasar":0,"kode":"${id.takeLast(7)}"}]}"""
                    .toByteArray(),
                "application/json",
            )
            Titipan.tandai(c, id, "terkirim")
        }
    }

    // ---------- masuk ----------
    /**
     * Halaman tarikan yang bersambung dari penunjuk web: pasangan (sejak, sampai) dan berkasnya.
     */
    private fun halaman(c: Context): List<Triple<Long, Long, File>> {
        var ujung = Simpan.sinkron(c).getLong("sampai", 0)
        val hasil = mutableListOf<Triple<Long, Long, File>>()
        val semua =
            (tarikan(c).listFiles() ?: emptyArray())
                .mapNotNull { f ->
                    Regex("(\\d+)-(\\d+)\\.json").matchEntire(f.name)?.destructured?.let { (a, b) ->
                        Triple(a.toLong(), b.toLong(), f)
                    }
                }
                .sortedBy { it.first }
        for (h in semua) if (h.first <= ujung && h.second > ujung) {
            hasil += h
            ujung = h.second
        } else h.third.delete()
        return hasil
    }

    private fun tarik(c: Context, stop: () -> Boolean) {
        while (!stop()) {
            val ada = halaman(c)
            if (ada.sumOf { it.third.length() } > MAKS_TARIKAN)
                return // sisanya ditarik web saat dibuka
            val sejak = ada.lastOrNull()?.second ?: Simpan.sinkron(c).getLong("sampai", 0)
            val teks = minta(c, "GET", "/api/sinkron?sejak=$sejak")
            val o = JSONObject(teks)
            if (o.optBoolean("ulang")) return
            val data = o.getJSONArray("data")
            val sampai = o.getLong("sampai")
            if (data.length() == 0 || sampai <= sejak) return
            Simpan.tulis(File(tarikan(c), "$sejak-$sampai.json"), teks.toByteArray())
            val titipan = Titipan.semua(c).map { it.getString("id") }.toSet()
            for (i in 0 until data.length()) data.getJSONObject(i).let { b ->
                val id = b.getString("id")
                if (id in titipan) Titipan.tandai(c, id, "tiba")
                if (id.startsWith("hari-") && !b.isNull("isi"))
                    Alarm.hariDariServer(c, id.drop(5), JSONObject(b.getString("isi")))
                if (b.optString("jenis") == "tugas")
                    Alarm.tugasDariServer(
                        c,
                        id,
                        if (b.optInt("hapus") == 1 || b.isNull("isi")) null
                        else JSONObject(b.getString("isi")),
                    )
                if (b.optString("jenis") == "rutin")
                    Alarm.dariServer(
                        c,
                        id,
                        if (b.optInt("hapus") == 1 || b.isNull("isi")) null
                        else JSONObject(b.getString("isi")),
                    )
            }
            if (!o.optBoolean("lagi")) return
        }
    }

    // ---------- dipanggil jembatan ----------
    fun ambilTarikan(c: Context): JSONArray =
        synchronized(kunci) {
            JSONArray(
                halaman(c).map {
                    JSONObject().put("sejak", it.first).put("isi", it.third.readText())
                }
            )
        }

    /**
     * Web akan menyinkronkan sendiri: tunggu yang sedang berjalan, lalu buang paket yang belum
     * terkirim.
     */
    fun lepaskan(c: Context) = synchronized(kunci) { kiriman(c).delete() }

    fun titip(c: Context, o: JSONObject) {
        synchronized(kunci) { Simpan.tulis(kiriman(c), o.toString().toByteArray()) }
        Sinkron.sekali(c)
    }

    fun keadaan(c: Context, akun: String?, kue: String?, sampai: Long) {
        val p = Simpan.sinkron(c)
        if (akun != p.getString("akun", null))
            synchronized(kunci) {
                kiriman(c).delete()
                tarikan(c).listFiles()?.forEach { it.delete() }
            }
        if (akun == null) p.edit().clear().commit()
        else
            p.edit()
                .putString("akun", akun)
                .putString("kue", kue)
                .putLong("sampai", sampai)
                .commit()
        synchronized(kunci) { halaman(c) } // sekalian membuang tarikan yang sudah dipakai web
        Sinkron.pasang(c)
    }
}

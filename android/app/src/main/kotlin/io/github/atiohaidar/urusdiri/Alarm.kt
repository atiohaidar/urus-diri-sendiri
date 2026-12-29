package io.github.atiohaidar.urusdiri

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject

/**
 * Pengingat. Selalu hanya ada satu alarm yang terpasang, yaitu yang terdekat; saat berbunyi, yang
 * berikutnya dipasang. Tidak ada layanan yang hidup di antaranya.
 */
class Pengingat : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val id = i.getStringExtra("id").orEmpty()
        when (i.action) {
            Alarm.SUDAH -> Alarm.sudah(c, id, i.getStringExtra("tanggal").orEmpty())
            Alarm.TUNDA ->
                Alarm.tunda(
                    c,
                    id,
                    i.getStringExtra("nama").orEmpty(),
                    i.getStringExtra("jenis").orEmpty(),
                )
            Alarm.CUKUP -> Alarm.cukup(c)
            Alarm.PILIH ->
                Alarm.jawab(
                    c,
                    i.getStringExtra("pilih").orEmpty(),
                    i.getStringExtra("tanggal").orEmpty(),
                    null,
                )
            Alarm.JAWAB ->
                Alarm.jawab(
                    c,
                    RemoteInput.getResultsFromIntent(i)
                        ?.getCharSequence("teks")
                        ?.toString()
                        .orEmpty(),
                    i.getStringExtra("tanggal").orEmpty(),
                    i.getStringExtra("overall"),
                )
            Alarm.TUTUP -> Alarm.hentikan(c, id)
            // waktunya berbunyi, HP baru menyala, jam berubah, atau aplikasi diperbarui
            else -> Alarm.periksa(c)
        }
    }
}

object Alarm {
    const val BUNYI = "io.github.atiohaidar.urusdiri.BUNYI"
    const val SUDAH = "io.github.atiohaidar.urusdiri.SUDAH"
    const val TUNDA = "io.github.atiohaidar.urusdiri.TUNDA"
    const val TUTUP = "io.github.atiohaidar.urusdiri.TUTUP"
    const val CUKUP = "io.github.atiohaidar.urusdiri.CUKUP"
    const val JAWAB = "io.github.atiohaidar.urusdiri.JAWAB"
    const val PILIH = "io.github.atiohaidar.urusdiri.PILIH"
    private const val AWAL = """["Berkesan","Produktif","Biasa","Capek"]"""
    private const val TERLAMBAT =
        3 * 3600_000L // HP mati saat waktunya: masih dikabari kalau belum lewat tiga jam
    private const val LAMA_BUNYI = 2 * 60_000L

    /**
     * Isian hari yang berarti pertanyaannya sudah dijawab. Pasangannya `terjawab` di
     * public/js/cerita.js.
     */
    private val TERISI = listOf("overall", "momen", "berhasil", "hambatan", "besok", "kerja")

    private fun terjawab(isi: JSONObject) =
        TERISI.any { isi.optString(it).isNotBlank() } ||
            (isi.optJSONObject("foto")?.length() ?: 0) > 0

    // ---------- data ----------
    private fun rencana(p: SharedPreferences): Rencana {
        val daftar = JSONArray(p.getString("rutin", "[]"))
        val rutin =
            if (!p.getBoolean("rutinNyala", false)) emptyList()
            else
                (0 until daftar.length()).mapNotNull {
                    rutin(daftar.optJSONObject(it) ?: return@mapNotNull null)
                }
        val kota =
            if (p.getBoolean("cekin", false) && p.getBoolean("cerita", true))
                Kota.cari(p.getString("kota", null))
            else null
        val cek = JSONObject(p.getString("cek", "{}")!!)
        val sudah = cek.optJSONArray("sudah") ?: JSONArray()
        return Rencana(
            rutin,
            kota,
            p.getInt("jeda", 0),
            cek.optString("tanggal"),
            (0 until sudah.length()).map { sudah.getString(it) }.toSet(),
            cek.optBoolean("terisi"),
            tunda(p),
        )
    }

    private fun rutin(o: JSONObject): Rutin? {
        val jam =
            try {
                LocalTime.parse(o.optString("jam"))
            } catch (_: Exception) {
                return null
            }
        val hari = o.optJSONArray("hari") ?: JSONArray()
        return Rutin(
            o.optString("id"),
            o.optString("nama").take(120),
            jam,
            (0 until hari.length()).map { hari.optInt(it) }.toSet(),
            o.optString("mulai"),
            o.optString("arsip"),
            o.optString("ingat"),
        )
    }

    private fun tunda(p: SharedPreferences) =
        JSONArray(p.getString("tunda", "[]")).let { a ->
            (0 until a.length())
                .map { a.getJSONObject(it) }
                .map {
                    Acara(
                        it.getLong("waktu"),
                        it.getString("jenis"),
                        it.getString("id"),
                        it.getString("nama"),
                    )
                }
        }

    private fun simpanTunda(p: SharedPreferences, isi: List<Acara>) =
        p.edit()
            .putString(
                "tunda",
                JSONArray(
                        isi.map {
                            JSONObject()
                                .put("waktu", it.waktu)
                                .put("jenis", it.jenis)
                                .put("id", it.id)
                                .put("nama", it.nama)
                        }
                    )
                    .toString(),
            )
            .commit()

    // ---------- jadwal ----------
    /** Bunyikan yang sudah waktunya, lalu pasang yang berikutnya. Aman dipanggil kapan saja. */
    @Synchronized
    fun periksa(c: Context) {
        val p = Simpan.jadwal(c)
        val kini = System.currentTimeMillis()
        val r = rencana(p)
        val dari = maxOf(minOf(p.getLong("terakhir", kini), kini), kini - TERLAMBAT)
        val tiba = r.antara(dari, kini, ZoneId.systemDefault())
        p.edit().putLong("terakhir", kini).commit()
        val sisa = r.tunda.filter { it.waktu > kini }.toMutableList()
        for (a in tiba) {
            tampil(c, a, kini)
            if (a.jenis == "alarm") {
                sisa.removeAll { it.id == a.id }
                sisa += Acara(kini + LAMA_BUNYI, "reda", a.id, a.nama)
            }
        }
        simpanTunda(p, sisa)
        pasang(c, kini)
    }

    private fun pasang(c: Context, kini: Long) {
        val m = c.getSystemService(AlarmManager::class.java)
        val pi =
            PendingIntent.getBroadcast(
                c,
                0,
                Intent(c, Pengingat::class.java).setAction(BUNYI),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        val a =
            rencana(Simpan.jadwal(c)).berikut(kini, ZoneId.systemDefault()) ?: return m.cancel(pi)
        if (Build.VERSION.SDK_INT >= 31 && !m.canScheduleExactAlarms())
            m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.waktu, pi)
        else if (a.jenis == "alarm")
            m.setAlarmClock(AlarmManager.AlarmClockInfo(a.waktu, buka(c, "hari")), pi)
        else m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.waktu, pi)
    }

    private inline fun ubah(c: Context, isi: SharedPreferences.Editor.() -> Unit) {
        periksa(c) // yang sudah waktunya diselesaikan dulu dengan data lama
        Simpan.jadwal(c).edit().apply(isi).commit()
        pasang(c, System.currentTimeMillis())
    }

    /** Data rutin dan centang terbaru dari layar web. */
    @Synchronized
    fun dariWeb(
        c: Context,
        rutin: JSONArray,
        cek: JSONObject,
        cerita: Boolean,
        pilihan: JSONArray?,
    ) {
        if (pilihan != null)
            Simpan.jadwal(c).edit().putString("pilihan", pilihan.toString()).commit()
        val ada = (0 until rutin.length()).map { rutin.getJSONObject(it).getString("id") }.toSet()
        val lama =
            JSONArray(Simpan.jadwal(c).getString("rutin", "[]")).let { a ->
                (0 until a.length()).map { a.getJSONObject(it).optString("id") }
            }
        ubah(c) {
            putString("rutin", rutin.toString())
            putString("cek", cek.toString())
            putBoolean("cerita", cerita)
        }
        for (id in lama) if (id !in ada) hentikan(c, id) // tugasnya selesai atau dihapus
        if (!cerita) c.getSystemService(NotificationManager::class.java).cancel("cekin", 1)
        sudahTakPerlu(c)
    }

    /**
     * Hari ini sudah diceritakan atau dicentang di perangkat lain: pengingatnya tidak perlu muncul
     * lagi.
     */
    @Synchronized
    fun hariDariServer(c: Context, tanggal: String, isi: JSONObject) {
        if (tanggal != LocalDate.now().toString()) return
        val cek =
            JSONObject()
                .put("tanggal", tanggal)
                .put("sudah", isi.optJSONObject("cek")?.names() ?: JSONArray())
                .put("terisi", terjawab(isi))
                .put(
                    "bercerita",
                    isi.optString("momen").isNotBlank() ||
                        (isi.optJSONObject("foto")?.length() ?: 0) > 0,
                )
        ubah(c) { putString("cek", cek.toString()) }
        sudahTakPerlu(c)
    }

    /** Notifikasi yang telanjur tampil ikut hilang kalau sudah dikerjakan. */
    private fun sudahTakPerlu(c: Context) {
        val cek = JSONObject(Simpan.jadwal(c).getString("cek", "{}")!!)
        if (cek.optString("tanggal") != LocalDate.now().toString()) return
        val m = c.getSystemService(NotificationManager::class.java)
        // Yang sedang menanyakan momennya dibiarkan sampai momennya terisi.
        val lanjut =
            m.activeNotifications.any {
                it.tag == "cekin" && it.notification.extras.getBoolean("lanjut")
            }
        if (cek.optBoolean(if (lanjut) "bercerita" else "terisi")) m.cancel("cekin", 1)
        cek.optJSONArray("sudah")?.let { a ->
            for (i in 0 until a.length()) hentikan(c, a.getString(i))
        }
    }

    /** Tugas berjam dari perangkat lain, disusun sama dengan `lapor` di public/js/android.js. */
    fun tugasDariServer(c: Context, id: String, isi: JSONObject?) {
        val t =
            try {
                LocalDate.parse(isi?.optString("tanggal").orEmpty())
            } catch (_: Exception) {
                null
            }
        val perlu =
            isi != null &&
                t != null &&
                isi.optString("jam").isNotEmpty() &&
                (isi.isNull("selesai") || isi.optString("selesai").isEmpty())
        dariServer(
            c,
            id,
            if (!perlu) null
            else
                JSONObject()
                    .put("nama", isi!!.optString("teks"))
                    .put("jam", isi.getString("jam"))
                    .put("mulai", t.toString())
                    .put("arsip", t!!.plusDays(1).toString())
                    .put("ingat", isi.optString("ingat")),
        )
    }

    /** Rutin yang diubah di perangkat lain, dari sinkron di belakang layar. */
    @Synchronized
    fun dariServer(c: Context, id: String, isi: JSONObject?) {
        val lama = JSONArray(Simpan.jadwal(c).getString("rutin", "[]"))
        val baru = JSONArray()
        for (i in 0 until lama.length()) lama.getJSONObject(i).let {
            if (it.optString("id") != id) baru.put(it)
        }
        if (isi != null)
            baru.put(
                isi.put("id", id).apply {
                    if (isNull("arsip")) remove("arsip")
                    if (optString("ingat").isEmpty()) put("ingat", "notif")
                }
            )
        ubah(c) { putString("rutin", baru.toString()) }
        if (isi == null) hentikan(c, id)
    }

    @Synchronized
    fun atur(c: Context, o: JSONObject) =
        ubah(c) {
            if (o.has("cekin")) putBoolean("cekin", o.getBoolean("cekin"))
            if (o.has("rutin")) putBoolean("rutinNyala", o.getBoolean("rutin"))
            if (o.has("jeda")) putInt("jeda", o.getInt("jeda").coerceIn(0, 240))
            if (o.has("kota")) Kota.cari(o.getString("kota"))?.let { putString("kota", it.nama) }
        }

    fun keadaan(c: Context): JSONObject {
        val p = Simpan.jadwal(c)
        val kota = Kota.cari(p.getString("kota", null))
        return JSONObject()
            .put("cekin", p.getBoolean("cekin", false))
            .put("rutin", p.getBoolean("rutinNyala", false))
            .put("kota", kota?.nama)
            .put("jeda", p.getInt("jeda", 0))
            .put("maghrib", kota?.let { Matahari.maghrib(it, LocalDate.now()) })
            .put("izin", bolehKabar(c))
    }

    /** Keluar akun: jadwal rutinnya ikut dibersihkan. Pilihan kota tetap. */
    @Synchronized
    fun lupakan(c: Context) {
        c.getSystemService(NotificationManager::class.java).cancelAll()
        Simpan.jadwal(c)
            .edit()
            .remove("rutin")
            .remove("cek")
            .remove("tunda")
            .remove("centang")
            .remove("jawaban")
            .remove("pilihan")
            .commit()
        pasang(c, System.currentTimeMillis())
    }

    // ---------- tombol di notifikasi ----------
    /** Centang dari notifikasi dititipkan, lalu ditulis oleh layar web saat dibuka. */
    @Synchronized
    fun sudah(c: Context, id: String, tanggal: String) {
        val p = Simpan.jadwal(c)
        val a =
            JSONArray(p.getString("centang", "[]"))
                .put(JSONObject().put("rutin", id).put("tanggal", tanggal))
        p.edit().putString("centang", a.toString()).commit()
        hentikan(c, id)
        Layar.adaTitipan()
    }

    /** "Jangan ingatkan lagi" langsung dari notifikasinya. */
    @Synchronized
    fun cukup(c: Context) {
        ubah(c) { putBoolean("cekin", false) }
        c.getSystemService(NotificationManager::class.java).cancel("cekin", 1)
        android.widget.Toast.makeText(
                c,
                "Ajakan harian dimatikan. Bisa dinyalakan lagi di Pengaturan.",
                android.widget.Toast.LENGTH_LONG,
            )
            .show()
    }

    /**
     * Jawaban cerita harian langsung dari notifikasinya. Dititipkan seperti centang, lalu ditulis
     * oleh layar web. Pilihan yang dikenal atau satu kata berarti overall; selebihnya sudah berupa
     * cerita. Sesudah overall, momennya ditanyakan di tempat yang sama.
     */
    @Synchronized
    fun jawab(c: Context, mentah: String, tanggal: String, overall: String?) {
        val teks = mentah.trim().take(20_000)
        if (teks.isEmpty()) return tanyaCerita(c, tanggal, overall)
        val pilih =
            if (overall != null) null
            else
                pilihan(c).firstOrNull { it.equals(teks, true) }
                    ?: teks.takeIf { it.length <= 24 && it.none(Char::isWhitespace) }
        val p = Simpan.jadwal(c)
        val a =
            JSONArray(p.getString("jawaban", "[]"))
                .put(
                    JSONObject()
                        .put("tanggal", tanggal)
                        .put("waktu", System.currentTimeMillis())
                        .put(if (pilih != null) "overall" else "momen", pilih ?: teks)
                )
        p.edit().putString("jawaban", a.toString()).commit()
        if (pilih != null) tanyaCerita(c, tanggal, pilih)
        else
            saluran(c)
                .notify(
                    "cekin",
                    1,
                    kabarCerita(c)
                        .setContentTitle("Tersimpan di Cerita hari ini")
                        .setTimeoutAfter(3000)
                        .build(),
                )
        Layar.adaTitipan()
    }

    private fun pilihan(c: Context) =
        JSONArray(Simpan.jadwal(c).getString("pilihan", AWAL)).let { a ->
            (0 until a.length()).map { a.getString(it) }
        }

    fun jawaban(c: Context) = JSONArray(Simpan.jadwal(c).getString("jawaban", "[]"))

    @Synchronized
    fun jawabanDiambil(c: Context, n: Int) {
        val a = jawaban(c)
        repeat(n) { a.remove(0) }
        Simpan.jadwal(c).edit().putString("jawaban", a.toString()).commit()
    }

    fun centang(c: Context) = JSONArray(Simpan.jadwal(c).getString("centang", "[]"))

    @Synchronized
    fun centangDiambil(c: Context, n: Int) {
        val a = centang(c)
        repeat(n) { a.remove(0) }
        Simpan.jadwal(c).edit().putString("centang", a.toString()).commit()
    }

    @Synchronized
    fun tunda(c: Context, id: String, nama: String, jenis: String) {
        val p = Simpan.jadwal(c)
        simpanTunda(
            p,
            tunda(p).filter { it.id != id } +
                Acara(System.currentTimeMillis() + 10 * 60_000L, jenis, id, nama),
        )
        c.getSystemService(NotificationManager::class.java).cancel(id, 1)
        pasang(c, System.currentTimeMillis())
    }

    @Synchronized
    fun hentikan(c: Context, id: String) {
        val p = Simpan.jadwal(c)
        simpanTunda(p, tunda(p).filter { it.id != id })
        c.getSystemService(NotificationManager::class.java).cancel(id, 1)
        pasang(c, System.currentTimeMillis())
    }

    // ---------- notifikasi ----------
    fun bolehKabar(c: Context) =
        c.getSystemService(NotificationManager::class.java).areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < 33 ||
                c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
                    PackageManager.PERMISSION_GRANTED)

    private fun saluran(c: Context): NotificationManager {
        val m = c.getSystemService(NotificationManager::class.java)
        fun buat(id: String, nama: String, penting: Int, f: NotificationChannel.() -> Unit = {}) =
            NotificationChannel(id, nama, penting).apply(f)
        m.createNotificationChannels(
            listOf(
                buat("cekin", "Cerita harian saat Maghrib", NotificationManager.IMPORTANCE_HIGH),
                buat("rutin", "Pengingat rutin dan tugas", NotificationManager.IMPORTANCE_HIGH),
                buat("alarm", "Alarm rutin dan tugas", NotificationManager.IMPORTANCE_HIGH) {
                    setSound(
                        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build(),
                    )
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 600, 400, 600, 400)
                },
            )
        )
        return m
    }

    private fun buka(c: Context, tujuan: String) =
        PendingIntent.getActivity(
            c,
            tujuan.hashCode(),
            Intent(c, Layar::class.java)
                .putExtra("buka", tujuan)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    private fun aksi(c: Context, aksi: String, a: Acara) =
        PendingIntent.getBroadcast(
            c,
            0,
            Intent(c, Pengingat::class.java)
                .setAction(aksi)
                .setData(Uri.fromParts("urus", a.id, null))
                .putExtra("id", a.id)
                .putExtra("nama", a.nama)
                .putExtra("jenis", if (a.jenis == "reda") "alarm" else a.jenis)
                .putExtra("tanggal", LocalDate.now().toString()),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    private fun kabarCerita(c: Context) =
        Notification.Builder(c, "cekin")
            .setSmallIcon(R.drawable.ikon_kabar)
            .setColor(c.getColor(R.color.aksen))
            .setContentIntent(buka(c, "cekin"))
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setOnlyAlertOnce(true)

    /**
     * Dijawab di tempat: pilihannya tinggal diketuk, atau diketik sendiri. `overall` terisi berarti
     * tinggal momennya.
     */
    private fun tanyaCerita(c: Context, tanggal: String, overall: String?) {
        val i =
            Intent(c, Pengingat::class.java)
                .setAction(JAWAB)
                .putExtra("tanggal", tanggal)
                .putExtra("overall", overall)
        // Harus bisa diisi sistem dengan jawabannya; tujuannya tetap terkunci ke kelas ini.
        val pi =
            PendingIntent.getBroadcast(
                c,
                0,
                i,
                PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0,
            )
        val isian =
            RemoteInput.Builder("teks")
                .setLabel(
                    if (overall == null) "Satu kata, atau langsung ceritanya"
                    else "Satu kalimat juga cukup"
                )
        val b =
            kabarCerita(c)
                .setContentTitle(
                    if (overall == null) "Overall hari ini gimana?"
                    else "Momen apa yang paling layak diingat?"
                )
                .setContentText(
                    if (overall == null) "Jawab singkat saja. Boleh juga dilewati."
                    else "$overall, sudah tersimpan. Momennya boleh dilewati."
                )
                .addAction(
                    Notification.Action.Builder(
                            null as Icon?,
                            if (overall == null) "Tulis sendiri" else "Tulis",
                            pi,
                        )
                        .addRemoteInput(isian.build())
                        .setAllowGeneratedReplies(false)
                        .build()
                )
        // Tombol sendiri, bukan saran balasan bawaan: yang bawaan membuang pilihan yang tidak muat
        // sebaris.
        fun pilihanDi(tata: Int) =
            RemoteViews(c.packageName, tata).also { v ->
                val awal = JSONArray(AWAL)
                for ((n, t) in
                    listOf(R.id.pilih1, R.id.pilih2, R.id.pilih3, R.id.pilih4).withIndex()) {
                    v.setTextViewText(t, awal.getString(n))
                    v.setOnClickPendingIntent(
                        t,
                        PendingIntent.getBroadcast(
                            c,
                            n,
                            Intent(c, Pengingat::class.java)
                                .setAction(PILIH)
                                .putExtra("tanggal", tanggal)
                                .putExtra("pilih", awal.getString(n)),
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                        ),
                    )
                }
            }
        if (overall == null)
            b.setStyle(Notification.DecoratedCustomViewStyle())
                .setCustomBigContentView(pilihanDi(R.layout.kabar_cerita))
                .setCustomHeadsUpContentView(pilihanDi(R.layout.kabar_cerita_ringkas))
                .addAction(
                    Notification.Action.Builder(
                            null as Icon?,
                            "Jangan ingatkan lagi",
                            aksi(c, CUKUP, Acara(0, "cekin", "cekin", "")),
                        )
                        .build()
                )
        else b.addExtras(android.os.Bundle().apply { putBoolean("lanjut", true) })
        saluran(c).notify("cekin", 1, b.build())
    }

    fun tampil(c: Context, a: Acara, kini: Long) {
        if (!bolehKabar(c)) return
        if (a.jenis == "cekin")
            return tanyaCerita(
                c,
                java.time.Instant.ofEpochMilli(a.waktu)
                    .atZone(ZoneId.systemDefault())
                    .toLocalDate()
                    .toString(),
                null,
            )
        val m = saluran(c)
        val telat = kini - a.waktu > 10 * 60_000L
        val bunyi = a.jenis == "alarm" && !telat
        val b =
            Notification.Builder(c, if (bunyi) "alarm" else "rutin")
                .setSmallIcon(R.drawable.ikon_kabar)
                .setColor(c.getColor(R.color.aksen))
                .setWhen(a.waktu)
                .setShowWhen(true)
                .setContentTitle(a.nama)
                .setContentText(if (telat) "Tadi waktunya, selagi HP mati." else "Sudah waktunya.")
                .setContentIntent(buka(c, "hari"))
                .setAutoCancel(true)
                .setCategory(
                    if (bunyi) Notification.CATEGORY_ALARM else Notification.CATEGORY_REMINDER
                )
                .setOnlyAlertOnce(a.jenis == "reda")
        fun tombol(teks: String, aksi: String) =
            Notification.Action.Builder(null as Icon?, teks, aksi(c, aksi, a)).build()
        if (a.id != "coba")
            b.addAction(tombol("Sudah", SUDAH)).addAction(tombol("10 menit lagi", TUNDA))
        if (bunyi) b.setDeleteIntent(aksi(c, TUTUP, a))
        val n = b.build()
        if (bunyi) n.flags = n.flags or Notification.FLAG_INSISTENT
        // Alarm yang sudah lama berbunyi diganti kabar diam di tempat yang sama.
        m.notify(a.id, 1, n)
    }

    fun coba(c: Context) =
        tampil(
            c,
            Acara(System.currentTimeMillis(), "rutin", "coba", "Pengingat sudah menyala"),
            System.currentTimeMillis(),
        )
}

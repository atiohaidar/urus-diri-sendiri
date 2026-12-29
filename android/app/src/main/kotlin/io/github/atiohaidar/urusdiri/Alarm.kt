package io.github.atiohaidar.urusdiri

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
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
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId

/**
 * Pengingat. Selalu hanya ada satu alarm yang terpasang, yaitu yang terdekat; saat berbunyi, yang berikutnya dipasang.
 * Tidak ada layanan yang hidup di antaranya.
 */
class Pengingat : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val id = i.getStringExtra("id").orEmpty()
        when (i.action) {
            Alarm.SUDAH -> Alarm.sudah(c, id, i.getStringExtra("tanggal").orEmpty())
            Alarm.TUNDA -> Alarm.tunda(c, id, i.getStringExtra("nama").orEmpty(), i.getStringExtra("jenis").orEmpty())
            Alarm.CUKUP -> Alarm.cukup(c)
            Alarm.TUTUP -> Alarm.hentikan(c, id)
            else -> Alarm.periksa(c)           // waktunya berbunyi, HP baru menyala, jam berubah, atau aplikasi diperbarui
        }
    }
}

object Alarm {
    const val BUNYI = "io.github.atiohaidar.urusdiri.BUNYI"
    const val SUDAH = "io.github.atiohaidar.urusdiri.SUDAH"
    const val TUNDA = "io.github.atiohaidar.urusdiri.TUNDA"
    const val TUTUP = "io.github.atiohaidar.urusdiri.TUTUP"
    const val CUKUP = "io.github.atiohaidar.urusdiri.CUKUP"
    private const val TERLAMBAT = 3 * 3600_000L        // HP mati saat waktunya: masih dikabari kalau belum lewat tiga jam
    private const val LAMA_BUNYI = 2 * 60_000L

    /** Isian hari yang berarti pertanyaannya sudah dijawab. Pasangannya `terjawab` di public/js/cerita.js. */
    private val TERISI = listOf("overall", "momen", "berhasil", "hambatan", "besok", "kerja")
    private fun terjawab(isi: JSONObject) = TERISI.any { isi.optString(it).isNotBlank() } || (isi.optJSONObject("foto")?.length() ?: 0) > 0

    // ---------- data ----------
    private fun rencana(p: SharedPreferences): Rencana {
        val daftar = JSONArray(p.getString("rutin", "[]"))
        val rutin = if (!p.getBoolean("rutinNyala", false)) emptyList() else (0 until daftar.length()).mapNotNull { rutin(daftar.optJSONObject(it) ?: return@mapNotNull null) }
        val kota = if (p.getBoolean("cekin", false) && p.getBoolean("cerita", true)) Kota.cari(p.getString("kota", null)) else null
        val cek = JSONObject(p.getString("cek", "{}")!!)
        val sudah = cek.optJSONArray("sudah") ?: JSONArray()
        return Rencana(rutin, kota, p.getInt("jeda", 0), cek.optString("tanggal"), (0 until sudah.length()).map { sudah.getString(it) }.toSet(), cek.optBoolean("terisi"), tunda(p))
    }
    private fun rutin(o: JSONObject): Rutin? {
        val jam = try { LocalTime.parse(o.optString("jam")) } catch (_: Exception) { return null }
        val hari = o.optJSONArray("hari") ?: JSONArray()
        return Rutin(o.optString("id"), o.optString("nama").take(120), jam, (0 until hari.length()).map { hari.optInt(it) }.toSet(), o.optString("mulai"), o.optString("arsip"), o.optString("ingat"))
    }
    private fun tunda(p: SharedPreferences) = JSONArray(p.getString("tunda", "[]")).let { a -> (0 until a.length()).map { a.getJSONObject(it) }.map { Acara(it.getLong("waktu"), it.getString("jenis"), it.getString("id"), it.getString("nama")) } }
    private fun simpanTunda(p: SharedPreferences, isi: List<Acara>) =
        p.edit().putString("tunda", JSONArray(isi.map { JSONObject().put("waktu", it.waktu).put("jenis", it.jenis).put("id", it.id).put("nama", it.nama) }).toString()).commit()

    // ---------- jadwal ----------
    /** Bunyikan yang sudah waktunya, lalu pasang yang berikutnya. Aman dipanggil kapan saja. */
    @Synchronized fun periksa(c: Context) {
        val p = Simpan.jadwal(c)
        val kini = System.currentTimeMillis()
        val r = rencana(p)
        val dari = maxOf(minOf(p.getLong("terakhir", kini), kini), kini - TERLAMBAT)
        val tiba = r.antara(dari, kini, ZoneId.systemDefault())
        p.edit().putLong("terakhir", kini).commit()
        val sisa = r.tunda.filter { it.waktu > kini }.toMutableList()
        for (a in tiba) {
            tampil(c, a, kini)
            if (a.jenis == "alarm") { sisa.removeAll { it.id == a.id }; sisa += Acara(kini + LAMA_BUNYI, "reda", a.id, a.nama) }
        }
        simpanTunda(p, sisa)
        pasang(c, kini)
    }
    private fun pasang(c: Context, kini: Long) {
        val m = c.getSystemService(AlarmManager::class.java)
        val pi = PendingIntent.getBroadcast(c, 0, Intent(c, Pengingat::class.java).setAction(BUNYI), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val a = rencana(Simpan.jadwal(c)).berikut(kini, ZoneId.systemDefault()) ?: return m.cancel(pi)
        if (Build.VERSION.SDK_INT >= 31 && !m.canScheduleExactAlarms()) m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.waktu, pi)
        else if (a.jenis == "alarm") m.setAlarmClock(AlarmManager.AlarmClockInfo(a.waktu, buka(c, "hari")), pi)
        else m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.waktu, pi)
    }
    private inline fun ubah(c: Context, isi: SharedPreferences.Editor.() -> Unit) {
        periksa(c)                                   // yang sudah waktunya diselesaikan dulu dengan data lama
        Simpan.jadwal(c).edit().apply(isi).commit()
        pasang(c, System.currentTimeMillis())
    }

    /** Data rutin dan centang terbaru dari layar web. */
    @Synchronized fun dariWeb(c: Context, rutin: JSONArray, cek: JSONObject, cerita: Boolean) {
        ubah(c) { putString("rutin", rutin.toString()); putString("cek", cek.toString()); putBoolean("cerita", cerita) }
        if (!cerita) c.getSystemService(NotificationManager::class.java).cancel("cekin", 1)
        sudahTakPerlu(c)
    }
    /** Hari ini sudah diceritakan atau dicentang di perangkat lain: pengingatnya tidak perlu muncul lagi. */
    @Synchronized fun hariDariServer(c: Context, tanggal: String, isi: JSONObject) {
        if (tanggal != LocalDate.now().toString()) return
        val cek = JSONObject().put("tanggal", tanggal).put("sudah", isi.optJSONObject("cek")?.names() ?: JSONArray()).put("terisi", terjawab(isi))
        ubah(c) { putString("cek", cek.toString()) }
        sudahTakPerlu(c)
    }
    /** Notifikasi yang telanjur tampil ikut hilang kalau sudah dikerjakan. */
    private fun sudahTakPerlu(c: Context) {
        val cek = JSONObject(Simpan.jadwal(c).getString("cek", "{}")!!)
        if (cek.optString("tanggal") != LocalDate.now().toString()) return
        val m = c.getSystemService(NotificationManager::class.java)
        if (cek.optBoolean("terisi")) m.cancel("cekin", 1)
        cek.optJSONArray("sudah")?.let { a -> for (i in 0 until a.length()) m.cancel(a.getString(i), 1) }
    }

    /** Rutin yang diubah di perangkat lain, dari sinkron di belakang layar. */
    @Synchronized fun dariServer(c: Context, id: String, isi: JSONObject?) {
        val lama = JSONArray(Simpan.jadwal(c).getString("rutin", "[]"))
        val baru = JSONArray()
        for (i in 0 until lama.length()) lama.getJSONObject(i).let { if (it.optString("id") != id) baru.put(it) }
        if (isi != null) baru.put(isi.put("id", id).apply { if (isNull("arsip")) remove("arsip"); if (optString("ingat").isEmpty()) put("ingat", "notif") })
        ubah(c) { putString("rutin", baru.toString()) }
    }
    @Synchronized fun atur(c: Context, o: JSONObject) = ubah(c) {
        if (o.has("cekin")) putBoolean("cekin", o.getBoolean("cekin"))
        if (o.has("rutin")) putBoolean("rutinNyala", o.getBoolean("rutin"))
        if (o.has("jeda")) putInt("jeda", o.getInt("jeda").coerceIn(0, 240))
        if (o.has("kota")) Kota.cari(o.getString("kota"))?.let { putString("kota", it.nama) }
    }
    fun keadaan(c: Context): JSONObject {
        val p = Simpan.jadwal(c)
        val kota = Kota.cari(p.getString("kota", null))
        return JSONObject().put("cekin", p.getBoolean("cekin", false)).put("rutin", p.getBoolean("rutinNyala", false)).put("kota", kota?.nama).put("jeda", p.getInt("jeda", 0))
            .put("maghrib", kota?.let { Matahari.maghrib(it, LocalDate.now()) }).put("izin", bolehKabar(c))
    }
    /** Keluar akun: jadwal rutinnya ikut dibersihkan. Pilihan kota tetap. */
    @Synchronized fun lupakan(c: Context) {
        c.getSystemService(NotificationManager::class.java).cancelAll()
        Simpan.jadwal(c).edit().remove("rutin").remove("cek").remove("tunda").remove("centang").commit()
        pasang(c, System.currentTimeMillis())
    }

    // ---------- tombol di notifikasi ----------
    /** Centang dari notifikasi dititipkan, lalu ditulis oleh layar web saat dibuka. */
    @Synchronized fun sudah(c: Context, id: String, tanggal: String) {
        val p = Simpan.jadwal(c)
        val a = JSONArray(p.getString("centang", "[]")).put(JSONObject().put("rutin", id).put("tanggal", tanggal))
        p.edit().putString("centang", a.toString()).commit()
        hentikan(c, id)
    }
    /** "Jangan ingatkan lagi" langsung dari notifikasinya. */
    @Synchronized fun cukup(c: Context) {
        ubah(c) { putBoolean("cekin", false) }
        c.getSystemService(NotificationManager::class.java).cancel("cekin", 1)
        android.widget.Toast.makeText(c, "Ajakan harian dimatikan. Bisa dinyalakan lagi di Pengaturan.", android.widget.Toast.LENGTH_LONG).show()
    }
    fun centang(c: Context) = JSONArray(Simpan.jadwal(c).getString("centang", "[]"))
    @Synchronized fun centangDiambil(c: Context, n: Int) {
        val a = centang(c)
        repeat(n) { a.remove(0) }
        Simpan.jadwal(c).edit().putString("centang", a.toString()).commit()
    }
    @Synchronized fun tunda(c: Context, id: String, nama: String, jenis: String) {
        val p = Simpan.jadwal(c)
        simpanTunda(p, tunda(p).filter { it.id != id } + Acara(System.currentTimeMillis() + 10 * 60_000L, jenis, id, nama))
        c.getSystemService(NotificationManager::class.java).cancel(id, 1)
        pasang(c, System.currentTimeMillis())
    }
    @Synchronized fun hentikan(c: Context, id: String) {
        val p = Simpan.jadwal(c)
        simpanTunda(p, tunda(p).filter { it.id != id })
        c.getSystemService(NotificationManager::class.java).cancel(id, 1)
        pasang(c, System.currentTimeMillis())
    }

    // ---------- notifikasi ----------
    fun bolehKabar(c: Context) = c.getSystemService(NotificationManager::class.java).areNotificationsEnabled() &&
        (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    private fun saluran(c: Context): NotificationManager {
        val m = c.getSystemService(NotificationManager::class.java)
        fun buat(id: String, nama: String, penting: Int, f: NotificationChannel.() -> Unit = {}) = NotificationChannel(id, nama, penting).apply(f)
        m.createNotificationChannels(listOf(
            buat("cekin", "Cerita harian saat Maghrib", NotificationManager.IMPORTANCE_HIGH),
            buat("rutin", "Pengingat rutin", NotificationManager.IMPORTANCE_HIGH),
            buat("alarm", "Alarm rutin", NotificationManager.IMPORTANCE_HIGH) {
                setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                enableVibration(true); vibrationPattern = longArrayOf(0, 600, 400, 600, 400)
            },
        ))
        return m
    }
    private fun buka(c: Context, tujuan: String) = PendingIntent.getActivity(c, tujuan.hashCode(), Intent(c, Layar::class.java).putExtra("buka", tujuan).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    private fun aksi(c: Context, aksi: String, a: Acara) = PendingIntent.getBroadcast(c, 0, Intent(c, Pengingat::class.java).setAction(aksi).setData(Uri.fromParts("urus", a.id, null))
        .putExtra("id", a.id).putExtra("nama", a.nama).putExtra("jenis", if (a.jenis == "reda") "alarm" else a.jenis).putExtra("tanggal", LocalDate.now().toString()), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun tampil(c: Context, a: Acara, kini: Long) {
        if (!bolehKabar(c)) return
        val m = saluran(c)
        val telat = kini - a.waktu > 10 * 60_000L
        val bunyi = a.jenis == "alarm" && !telat
        val cekin = a.jenis == "cekin"
        val b = Notification.Builder(c, if (bunyi) "alarm" else if (cekin) "cekin" else "rutin")
            .setSmallIcon(R.drawable.ikon_kabar).setColor(c.getColor(R.color.aksen)).setWhen(a.waktu).setShowWhen(true)
            .setContentTitle(if (cekin) "Overall hari ini gimana?" else a.nama)
            .setContentText(if (cekin) "Jawab singkat saja. Boleh juga dilewati." else if (telat) "Tadi waktunya, selagi HP mati." else "Sudah waktunya.")
            .setContentIntent(buka(c, if (cekin) "cekin" else "hari")).setAutoCancel(true)
            .setCategory(if (bunyi) Notification.CATEGORY_ALARM else Notification.CATEGORY_REMINDER)
            .setOnlyAlertOnce(a.jenis == "reda")
        fun tombol(teks: String, aksi: String) = Notification.Action.Builder(null as Icon?, teks, aksi(c, aksi, a)).build()
        if (!cekin && a.id != "coba") b.addAction(tombol("Sudah", SUDAH)).addAction(tombol("10 menit lagi", TUNDA))
        if (cekin) b.addAction(tombol("Jangan ingatkan lagi", CUKUP))
        if (bunyi) b.setDeleteIntent(aksi(c, TUTUP, a))
        val n = b.build()
        if (bunyi) n.flags = n.flags or Notification.FLAG_INSISTENT
        // Alarm yang sudah lama berbunyi diganti kabar diam di tempat yang sama.
        m.notify(a.id, 1, n)
    }
    fun coba(c: Context) = tampil(c, Acara(System.currentTimeMillis(), "rutin", "coba", "Pengingat sudah menyala"), System.currentTimeMillis())
}

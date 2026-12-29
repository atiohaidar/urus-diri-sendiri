package io.github.atiohaidar.urusdiri

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/**
 * Waktu Maghrib dan jadwal bunyi. Murni hitungan: tanpa internet dan tanpa Android, jadi bisa diuji
 * di komputer.
 */
object Matahari {
    private const val TINGGI = -0.8333 // tepi atas matahari di ufuk, sudah termasuk pembiasan
    private const val IHTIYAT =
        3.0 // menit pengaman, dicocokkan dengan jadwal Kemenag: tidak pernah mendahuluinya

    /** Maghrib pada tanggal itu, dalam milidetik epoch, dibulatkan ke atas ke menit penuh. */
    fun maghrib(k: Kota, tanggal: LocalDate): Long {
        val bujur = k.bujur
        val ufuk =
            TINGGI -
                0.0293 *
                    sqrt(k.tinggi.toDouble()) // dari tempat tinggi, ufuknya tampak lebih rendah
        val hari = tanggal.toEpochDay()
        var menit = 1080.0 - 4 * bujur
        repeat(3) {
            val t = (hari + menit / 1440 + 2440587.5 - 2451545.0) / 36525
            val l = Math.toRadians((280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360)
            val m = Math.toRadians(357.52911 + t * (35999.05029 - 0.0001537 * t))
            val e = 0.016708634 - t * 0.000042037
            val c =
                sin(m) * (1.914602 - 0.004817 * t) + sin(2 * m) * 0.019993 + sin(3 * m) * 0.000289
            val om = Math.toRadians(125.04 - 1934.136 * t)
            val nyata = Math.toRadians(Math.toDegrees(l) + c - 0.00569 - 0.00478 * sin(om))
            val miring = Math.toRadians(23.439291 - 0.0130042 * t + 0.00256 * cos(om))
            val deklinasi = asin(sin(miring) * sin(nyata))
            val y = tan(miring / 2).pow(2)
            val selisih =
                4 *
                    Math.toDegrees(
                        y * sin(2 * l) - 2 * e * sin(m) + 4 * e * y * sin(m) * cos(2 * l) -
                            0.5 * y * y * sin(4 * l) -
                            1.25 * e * e * sin(2 * m)
                    )
            val f = Math.toRadians(k.lintang)
            val sudut =
                Math.toDegrees(
                    acos(
                        (sin(Math.toRadians(ufuk)) - sin(f) * sin(deklinasi)) /
                            (cos(f) * cos(deklinasi))
                    )
                )
            menit = 720 - 4 * bujur - selisih + 4 * sudut
        }
        return (hari * 1440 + ceil(menit + IHTIYAT).toLong()) * 60_000
    }
}

/**
 * Juga dipakai untuk tugas berjam: `mulai` tanggalnya, `arsip` besoknya. `hari` mengikuti web: 0 =
 * Minggu. Kosong berarti setiap hari. `ingat`: notif, alarm, atau tidak.
 */
class Rutin(
    val id: String,
    val nama: String,
    val jam: LocalTime,
    val hari: Set<Int>,
    val mulai: String,
    val arsip: String,
    val ingat: String,
) {
    /** Sama dengan `terjadwal` di public/js/hari.js. */
    fun terjadwal(t: LocalDate) =
        t.toString().let { it >= mulai && (arsip.isEmpty() || it < arsip) } &&
            (hari.isEmpty() || t.dayOfWeek.value % 7 in hari)
}

/** `jenis`: cekin, rutin, alarm, atau reda (alarm yang sudah lama berbunyi diganti kabar biasa). */
class Acara(val waktu: Long, val jenis: String, val id: String, val nama: String)

class Rencana(
    val rutin: List<Rutin> = emptyList(),
    val kota: Kota? = null,
    val jeda: Int = 0,
    val tanggal: String = "",
    val sudah: Set<String> = emptySet(),
    val cekinTerisi: Boolean = false,
    val tunda: List<Acara> = emptyList(),
) {
    private fun acara(t: LocalDate, zona: ZoneId): List<Acara> {
        val ini = t.toString() == tanggal
        val hasil =
            rutin
                .filter { it.ingat != "tidak" && it.terjadwal(t) && !(ini && it.id in sudah) }
                .mapTo(mutableListOf()) {
                    Acara(
                        ZonedDateTime.of(t, it.jam, zona).toInstant().toEpochMilli(),
                        if (it.ingat == "alarm") "alarm" else "rutin",
                        it.id,
                        it.nama,
                    )
                }
        if (kota != null && !(ini && cekinTerisi))
            hasil += Acara(Matahari.maghrib(kota, t) + jeda * 60_000L, "cekin", "cekin", "")
        return hasil
    }

    private fun hari(ms: Long, zona: ZoneId) = Instant.ofEpochMilli(ms).atZone(zona).toLocalDate()

    /** Semua yang jatuh sesudah `dari` sampai dengan `sampai`. */
    fun antara(dari: Long, sampai: Long, zona: ZoneId): List<Acara> {
        val hasil = tunda.toMutableList()
        var t = hari(dari, zona).minusDays(1)
        val akhir = hari(sampai, zona).plusDays(1)
        while (t <= akhir) {
            hasil += acara(t, zona)
            t = t.plusDays(1)
        }
        return hasil.filter { it.waktu in (dari + 1)..sampai }.sortedBy { it.waktu }
    }

    /**
     * Yang terdekat sesudah `dari`. Rutin mingguan paling jauh tujuh hari, jadi delapan hari cukup;
     * tugas dan rutin yang mulainya lebih jauh dicari dari tanggal mulainya.
     */
    fun berikut(dari: Long, zona: ZoneId): Acara? {
        fun cari(ms: Long) = antara(ms, ms + 9 * 86400_000L, zona).firstOrNull()
        val kini = hari(dari, zona).toString()
        return cari(dari)
            ?: rutin
                .map { it.mulai }
                .filter { it > kini }
                .distinct()
                .sorted()
                .firstNotNullOfOrNull { m ->
                    try {
                            LocalDate.parse(m)
                        } catch (_: Exception) {
                            null
                        }
                        ?.let {
                            cari(maxOf(dari, it.atStartOfDay(zona).toInstant().toEpochMilli() - 1))
                        }
                }
    }
}

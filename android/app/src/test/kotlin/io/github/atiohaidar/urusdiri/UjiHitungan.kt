package io.github.atiohaidar.urusdiri

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UjiHitungan {
    private val wib = ZoneId.of("Asia/Jakarta")

    private fun ms(s: String, z: ZoneId = wib) =
        ZonedDateTime.of(LocalDate.parse(s.take(10)), LocalTime.parse(s.drop(11)), z)
            .toInstant()
            .toEpochMilli()

    /**
     * Pembanding: jadwal Kemenag yang dimuat di Liputan6 dan detik. Boleh lebih lambat satu menit,
     * tidak boleh mendahului.
     */
    @Test
    fun maghribSamaDenganJadwalKemenag() {
        val jadwal =
            listOf(
                Triple("Jakarta", "2026-12-01", "17:58"),
                Triple("Jakarta", "2026-12-09", "18:02"),
                Triple("Cirebon", "2026-12-27", "18:05"),
                Triple("Bandung", "2026-12-26", "18:13"),
                Triple("Pontianak", "2026-12-01", "17:38"),
                Triple("Pontianak", "2026-12-15", "17:45"),
                Triple("Pontianak", "2026-12-29", "17:51"),
                Triple("Surabaya", "2026-12-01", "17:37"),
                Triple("Surabaya", "2026-12-15", "17:44"),
                Triple("Surabaya", "2026-12-29", "17:51"),
                Triple("Makassar", "2026-12-01", "18:06"),
                Triple("Makassar", "2026-12-15", "18:13"),
                Triple("Makassar", "2026-12-29", "18:20"),
                Triple("Jayapura", "2026-12-01", "17:37"),
                Triple("Jayapura", "2026-12-15", "17:43"),
                Triple("Jayapura", "2026-12-29", "17:50"),
            )
        for ((kota, tanggal, jam) in jadwal) {
            val z =
                when (kota) {
                    "Makassar" -> ZoneId.of("Asia/Makassar")
                    "Jayapura" -> ZoneId.of("Asia/Jayapura")
                    else -> wib
                }
            val k = Kota.cari(kota)!!
            val hasil = Matahari.maghrib(k, LocalDate.parse(tanggal))
            println(
                "$kota $tanggal hitungan ${Instant.ofEpochMilli(hasil).atZone(z).toLocalTime()} Kemenag $jam"
            )
            assertTrue("$kota $tanggal", hasil - ms("$tanggal $jam", z) in 0..60_000L)
        }
    }

    @Test
    fun semuaKotaMasukAkal() {
        val kota = Kota.semua.flatMap { it.second }
        assertEquals(kota.size, kota.map { it.nama }.toSet().size)
        for (k in kota) {
            assertTrue(k.nama, k.lintang in -11.1..6.1 && k.bujur in 95.0..141.1)
            val z =
                ZoneId.of(
                    if (k.bujur < 114.5 && k.nama != "Denpasar") "Asia/Jakarta"
                    else if (k.bujur < 125.6) "Asia/Makassar" else "Asia/Jayapura"
                )
            for (bulan in 1..12) {
                val t =
                    Instant.ofEpochMilli(Matahari.maghrib(k, LocalDate.of(2027, bulan, 15)))
                        .atZone(z)
                assertEquals(k.nama, bulan, t.monthValue)
                assertEquals(k.nama, 15, t.dayOfMonth)
                assertTrue(
                    "${k.nama} $t",
                    t.toLocalTime() in LocalTime.of(17, 0)..LocalTime.of(19, 10),
                )
            }
        }
    }

    private fun rutin(
        id: String,
        jam: String,
        hari: Set<Int> = emptySet(),
        ingat: String = "notif",
        mulai: String = "2026-01-01",
        arsip: String = "",
    ) = Rutin(id, id, LocalTime.parse(jam), hari, mulai, arsip, ingat)

    @Test
    fun jadwalRutin() {
        val r =
            Rencana(
                listOf(
                    rutin("tiap", "07:00"),
                    rutin("senin", "06:00", setOf(1)),
                    rutin("diam", "05:00", ingat = "tidak"),
                    rutin("stop", "05:30", arsip = "2026-12-29"),
                    rutin("nanti", "05:45", mulai = "2027-02-01"),
                )
            )
        assertEquals(
            ms("2026-12-29 07:00"),
            r.berikut(ms("2026-12-29 06:59"), wib)!!.waktu,
        ) // Selasa
        assertEquals(ms("2026-12-30 07:00"), r.berikut(ms("2026-12-29 07:00"), wib)!!.waktu)
        assertEquals("senin", r.berikut(ms("2027-01-03 12:00"), wib)!!.id)
        assertEquals(
            "alarm",
            Rencana(listOf(rutin("a", "07:00", ingat = "alarm")))
                .berikut(ms("2026-12-29 06:00"), wib)!!
                .jenis,
        )
        assertNull(Rencana().berikut(ms("2026-12-29 06:00"), wib))
    }

    @Test
    fun yangSudahDicentangTidakBerbunyi() {
        val r =
            Rencana(
                listOf(rutin("obat", "20:00")),
                Kota.cari("Bandung"),
                10,
                "2026-12-29",
                setOf("obat"),
                true,
            )
        val b = r.berikut(ms("2026-12-29 12:00"), wib)!!
        assertEquals("cekin", b.jenis)
        assertEquals(
            "2026-12-30",
            Instant.ofEpochMilli(b.waktu).atZone(wib).toLocalDate().toString(),
        )
        assertEquals(2, r.antara(ms("2026-12-30 00:00"), ms("2026-12-31 00:00"), wib).size)
    }

    @Test
    fun tugasBerjamSekaliSaja() {
        val r =
            Rencana(
                listOf(
                    rutin("dekat", "09:00", mulai = "2026-12-30", arsip = "2026-12-31"),
                    rutin("jauh", "10:30", mulai = "2027-03-01", arsip = "2027-03-02"),
                )
            )
        assertEquals(ms("2026-12-30 09:00"), r.berikut(ms("2026-12-29 12:00"), wib)!!.waktu)
        val b = r.berikut(ms("2026-12-30 09:00"), wib)!! // dua bulan lagi pun tetap terpasang
        assertEquals("jauh", b.id)
        assertEquals(ms("2027-03-01 10:30"), b.waktu)
        assertNull(r.berikut(b.waktu, wib))
    }

    @Test
    fun tundaanIkutDihitung() {
        val r = Rencana(tunda = listOf(Acara(500_000, "rutin", "x", "x")))
        assertEquals("x", r.berikut(100_000, wib)!!.id)
        assertNull(r.berikut(500_000, wib))
    }

    /** Contohnya sama dengan yang dihasilkan `dariPolos` di web. */
    @Test
    fun teksPolos() {
        assertEquals(
            "Belanja\n- susu\n- telur 2\\*3",
            Teks.dariPolos("Belanja\r\n• susu\n- telur 2*3\n"),
        )
        assertEquals("- [ ] satu\n- [x] dua\n1. tiga", Teks.dariPolos("- [ ] satu\n☑ dua\n3) tiga"))
        assertEquals("\\![](foto:abc)", Teks.dariPolos("![](foto:abc)"))
        assertEquals("https://a.id/b?c=1", Teks.dariPolos("  https://a.id/b?c=1 "))
        assertEquals("\"a\\\"b\\\\c\\n\\u0001/é\\ud83d\"", Teks.kutip("a\"b\\c\n\u0001/é\ud83d"))
    }
}

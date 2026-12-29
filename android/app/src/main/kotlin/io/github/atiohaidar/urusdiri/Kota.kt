package io.github.atiohaidar.urusdiri

import org.json.JSONArray
import org.json.JSONObject

/**
 * Kota untuk menghitung Maghrib tanpa izin lokasi. Selisih 25 km timur-barat hanya sekitar satu
 * menit. Angka ketiga adalah ketinggian untuk kota di dataran tinggi: dari tempat tinggi matahari
 * terbenam lebih lambat, dan jadwal Kemenag menghitungnya.
 */
class Kota(val nama: String, val lintang: Double, val bujur: Double, val tinggi: Int = 0) {
    companion object {
        private const val DAFTAR =
            """
Aceh: Banda Aceh 5.55 95.32; Lhokseumawe 5.18 97.15; Langsa 4.47 97.97; Meulaboh 4.14 96.13; Takengon 4.63 96.84 1200m; Sabang 5.89 95.32
Sumatera Utara: Medan 3.59 98.67; Binjai 3.60 98.49; Pematangsiantar 2.96 99.06 400m; Rantauprapat 2.10 99.83; Sibolga 1.74 98.78; Padangsidimpuan 1.38 99.27 280m; Gunungsitoli 1.29 97.61
Sumatera Barat: Padang -0.95 100.35; Bukittinggi -0.31 100.37 930m; Payakumbuh -0.22 100.63 510m; Solok -0.79 100.66 390m
Riau: Pekanbaru 0.51 101.45; Dumai 1.67 101.45; Rengat -0.38 102.54
Kepulauan Riau: Batam 1.13 104.05; Tanjungpinang 0.92 104.45; Natuna 3.94 108.38
Jambi: Jambi -1.61 103.61; Muara Bungo -1.48 102.12 70m; Sungai Penuh -2.06 101.39 780m
Bengkulu: Bengkulu -3.80 102.27; Curup -3.47 102.52 620m
Sumatera Selatan: Palembang -2.98 104.75; Prabumulih -3.43 104.23; Lubuklinggau -3.30 102.86 110m; Baturaja -4.13 104.17
Bangka Belitung: Pangkalpinang -2.13 106.11; Tanjung Pandan -2.74 107.63
Lampung: Bandar Lampung -5.43 105.26; Metro -5.11 105.31; Kotabumi -4.83 104.89
Banten: Serang -6.12 106.15; Cilegon -6.00 106.05; Tangerang -6.18 106.63; Tangerang Selatan -6.29 106.71; Rangkasbitung -6.36 106.25
Jakarta: Jakarta -6.20 106.83
Jawa Barat: Bandung -6.91 107.61 768m; Bekasi -6.24 106.99; Bogor -6.60 106.80 265m; Depok -6.40 106.82; Cianjur -6.82 107.14 450m; Cirebon -6.71 108.56; Garut -7.22 107.90 717m; Karawang -6.30 107.30; Purwakarta -6.56 107.44; Subang -6.57 107.76; Sukabumi -6.92 106.93 584m; Sumedang -6.86 107.92 480m; Tasikmalaya -7.33 108.22 351m; Ciamis -7.33 108.35 200m; Indramayu -6.33 108.32; Kuningan -6.98 108.48 540m; Pangandaran -7.70 108.65
Jawa Tengah: Semarang -6.97 110.42; Surakarta (Solo) -7.57 110.83 95m; Magelang -7.47 110.22 380m; Salatiga -7.33 110.51 580m; Pekalongan -6.89 109.68; Tegal -6.87 109.14; Purwokerto -7.42 109.24 75m; Cilacap -7.73 109.01; Kebumen -7.67 109.65; Purworejo -7.71 110.01; Wonosobo -7.36 109.90 780m; Temanggung -7.32 110.18 570m; Kudus -6.80 110.84; Jepara -6.59 110.67; Pati -6.75 111.04; Rembang -6.71 111.34; Blora -6.97 111.42; Klaten -7.71 110.61 150m; Wonogiri -7.81 110.92 150m; Sragen -7.43 111.02 90m
DI Yogyakarta: Yogyakarta -7.80 110.37 114m; Wates -7.86 110.16; Wonosari -7.97 110.60 190m
Jawa Timur: Surabaya -7.26 112.75; Malang -7.98 112.63 450m; Kediri -7.82 112.01 67m; Madiun -7.63 111.52 65m; Blitar -8.10 112.16 160m; Mojokerto -7.47 112.43; Pasuruan -7.65 112.91; Probolinggo -7.75 113.22; Jember -8.17 113.70 85m; Banyuwangi -8.22 114.37; Bojonegoro -7.15 111.88; Gresik -7.16 112.65; Lamongan -7.12 112.42; Lumajang -8.13 113.22; Pacitan -8.20 111.10; Pamekasan -7.16 113.48; Ponorogo -7.87 111.46 92m; Sidoarjo -7.45 112.72; Sumenep -7.01 113.86; Tuban -6.90 112.05; Tulungagung -8.07 111.90 85m
Bali: Denpasar -8.65 115.22; Singaraja -8.11 115.09
Nusa Tenggara Barat: Mataram -8.58 116.12; Sumbawa Besar -8.49 117.42; Bima -8.46 118.73
Nusa Tenggara Timur: Kupang -10.17 123.61; Ende -8.84 121.66; Maumere -8.62 122.21; Labuan Bajo -8.50 119.88; Waingapu -9.65 120.26; Atambua -9.11 124.89
Kalimantan Barat: Pontianak -0.03 109.33; Singkawang 0.91 108.98; Ketapang -1.85 109.97; Sintang 0.07 111.50
Kalimantan Tengah: Palangka Raya -2.21 113.92; Sampit -2.53 112.95; Pangkalan Bun -2.68 111.62; Muara Teweh -0.95 114.89
Kalimantan Selatan: Banjarmasin -3.32 114.59; Banjarbaru -3.44 114.83; Tanjung -2.17 115.38; Kotabaru -3.24 116.22
Kalimantan Timur: Samarinda -0.50 117.15; Balikpapan -1.27 116.83; Bontang 0.13 117.50; Nusantara (IKN) -0.97 116.70; Tanjung Redeb 2.15 117.50
Kalimantan Utara: Tanjung Selor 2.84 117.37; Tarakan 3.30 117.63; Nunukan 4.14 117.66
Sulawesi Utara: Manado 1.49 124.84; Bitung 1.44 125.18; Kotamobagu 0.73 124.31 200m; Tahuna 3.61 125.49
Gorontalo: Gorontalo 0.54 123.06
Sulawesi Tengah: Palu -0.90 119.87; Poso -1.40 120.75; Luwuk -0.95 122.79; Tolitoli 1.05 120.80
Sulawesi Barat: Mamuju -2.68 118.89; Majene -3.54 118.97
Sulawesi Selatan: Makassar -5.14 119.43; Parepare -4.01 119.62; Palopo -2.99 120.20; Watampone -4.54 120.33; Bulukumba -5.55 120.20
Sulawesi Tenggara: Kendari -3.99 122.51; Baubau -5.47 122.60; Kolaka -4.05 121.59
Maluku: Ambon -3.70 128.18; Tual -5.63 132.75; Masohi -3.30 128.95
Maluku Utara: Ternate 0.79 127.38; Tidore 0.68 127.40; Tobelo 1.73 128.01
Papua Barat Daya: Sorong -0.88 131.26
Papua Barat: Manokwari -0.86 134.06; Fakfak -2.92 132.30
Papua Tengah: Nabire -3.37 135.50; Timika -4.55 136.89
Papua Pegunungan: Wamena -4.10 138.95 1650m
Papua: Jayapura -2.53 140.72; Biak -1.18 136.08; Serui -1.88 136.24
Papua Selatan: Merauke -8.49 140.40"""

        /** Provinsi ke kota-kotanya. Baru diurai saat dibutuhkan. */
        val semua: List<Pair<String, List<Kota>>> by lazy {
            DAFTAR.trim().lines().map { b ->
                b.substringBefore(": ") to
                    b.substringAfter(": ").split("; ").map { k ->
                        k.split(" ").let { s ->
                            val tinggi =
                                s.last().removeSuffix("m").takeIf { it != s.last() }?.toInt()
                            val x = if (tinggi != null) s.dropLast(1) else s
                            Kota(
                                x.dropLast(2).joinToString(" "),
                                x[x.size - 2].toDouble(),
                                x.last().toDouble(),
                                tinggi ?: 0,
                            )
                        }
                    }
            }
        }

        fun cari(nama: String?): Kota? =
            nama?.let { n -> semua.firstNotNullOfOrNull { (_, k) -> k.find { it.nama == n } } }

        fun json() =
            JSONArray(
                semua.map { (p, k) ->
                    JSONObject().put("provinsi", p).put("kota", JSONArray(k.map { it.nama }))
                }
            )
    }
}

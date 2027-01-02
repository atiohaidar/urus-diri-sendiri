import Foundation

/// Waktu Maghrib, hitungan yang sama dengan Waktu.kt.
enum Matahari {
    private static let tinggiUfuk = -0.8333
    private static let ihtiyat = 3.0

    /// `hari` = jumlah hari sejak 1 Januari 1970 untuk tanggal setempat.
    static func maghrib(_ k: Kota, hari: Int) -> Date {
        func rad(_ x: Double) -> Double { x * .pi / 180 }
        func der(_ x: Double) -> Double { x * 180 / .pi }
        let bujur = k.bujur
        let ufuk = tinggiUfuk - 0.0293 * Double(k.tinggi).squareRoot()
        var menit = 1080.0 - 4 * bujur
        for _ in 0..<3 {
            let t = (Double(hari) + menit / 1440 + 2440587.5 - 2451545.0) / 36525
            let l = rad((280.46646 + t * (36000.76983 + 0.0003032 * t)).truncatingRemainder(dividingBy: 360))
            let m = rad(357.52911 + t * (35999.05029 - 0.0001537 * t))
            let e = 0.016708634 - t * 0.000042037
            let c: Double =
                sin(m) * (1.914602 - 0.004817 * t) + sin(2 * m) * 0.019993 + sin(3 * m) * 0.000289
            let om = rad(125.04 - 1934.136 * t)
            let nyata = rad(der(l) + c - 0.00569 - 0.00478 * sin(om))
            let miring = rad(23.439291 - 0.0130042 * t + 0.00256 * cos(om))
            let deklinasi = asin(sin(miring) * sin(nyata))
            let y = pow(tan(miring / 2), 2)
            let a: Double = y * sin(2 * l) - 2 * e * sin(m)
            let b: Double = 4 * e * y * sin(m) * cos(2 * l)
            let d: Double = 0.5 * y * y * sin(4 * l) + 1.25 * e * e * sin(2 * m)
            let selisih = 4 * der(a + b - d)
            let f = rad(k.lintang)
            let atas: Double = sin(rad(ufuk)) - sin(f) * sin(deklinasi)
            let sudut = der(acos(atas / (cos(f) * cos(deklinasi))))
            menit = 720 - 4 * bujur - selisih + 4 * sudut
        }
        let total = hari * 1440 + Int((menit + ihtiyat).rounded(.up))
        return Date(timeIntervalSince1970: Double(total) * 60)
    }
}

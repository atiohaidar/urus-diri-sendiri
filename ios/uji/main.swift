// Hitungan yang sama dengan UjiHitungan.kt di Android.
import Foundation

var gagal = 0
func periksa(_ benar: Bool, _ apa: String) {
    if !benar {
        gagal += 1
        print("GAGAL: \(apa)")
    }
}

// Pembanding jadwal Kemenag: boleh lebih lambat satu menit, tidak boleh mendahului.
let jadwal = [
    ("Jakarta", "2026-12-01", "17:58", "Asia/Jakarta"),
    ("Jakarta", "2026-12-09", "18:02", "Asia/Jakarta"),
    ("Cirebon", "2026-12-27", "18:05", "Asia/Jakarta"),
    ("Bandung", "2026-12-26", "18:13", "Asia/Jakarta"),
    ("Surabaya", "2026-12-15", "17:44", "Asia/Jakarta"),
    ("Makassar", "2026-12-29", "18:20", "Asia/Makassar"),
    ("Jayapura", "2026-12-01", "17:37", "Asia/Jayapura"),
]
for (kota, tanggal, jam, zona) in jadwal {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = TimeZone(identifier: zona)
    f.dateFormat = "yyyy-MM-dd HH:mm"
    let harap = f.date(from: "\(tanggal) \(jam)")!
    var utc = f.copy() as! DateFormatter
    utc.timeZone = TimeZone(identifier: "UTC")
    utc.dateFormat = "yyyy-MM-dd"
    let hari = Int(utc.date(from: tanggal)!.timeIntervalSince1970 / 86400)
    let selisih = Matahari.maghrib(Kota.cari(kota)!, hari: hari).timeIntervalSince(harap)
    periksa(selisih >= 0 && selisih <= 60, "Maghrib \(kota) \(tanggal), selisih \(selisih) detik")
}

// Rutin: hari, mulai, arsip, dan yang sudah dicentang.
var kal = Calendar(identifier: .gregorian)
kal.timeZone = TimeZone(identifier: "Asia/Jakarta")!
let kini = kal.date(from: DateComponents(year: 2027, month: 1, day: 2, hour: 10))!  // Sabtu
var r = Rencana()
r.rutin = [Rutin(["id": "a", "nama": "Senin saja", "jam": "07:00", "hari": [1]])!]
periksa(r.berikut(kini, batas: 1, kal: kal).first?.tanggal == "2027-01-04", "rutin mingguan")
r.rutin = [Rutin(["id": "b", "nama": "Tiap hari", "jam": "11:00", "hari": [Int]()])!]
periksa(r.berikut(kini, batas: 1, kal: kal).first?.tanggal == "2027-01-02", "rutin hari ini")
r.tanggalCek = "2027-01-02"
r.sudah = ["b"]
periksa(r.berikut(kini, batas: 1, kal: kal).first?.tanggal == "2027-01-03", "sudah dicentang")
r.rutin = [Rutin(["id": "c", "nama": "Tugas", "jam": "09:00", "mulai": "2027-03-01", "arsip": "2027-03-02"])!]
periksa(r.berikut(kini, batas: 5, kal: kal).map { $0.tanggal } == ["2027-03-01"], "tugas bertanggal")

periksa(Titipan.dariPolos("# bukan judul *x*") == "\\# bukan judul \\*x\\*", "dariPolos")

if gagal > 0 { exit(1) }
print("Uji hitungan lulus.")

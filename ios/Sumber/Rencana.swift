import Foundation

/// Kapan pengingat berbunyi. Murni hitungan, aturannya sama dengan `Rencana` di Waktu.kt.
struct Rutin {
    let id: String
    let nama: String
    let jam: Int
    let menit: Int
    /// Mengikuti web: 0 = Minggu. Kosong berarti setiap hari.
    let hari: Set<Int>
    let mulai: String
    let arsip: String
    /// notif, alarm, atau tidak.
    let ingat: String

    init?(_ o: [String: Any]) {
        let bagian = (o["jam"] as? String ?? "").split(separator: ":")
        guard bagian.count >= 2, let j = Int(bagian[0]), let m = Int(bagian[1]), (0..<24).contains(j),
            (0..<60).contains(m), let i = o["id"] as? String
        else { return nil }
        id = i
        nama = String((o["nama"] as? String ?? "").prefix(120))
        jam = j
        menit = m
        hari = Set((o["hari"] as? [Any] ?? []).compactMap { $0 as? Int })
        mulai = o["mulai"] as? String ?? ""
        arsip = o["arsip"] as? String ?? ""
        ingat = o["ingat"] as? String ?? "notif"
    }

    func terjadwal(_ tanggal: String, hariKe: Int) -> Bool {
        tanggal >= mulai && (arsip.isEmpty || tanggal < arsip) && (hari.isEmpty || hari.contains(hariKe))
    }
}

struct Acara {
    let waktu: Date
    /// cekin, rutin, atau alarm.
    let jenis: String
    let id: String
    let nama: String
    let tanggal: String
}

struct Rencana {
    var rutin: [Rutin] = []
    var kota: Kota? = nil
    var jeda = 0
    var tanggalCek = ""
    var sudah: Set<String> = []
    var cekinTerisi = false
    /// Dicentang dari notifikasi tapi belum diambil web: "id|tanggal".
    var dicentang: Set<String> = []

    static func tulisTanggal(_ d: Date, _ kal: Calendar) -> String {
        let c = kal.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }

    private static func hariEpoch(_ d: Date, _ kal: Calendar) -> Int {
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(identifier: "UTC")!
        let c = kal.dateComponents([.year, .month, .day], from: d)
        return Int(utc.date(from: c)!.timeIntervalSince1970 / 86400)
    }

    private func acara(_ d: Date, _ kal: Calendar) -> [Acara] {
        let t = Rencana.tulisTanggal(d, kal)
        let hariKe = kal.component(.weekday, from: d) - 1
        let ini = t == tanggalCek
        var hasil: [Acara] = []
        for r in rutin
        where r.ingat != "tidak" && r.terjadwal(t, hariKe: hariKe) && !(ini && sudah.contains(r.id))
            && !dicentang.contains(r.id + "|" + t)
        {
            guard let w = kal.date(bySettingHour: r.jam, minute: r.menit, second: 0, of: d) else { continue }
            hasil.append(Acara(waktu: w, jenis: r.ingat == "alarm" ? "alarm" : "rutin", id: r.id, nama: r.nama, tanggal: t))
        }
        if let k = kota, !(ini && cekinTerisi) {
            let w = Matahari.maghrib(k, hari: Rencana.hariEpoch(d, kal)).addingTimeInterval(Double(jeda) * 60)
            hasil.append(Acara(waktu: w, jenis: "cekin", id: "cekin", nama: "", tanggal: t))
        }
        return hasil
    }

    /// Yang terdekat sesudah `kini`, paling banyak `batas`. iOS hanya menampung 64 notifikasi terjadwal.
    func berikut(_ kini: Date, batas: Int, kal: Calendar) -> [Acara] {
        var hasil: [Acara] = []
        let awal = kal.startOfDay(for: kini)
        // Tugas bertanggal jauh ikut terjangkau karena yang diperiksa setahun ke depan.
        for i in 0..<366 {
            guard let d = kal.date(byAdding: .day, value: i, to: awal) else { break }
            hasil += acara(d, kal).filter { $0.waktu > kini }.sorted { $0.waktu < $1.waktu }
            if hasil.count >= batas { break }
        }
        return Array(hasil.sorted { $0.waktu < $1.waktu }.prefix(batas))
    }
}

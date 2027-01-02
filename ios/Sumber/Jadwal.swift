import UIKit
import UserNotifications

/// Pengingat. Padanan Alarm.kt: rutin, tugas berjam, dan ajakan cerita saat Maghrib.
/// iOS tidak mengizinkan aplikasi bangun sendiri kapan saja, jadi notifikasinya dijadwalkan di depan
/// dan disusun ulang tiap kali aplikasi dibuka atau datanya berubah.
@MainActor
final class Jadwal {
    static let shared = Jadwal()

    private let p = UserDefaults.standard
    private let pusat = UNUserNotificationCenter.current()
    private static let awal = ["Berkesan", "Produktif", "Biasa", "Capek"]
    private static let batas = 60
    private var nanti: DispatchWorkItem?

    // MARK: - Data

    var centang: [[String: Any]] { p.array(forKey: "centang") as? [[String: Any]] ?? [] }
    var jawaban: [[String: Any]] { p.array(forKey: "jawaban") as? [[String: Any]] ?? [] }

    private var pilihan: [String] { p.stringArray(forKey: "pilihan") ?? Jadwal.awal }

    private func objek(_ kunci: String) -> Any? {
        guard let d = p.data(forKey: kunci) else { return nil }
        return try? JSONSerialization.jsonObject(with: d)
    }

    private func simpanObjek(_ o: Any, _ kunci: String) {
        if let d = try? JSONSerialization.data(withJSONObject: o) { p.set(d, forKey: kunci) }
    }

    private var cek: [String: Any] { objek("cek") as? [String: Any] ?? [:] }
    private var cerita: Bool { p.object(forKey: "cerita") as? Bool ?? true }

    private func rencana() -> Rencana {
        var r = Rencana()
        if p.bool(forKey: "rutinNyala") {
            r.rutin = (objek("rutin") as? [[String: Any]] ?? []).compactMap(Rutin.init)
        }
        if p.bool(forKey: "cekin") && cerita { r.kota = Kota.cari(p.string(forKey: "kota")) }
        r.jeda = p.integer(forKey: "jeda")
        let c = cek
        r.tanggalCek = c["tanggal"] as? String ?? ""
        r.sudah = Set(c["sudah"] as? [String] ?? [])
        r.cekinTerisi = c["terisi"] as? Bool ?? false
        r.dicentang = Set(centang.map { "\($0["rutin"] ?? "")|\($0["tanggal"] ?? "")" })
        return r
    }

    private var hariIni: String { Rencana.tulisTanggal(Date(), Calendar.gregorian) }

    // MARK: - Dari web

    func dariWeb(_ o: [String: Any]) {
        if let x = o["pilihan"] as? [String] { p.set(x, forKey: "pilihan") }
        let baru = o["rutin"] as? [[String: Any]] ?? []
        let lama = objek("rutin") as? [[String: Any]] ?? []
        let ada = Set(baru.compactMap { $0["id"] as? String })
        let hilang = lama.compactMap { $0["id"] as? String }.filter { !ada.contains($0) }
        simpanObjek(baru, "rutin")
        simpanObjek(o["cek"] as? [String: Any] ?? [:], "cek")
        p.set(o["cerita"] as? Bool ?? true, forKey: "cerita")
        bersihkan(hilang)
        pasang()
    }

    /// Notifikasi yang telanjur tampil ikut hilang kalau sudah dikerjakan.
    private func bersihkan(_ hilang: [String]) {
        let c = cek
        var selesai = Set(hilang)
        var ceritaSelesai = !cerita
        if c["tanggal"] as? String == hariIni { selesai.formUnion(c["sudah"] as? [String] ?? []) }
        let terisi = c["tanggal"] as? String == hariIni && c["terisi"] as? Bool == true
        let bercerita = c["tanggal"] as? String == hariIni && c["bercerita"] as? Bool == true
        ceritaSelesai = ceritaSelesai || bercerita
        let pusat = self.pusat
        let sudah = selesai
        let tamat = ceritaSelesai
        pusat.getDeliveredNotifications { tampil in
            let buang = tampil.filter { n in
                let isi = n.request.content
                if isi.categoryIdentifier == "cekin" { return tamat || terisi }
                if isi.categoryIdentifier == "momen" { return tamat }
                return sudah.contains(isi.userInfo["id"] as? String ?? "")
            }.map { $0.request.identifier }
            pusat.removeDeliveredNotifications(withIdentifiers: buang)
        }
        pusat.getPendingNotificationRequests { antre in
            let buang = antre.filter {
                $0.identifier.hasPrefix("t|") && sudah.contains($0.content.userInfo["id"] as? String ?? "")
            }.map { $0.identifier }
            pusat.removePendingNotificationRequests(withIdentifiers: buang)
        }
    }

    // MARK: - Menjadwalkan

    /// Aman dipanggil kapan saja; beberapa panggilan berdekatan digabung jadi satu.
    func pasang() {
        nanti?.cancel()
        let kerja = DispatchWorkItem { [weak self] in self?.pasangSekarang() }
        nanti = kerja
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: kerja)
    }

    private func pasangSekarang() {
        var daftar = rencana().berikut(Date(), batas: Jadwal.batas, kal: Calendar.gregorian)
        var lewatBel: Set<String> = []
        if #available(iOS 26.0, *) {
            // Yang berupa alarm dibunyikan AlarmKit kalau diizinkan; selain itu tetap notifikasi.
            if Bel.diizinkan {
                let alarm = Array(daftar.filter { $0.jenis == "alarm" }.prefix(20))
                Bel.pasang(alarm) { gagal in
                    for a in gagal { self.tambah(a, pengenal: "r|\(a.id)|\(a.tanggal)") }
                }
                lewatBel = Set(alarm.map { "\($0.id)|\($0.tanggal)" })
            }
        }
        daftar.removeAll { $0.jenis == "alarm" && lewatBel.contains("\($0.id)|\($0.tanggal)") }

        let pusat = self.pusat
        let sisa = daftar
        pusat.getPendingNotificationRequests { antre in
            let lama = antre.map { $0.identifier }.filter { $0.hasPrefix("r|") || $0.hasPrefix("c|") }
            pusat.removePendingNotificationRequests(withIdentifiers: lama)
            DispatchQueue.main.async {
                for a in sisa {
                    Jadwal.shared.tambah(a, pengenal: a.jenis == "cekin" ? "c|\(a.tanggal)" : "r|\(a.id)|\(a.tanggal)")
                }
            }
        }
    }

    private func tambah(_ a: Acara, pengenal: String) {
        let isi = a.jenis == "cekin" ? tanyaCerita(a.tanggal, overall: nil) : kabarRutin(a)
        var bagian = Calendar.gregorian.dateComponents([.year, .month, .day, .hour, .minute, .second], from: a.waktu)
        bagian.calendar = Calendar.gregorian
        let pemicu = UNCalendarNotificationTrigger(dateMatching: bagian, repeats: false)
        pusat.add(UNNotificationRequest(identifier: pengenal, content: isi, trigger: pemicu))
    }

    private func kabarRutin(_ a: Acara) -> UNMutableNotificationContent {
        let n = UNMutableNotificationContent()
        n.title = a.nama
        n.body = "Sudah waktunya."
        n.sound = .default
        n.categoryIdentifier = "rutin"
        n.userInfo = ["id": a.id, "nama": a.nama, "tanggal": a.tanggal]
        return n
    }

    private func tanyaCerita(_ tanggal: String, overall: String?) -> UNMutableNotificationContent {
        let n = UNMutableNotificationContent()
        n.sound = .default
        if let o = overall {
            n.title = "Momen apa yang paling layak diingat?"
            n.body = "\(o), sudah tersimpan. Momennya boleh dilewati."
            n.categoryIdentifier = "momen"
            n.userInfo = ["tanggal": tanggal, "overall": o]
        } else {
            n.title = "Overall hari ini gimana?"
            n.body = "Tekan lama untuk menjawab. Boleh juga dilewati."
            n.categoryIdentifier = "cekin"
            n.userInfo = ["tanggal": tanggal]
        }
        return n
    }

    static func daftarkanTombol() {
        func tombol(_ id: String, _ judul: String) -> UNNotificationAction {
            UNNotificationAction(identifier: id, title: judul, options: [])
        }
        func tulis(_ judul: String, _ ket: String) -> UNTextInputNotificationAction {
            UNTextInputNotificationAction(
                identifier: "tulis", title: judul, options: [], textInputButtonTitle: "Simpan",
                textInputPlaceholder: ket)
        }
        func jenis(_ id: String, _ aksi: [UNNotificationAction]) -> UNNotificationCategory {
            UNNotificationCategory(identifier: id, actions: aksi, intentIdentifiers: [], options: [])
        }
        UNUserNotificationCenter.current().setNotificationCategories([
            jenis("rutin", [tombol("sudah", "Sudah"), tombol("tunda", "10 menit lagi")]),
            jenis(
                "cekin",
                awal.map { tombol("pilih:" + $0, $0) } + [
                    tulis("Tulis sendiri", "Satu kata, atau langsung ceritanya"),
                    tombol("cukup", "Jangan ingatkan lagi"),
                ]),
            jenis("momen", [tulis("Tulis", "Satu kalimat juga cukup")]),
        ])
    }

    // MARK: - Tombol di notifikasi

    func tanggapi(aksi: String, teks: String?, isi: UNNotificationContent) {
        let id = isi.userInfo["id"] as? String ?? ""
        let tanggal = isi.userInfo["tanggal"] as? String ?? hariIni
        if aksi == UNNotificationDefaultActionIdentifier {
            let l = Layar.shared
            l.tujuan = ["cekin", "momen"].contains(isi.categoryIdentifier) ? "cekin" : "hari"
            l.jembatan.kabari("buka")
        } else if aksi == "sudah" {
            p.set(centang + [["rutin": id, "tanggal": tanggal]], forKey: "centang")
            Layar.shared.jembatan.kabari("titipan")
            pasang()
        } else if aksi == "tunda" {
            let n = isi.mutableCopy() as! UNMutableNotificationContent
            pusat.add(
                UNNotificationRequest(
                    identifier: "t|\(id)", content: n,
                    trigger: UNTimeIntervalNotificationTrigger(timeInterval: 600, repeats: false)))
        } else if aksi == "cukup" {
            p.set(false, forKey: "cekin")
            pasang()
        } else if aksi.hasPrefix("pilih:") {
            jawab(String(aksi.dropFirst(6)), tanggal: tanggal, overall: nil)
        } else if aksi == "tulis" {
            jawab(teks ?? "", tanggal: tanggal, overall: isi.userInfo["overall"] as? String)
        }
    }

    /// Pilihan yang dikenal atau satu kata berarti overall; selebihnya sudah berupa cerita.
    private func jawab(_ mentah: String, tanggal: String, overall: String?) {
        let teks = String(mentah.trimmingCharacters(in: .whitespacesAndNewlines).prefix(20_000))
        if teks.isEmpty { return }
        var pilih: String? = nil
        if overall == nil {
            pilih = pilihan.first { $0.caseInsensitiveCompare(teks) == .orderedSame }
            if pilih == nil && teks.count <= 24 && teks.rangeOfCharacter(from: .whitespacesAndNewlines) == nil {
                pilih = teks
            }
        }
        var j: [String: Any] = ["tanggal": tanggal, "waktu": Int(Date().timeIntervalSince1970 * 1000)]
        if let x = pilih { j["overall"] = x } else { j["momen"] = teks }
        p.set(jawaban + [j], forKey: "jawaban")
        if let x = pilih {
            pusat.add(
                UNNotificationRequest(
                    identifier: "m|\(tanggal)", content: tanyaCerita(tanggal, overall: x), trigger: nil))
        }
        Layar.shared.jembatan.kabari("titipan")
    }

    func diambil(centang n: Int, jawaban m: Int) {
        p.set(Array(centang.dropFirst(n)), forKey: "centang")
        p.set(Array(jawaban.dropFirst(m)), forKey: "jawaban")
    }

    // MARK: - Pengaturan

    func atur(_ o: [String: Any]) {
        if let x = o["cekin"] as? Bool { p.set(x, forKey: "cekin") }
        if let x = o["rutin"] as? Bool { p.set(x, forKey: "rutinNyala") }
        if let x = o["jeda"] as? Int { p.set(min(max(x, 0), 240), forKey: "jeda") }
        if let x = o["kota"] as? String, let k = Kota.cari(x) { p.set(k.nama, forKey: "kota") }
        pasang()
    }

    /// Izin notifikasi, lalu di iPadOS 26 ke atas juga izin alarm.
    func mintaIzin(_ sesudah: @escaping () -> Void) {
        pusat.requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in
            DispatchQueue.main.async {
                if #available(iOS 26.0, *) {
                    Bel.mintaIzin { sesudah() }
                } else {
                    sesudah()
                }
            }
        }
    }

    private func bolehKabar(_ hasil: @escaping (Bool) -> Void) {
        pusat.getNotificationSettings { s in
            DispatchQueue.main.async {
                hasil(s.authorizationStatus == .authorized || s.authorizationStatus == .provisional)
            }
        }
    }

    func keadaan(kota denganKota: Bool, _ jawab: @escaping (Any?) -> Void) {
        bolehKabar { izin in
            let kota = Kota.cari(self.p.string(forKey: "kota"))
            var maghrib: Any = NSNull()
            if let k = kota {
                var r = Rencana()
                r.kota = k
                let awal = Calendar.gregorian.startOfDay(for: Date()).addingTimeInterval(-1)
                if let a = r.berikut(awal, batas: 1, kal: Calendar.gregorian).first {
                    maghrib = Int(a.waktu.timeIntervalSince1970 * 1000)
                }
            }
            var o: [String: Any] = [
                "cekin": self.p.bool(forKey: "cekin"),
                "rutin": self.p.bool(forKey: "rutinNyala"),
                "kota": kota?.nama ?? NSNull(),
                "jeda": self.p.integer(forKey: "jeda"),
                "maghrib": maghrib,
                "izin": izin,
                "tombol": false,
            ]
            if denganKota {
                o["semuaKota"] = Kota.semua.map { ["provinsi": $0.0, "kota": $0.1.map { $0.nama }] as [String: Any] }
            }
            jawab(o)
        }
    }

    func coba(_ jawab: @escaping (Any?) -> Void) {
        let n = UNMutableNotificationContent()
        n.title = "Pengingat sudah menyala"
        n.body = "Sudah waktunya."
        n.sound = .default
        pusat.add(
            UNNotificationRequest(
                identifier: "coba", content: n,
                trigger: UNTimeIntervalNotificationTrigger(timeInterval: 1, repeats: false)))
        bolehKabar { jawab($0) }
    }

    /// Keluar akun: jadwal rutinnya ikut dibersihkan. Pilihan kota tetap.
    func lupakan() {
        for k in ["rutin", "cek", "centang", "jawaban", "pilihan"] { p.removeObject(forKey: k) }
        pusat.removeAllDeliveredNotifications()
        pusat.removeAllPendingNotificationRequests()
        pasang()
    }
}

extension Calendar {
    /// Tanggal di web selalu Masehi, apa pun kalender yang dipilih di iPad.
    static var gregorian: Calendar {
        var k = Calendar(identifier: .gregorian)
        k.timeZone = .current
        return k
    }
}

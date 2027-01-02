import Foundation

/// Catatan yang dibuat di luar layar web (Bicara). Disimpan sebagai berkas sampai web mengambilnya.
/// Padanan Titipan.kt dan Teks.kt.
enum Titipan {
    private static func map(_ nama: String) -> URL {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent(nama, isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    private static func aman(_ id: String) -> Bool {
        id.range(of: "^[A-Za-z0-9_-]{1,64}$", options: .regularExpression) != nil
    }

    static func idBaru() -> String {
        let ms = Int(Date().timeIntervalSince1970 * 1000)
        let acak = (0..<6).map { _ -> String in
            let s = String(UInt8.random(in: 0...255), radix: 36)
            return s.count < 2 ? "0" + s : s
        }
        return "c" + String(ms, radix: 36) + acak.joined()
    }

    private static func tulis(_ o: [String: Any], ke u: URL) {
        guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
        try? d.write(to: u, options: .atomic)
    }

    private static func baca(_ u: URL) -> [String: Any]? {
        guard let d = try? Data(contentsOf: u) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    private static func daftar(_ nama: String) -> [URL] {
        let semua = (try? FileManager.default.contentsOfDirectory(at: map(nama), includingPropertiesForKeys: nil)) ?? []
        return semua.filter { $0.pathExtension == "json" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    static func semua() -> [[String: Any]] { daftar("titipan").compactMap(baca) }

    static func hapus(_ id: String) {
        guard aman(id) else { return }
        try? FileManager.default.removeItem(at: map("titipan").appendingPathComponent(id + ".json"))
    }

    // MARK: - Ucapan yang belum selesai

    /// Ditulis tiap kata bertambah, supaya tidak hilang kalau aplikasinya mati.
    static func pegang(_ id: String, _ teks: String) {
        tulis(
            ["teks": teks, "waktu": Int(Date().timeIntervalSince1970 * 1000)],
            ke: map("ucapan").appendingPathComponent(id + ".json"))
    }

    static func buangUcapan(_ id: String) {
        guard aman(id) else { return }
        try? FileManager.default.removeItem(at: map("ucapan").appendingPathComponent(id + ".json"))
    }

    static func jadikan(_ id: String) {
        guard aman(id) else { return }
        let f = map("ucapan").appendingPathComponent(id + ".json")
        if let o = baca(f), let teks = o["teks"] as? String,
            !teks.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        {
            tulis(
                [
                    "id": id, "teks": dariPolos(teks), "waktu": o["waktu"] ?? 0,
                    "foto": [String](), "suara": 1,
                ], ke: map("titipan").appendingPathComponent(id + ".json"))
        }
        try? FileManager.default.removeItem(at: f)
    }

    /// Ucapan yang tertinggal dari sesi sebelumnya dijadikan catatan.
    static func pulihkan() {
        for f in daftar("ucapan") { jadikan(f.deletingPathExtension().lastPathComponent) }
    }

    // MARK: - Teks polos jadi format catatan (pasangan `dariPolos` di public/js/teks.js)

    static func dariPolos(_ teks: String) -> String {
        let bersih = teks.replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
            .replacingOccurrences(of: "\u{00a0}", with: " ")
            .replacingOccurrences(of: "\u{0000}", with: "")
            .replacingOccurrences(of: "\t", with: "  ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        // Ucapan hanya perlu diluputkan: tanda yang kebetulan ada di awal baris tetap tulisan biasa.
        return bersih.components(separatedBy: "\n").map { baris -> String in
            let s = baris.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "*", with: "\\*")
            return s.replacingOccurrences(
                of: "^( *)(?=# |- |\\d+\\. |!\\[\\]\\(foto:)", with: "$1\\\\", options: .regularExpression)
        }.joined(separator: "\n")
    }
}

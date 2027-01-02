import UIKit
import UserNotifications
import WebKit

/// Percakapan dengan public/js/android.js, sama dengan Jembatan.kt.
/// Permintaan: { no, aksi, ... }. Jawaban: { no, hasil } atau { no, galat }. Kabar dari sini: { kabar }.
final class Jembatan: NSObject, WKScriptMessageHandler, UIDocumentPickerDelegate {
    weak var layar: Layar?
    var siap = false
    private var jawabBerkas: ((Bool) -> Void)?
    private let berkasSementara = FileManager.default.temporaryDirectory.appendingPathComponent("keluar.json")

    func kabari(_ kabar: String) {
        guard siap else { return }
        kirim(["kabar": kabar])
    }

    private func kirim(_ isi: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: isi),
            let t = String(data: d, encoding: .utf8)
        else { return }
        layar?.web.callAsyncJavaScript(
            "window.AndroidUrusDiri?.onmessage?.({ data: d })", arguments: ["d": t], in: nil, in: .page,
            completionHandler: nil)
    }

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        let asal = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, asal.protocol == "https", asal.host == TUAN_RUMAH,
            let teks = message.body as? String,
            let o = (try? JSONSerialization.jsonObject(with: Data(teks.utf8))) as? [String: Any],
            let aksi = o["aksi"] as? String
        else { return }
        let no = o["no"] as? Int ?? 0
        let jawab: (Any?) -> Void = { [weak self] hasil in
            DispatchQueue.main.async { self?.kirim(["no": no, "hasil": hasil ?? NSNull()]) }
        }
        let galat: (String) -> Void = { [weak self] pesan in
            DispatchQueue.main.async { self?.kirim(["no": no, "galat": pesan]) }
        }
        tangani(aksi, o, jawab, galat)
    }

    private func tangani(
        _ aksi: String, _ o: [String: Any], _ jawab: @escaping (Any?) -> Void, _ galat: @escaping (String) -> Void
    ) {
        let jadwal = Jadwal.shared
        switch aksi {
        case "mulai":
            siap = true
            Titipan.pulihkan()
            jawab(["versi": 1, "sidik": Sidik.keadaan(), "buka": ambilTujuan().map { $0 as Any } ?? NSNull()] as [String: Any])
            layar?.webSiap()
        case "tujuan":
            jawab(ambilTujuan())
        case "kembali", "lepaskan", "titip", "tombol", "foto":
            // Tidak ada tombol kembali, sinkron latar, atau panel tombol di iOS.
            jawab(nil)
        case "warna":
            layar?.warnai(atas: o["atas"] as? String ?? "", bawah: o["bawah"] as? String ?? "")
            jawab(nil)

        // Sinkron dan titipan
        case "keadaan":
            jadwal.dariWeb(o)
            Sidik.sisakan(Set(o["kunci"] as? [String] ?? []))
            jawab(nil)
        case "keluar":
            jadwal.lupakan()
            Sidik.lupakan()
            jawab(nil)
        case "ambil":
            jawab(
                [
                    "tarikan": [Any](), "titipan": Titipan.semua(),
                    "centang": jadwal.centang, "jawaban": jadwal.jawaban,
                ] as [String: Any])
        case "diambil":
            for id in o["titipan"] as? [String] ?? [] { Titipan.hapus(id) }
            jadwal.diambil(centang: o["centang"] as? Int ?? 0, jawaban: o["jawaban"] as? Int ?? 0)
            jawab(nil)

        // Pengingat
        case "pengingat":
            jadwal.keadaan(kota: o["kota"] as? Bool ?? false, jawab)
        case "atur":
            let perluIzin = o["cekin"] as? Bool == true || o["rutin"] as? Bool == true
            let lanjut = {
                jadwal.atur(o)
                jadwal.keadaan(kota: false, jawab)
            }
            if perluIzin { jadwal.mintaIzin(lanjut) } else { lanjut() }
        case "izinkan":
            if let u = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(u) }
            jawab(nil)
        case "coba":
            jadwal.mintaIzin { jadwal.coba(jawab) }

        // Suara
        case "bicara":
            bukaBicara()
            jawab(nil)
        case "suara":
            tampilkanBicara(jawab: { id, teks in
                guard let teks = teks else { return jawab(nil) }
                jawab(["id": id, "teks": teks])
            })
        case "suaraSampai":
            Titipan.buangUcapan(o["id"] as? String ?? "")
            jawab(nil)

        // Touch ID / Face ID
        case "sidik":
            jawab(Sidik.keadaan())
        case "sidikSimpan":
            if let n = o["nama"] as? String, let s = o["sandi"] as? String, Sidik.simpan(nama: n, sandi: s) {
                jawab(Sidik.keadaan())
            } else {
                galat("Sandinya tidak bisa disimpan. Pastikan iPad memakai kode sandi dan Touch ID.")
            }
        case "sidikBuka":
            Sidik.buka(nama: o["nama"] as? String ?? "") { hasil in
                switch hasil {
                case .success(let sandi): jawab(sandi)
                case .failure(let e): galat(e.pesan)
                }
            }
        case "sidikLupakan":
            Sidik.lupakan()
            jawab(Sidik.keadaan())

        // Yang biasanya dikerjakan browser
        case "bagikan":
            bagikan(String((o["teks"] as? String ?? "").prefix(100_000)))
            jawab(nil)
        case "berkas":
            if o["awal"] as? Bool == true { try? FileManager.default.removeItem(at: berkasSementara) }
            tambahBerkas(o["isi"] as? String ?? "")
            jawab(nil)
        case "simpanBerkas":
            simpanBerkas(nama: o["nama"] as? String ?? "urus-diri.json", jawab)
        default:
            galat("Belum berhasil. Coba lagi.")
        }
    }

    private func ambilTujuan() -> String? {
        defer { layar?.tujuan = nil }
        return layar?.tujuan
    }

    // MARK: - Bicara

    /// Bicara jadi catatan baru.
    func bukaBicara() {
        tampilkanBicara { [weak self] id, teks in
            if teks != nil {
                Titipan.jadikan(id)
                self?.kabari("titipan")
            }
        }
    }

    private func tampilkanBicara(jawab: @escaping (String, String?) -> Void) {
        guard let atas = layar?.palingAtas, !(atas is Bicara) else { return jawab("", nil) }
        let b = Bicara(selesai: jawab)
        b.modalPresentationStyle = .formSheet
        b.isModalInPresentation = true
        atas.present(b, animated: true)
    }

    // MARK: - Bagikan dan cadangan

    private func bagikan(_ teks: String) {
        guard let atas = layar?.palingAtas else { return }
        let a = UIActivityViewController(activityItems: [teks], applicationActivities: nil)
        // iPad menampilkannya sebagai balon, jadi butuh titik asal.
        a.popoverPresentationController?.sourceView = atas.view
        a.popoverPresentationController?.sourceRect = CGRect(
            x: atas.view.bounds.midX, y: atas.view.bounds.midY, width: 1, height: 1)
        a.popoverPresentationController?.permittedArrowDirections = []
        atas.present(a, animated: true)
    }

    private func tambahBerkas(_ isi: String) {
        let d = Data(isi.utf8)
        if let h = try? FileHandle(forWritingTo: berkasSementara) {
            defer { try? h.close() }
            _ = try? h.seekToEnd()
            try? h.write(contentsOf: d)
        } else {
            try? d.write(to: berkasSementara)
        }
    }

    private func simpanBerkas(nama: String, _ jawab: @escaping (Any?) -> Void) {
        let aman = nama.replacingOccurrences(of: "/", with: "-")
        let tujuan = FileManager.default.temporaryDirectory.appendingPathComponent(aman)
        try? FileManager.default.removeItem(at: tujuan)
        guard let atas = layar?.palingAtas,
            (try? FileManager.default.moveItem(at: berkasSementara, to: tujuan)) != nil
        else { return jawab(false) }
        jawabBerkas = { jawab($0) }
        let p = UIDocumentPickerViewController(forExporting: [tujuan], asCopy: true)
        p.delegate = self
        atas.present(p, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        jawabBerkas?(true)
        jawabBerkas = nil
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        jawabBerkas?(false)
        jawabBerkas = nil
    }
}

extension UIViewController {
    var palingAtas: UIViewController {
        var v: UIViewController = self
        while let p = v.presentedViewController, !p.isBeingDismissed { v = p }
        return v
    }
}

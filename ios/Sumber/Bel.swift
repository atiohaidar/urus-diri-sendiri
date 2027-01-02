import AlarmKit
import Foundation
import SwiftUI

/// Alarm yang benar-benar berbunyi (tembus mode hening dan Fokus), lewat AlarmKit di iPadOS 26.
@available(iOS 26.0, *)
struct KosongData: AlarmMetadata {}

@available(iOS 26.0, *)
@MainActor
enum Bel {
    private static let kunci = "alarmAktif"
    private static var antre: Task<Void, Never>?

    static var diizinkan: Bool { AlarmManager.shared.authorizationState == .authorized }

    static func mintaIzin(_ sesudah: @escaping () -> Void) {
        Task {
            if AlarmManager.shared.authorizationState == .notDetermined {
                _ = try? await AlarmManager.shared.requestAuthorization()
            }
            sesudah()
        }
    }

    /// Ganti semua alarm yang belum waktunya dengan daftar ini. Yang sedang berbunyi dibiarkan.
    static func pasang(_ daftar: [Acara], gagal: @escaping ([Acara]) -> Void) {
        let sebelum = antre
        antre = Task {
            await sebelum?.value
            let kini = Date().timeIntervalSince1970
            let lama = UserDefaults.standard.dictionary(forKey: kunci) as? [String: Double] ?? [:]
            var baru: [String: Double] = [:]
            for (id, waktu) in lama {
                guard let u = UUID(uuidString: id) else { continue }
                if waktu > kini {
                    try? AlarmManager.shared.cancel(id: u)
                } else if kini - waktu < 3600 {
                    baru[id] = waktu
                }
            }
            var tidakBisa: [Acara] = []
            for a in daftar where a.waktu > Date() {
                let id = UUID()
                let henti = AlarmButton(text: "Berhenti", textColor: .white, systemImageName: "stop.fill")
                let isi = AlarmPresentation.Alert(
                    title: LocalizedStringResource(String.LocalizationValue(a.nama)), stopButton: henti)
                let sifat = AlarmAttributes<KosongData>(
                    presentation: AlarmPresentation(alert: isi), metadata: nil, tintColor: Color.indigo)
                let atur = AlarmManager.AlarmConfiguration<KosongData>.alarm(
                    schedule: .fixed(a.waktu), attributes: sifat)
                do {
                    _ = try await AlarmManager.shared.schedule(id: id, configuration: atur)
                    baru[id.uuidString] = a.waktu.timeIntervalSince1970
                } catch {
                    tidakBisa.append(a)
                }
            }
            UserDefaults.standard.set(baru, forKey: kunci)
            if !tidakBisa.isEmpty { gagal(tidakBisa) }
        }
    }
}

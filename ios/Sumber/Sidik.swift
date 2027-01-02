import Foundation
import LocalAuthentication
import Security

/// Sandi catatan terkunci disimpan di Keychain, hanya bisa dibaca sesudah Touch ID atau Face ID lolos.
enum Sidik {
    struct Gagal: Error { let pesan: String }

    private static let layanan = "urus-diri-kunci"
    private static let kunciDaftar = "sidikNama"

    private static var daftar: [String] {
        get { UserDefaults.standard.stringArray(forKey: kunciDaftar) ?? [] }
        set { UserDefaults.standard.set(newValue, forKey: kunciDaftar) }
    }

    static func keadaan() -> [String: Any] {
        let bisa = LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        return ["bisa": bisa, "nama": daftar]
    }

    private static func pencarian(_ nama: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: layanan,
            kSecAttrAccount as String: nama,
        ]
    }

    static func simpan(nama: String, sandi: String) -> Bool {
        guard
            let akses = SecAccessControlCreateWithFlags(
                nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, nil)
        else { return false }
        SecItemDelete(pencarian(nama) as CFDictionary)
        var q = pencarian(nama)
        q[kSecValueData as String] = Data(sandi.utf8)
        q[kSecAttrAccessControl as String] = akses
        guard SecItemAdd(q as CFDictionary, nil) == errSecSuccess else { return false }
        if !daftar.contains(nama) { daftar.append(nama) }
        return true
    }

    static func buka(nama: String, _ hasil: @escaping (Result<String, Gagal>) -> Void) {
        let k = LAContext()
        k.localizedReason = "Buka catatan terkunci"
        k.localizedFallbackTitle = ""
        k.localizedCancelTitle = "Pakai sandi"
        var q = pencarian(nama)
        q[kSecReturnData as String] = true
        q[kSecUseAuthenticationContext as String] = k
        DispatchQueue.global(qos: .userInitiated).async {
            var isi: CFTypeRef?
            let kode = SecItemCopyMatching(q as CFDictionary, &isi)
            DispatchQueue.main.async {
                if kode == errSecSuccess, let d = isi as? Data, let s = String(data: d, encoding: .utf8) {
                    hasil(.success(s))
                } else if kode == errSecItemNotFound {
                    daftar.removeAll { $0 == nama }
                    hasil(.failure(Gagal(pesan: "Sidik jari di iPad ini berubah. Buka dengan sandi dulu.")))
                } else if kode == errSecUserCanceled {
                    hasil(.failure(Gagal(pesan: "")))
                } else {
                    hasil(.failure(Gagal(pesan: "Belum berhasil. Buka dengan sandi dulu.")))
                }
            }
        }
    }

    static func sisakan(_ dipakai: Set<String>) {
        for n in daftar where !dipakai.contains(n) { SecItemDelete(pencarian(n) as CFDictionary) }
        daftar = daftar.filter { dipakai.contains($0) }
    }

    static func lupakan() {
        let semua: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: layanan]
        SecItemDelete(semua as CFDictionary)
        daftar = []
    }
}

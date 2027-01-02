import UIKit
import WebKit

let ASAL = "https://urus-diri-sendiri.pages.dev"
let TUAN_RUMAH = "urus-diri-sendiri.pages.dev"

/// Layar utama. Padanan Layar.kt di Android.
final class Layar: UIViewController, WKNavigationDelegate, WKUIDelegate {
    static let shared = Layar()

    private(set) var web: WKWebView!
    let jembatan = Jembatan()
    /// Halaman yang diminta notifikasi; diambil web saat siap.
    var tujuan: String?
    private var tombolTertunda: String?
    private var sudahTampil = false
    private var terang = true
    private let bawah = UIView()
    private let macet = UIButton(configuration: .filled())

    override var preferredStatusBarStyle: UIStatusBarStyle { terang ? .darkContent : .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let s = WKWebViewConfiguration()
        s.websiteDataStore = .default()
        // Wajib supaya service worker (buka tanpa internet) dan jembatan jalan di WKWebView.
        s.limitsNavigationsToAppBoundDomains = true
        s.allowsInlineMediaPlayback = true
        s.userContentController.add(jembatan, name: "urus")
        s.userContentController.addUserScript(
            WKUserScript(source: Layar.skripAwal, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        s.userContentController.addUserScript(
            WKUserScript(source: Layar.skripTeks, injectionTime: .atDocumentEnd, forMainFrameOnly: true))

        web = WKWebView(frame: .zero, configuration: s)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.isOpaque = false
        jembatan.layar = self

        let warna = UserDefaults.standard
        warnai(atas: warna.string(forKey: "warnaAtas") ?? "", bawah: warna.string(forKey: "warnaBawah") ?? "")

        for v in [bawah, web!, macet] {
            v.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(v)
        }
        let aman = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: aman.topAnchor),
            web.leadingAnchor.constraint(equalTo: aman.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: aman.trailingAnchor),
            // Ikut naik bersama papan ketik, sama seperti aplikasi Android.
            web.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor),
            bawah.topAnchor.constraint(equalTo: web.bottomAnchor),
            bawah.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bawah.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bawah.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            macet.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            macet.centerYAnchor.constraint(equalTo: view.centerYAnchor),
        ])
        macet.setTitle("Butuh internet untuk pertama kali. Coba lagi", for: .normal)
        macet.isHidden = true
        macet.addAction(UIAction { [weak self] _ in self?.muat() }, for: .touchUpInside)
        muat()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        sudahTampil = true
        jalankanTombol()
    }

    private func muat() {
        macet.isHidden = true
        web.load(URLRequest(url: URL(string: ASAL + "/")!))
    }

    // MARK: - Yang disuntikkan ke halaman

    /// public/js/android.js hanya dimuat kalau ada jembatan `AndroidUrusDiri`, jadi di sini dibuat tiruannya.
    static let skripAwal = """
        if (location.origin === '\(ASAL)') {
          window.AndroidUrusDiri = { postMessage(t) { window.webkit.messageHandlers.urus.postMessage(t); } };
        }
        """

    /// Dua kalimat di Pengaturan yang khusus Android.
    static let skripTeks = """
        new MutationObserver(() => {
          for (const p of document.querySelectorAll('p')) {
            if (p.textContent.startsWith('Tarik layar dari atas'))
              p.textContent = 'Tekan lama ikon Urus Diri di layar utama iPad, lalu pilih Bicara atau Tulis.';
            else if (p.textContent.startsWith('Cara memasangnya: tarik panel atas')) p.remove();
          }
        }).observe(document.body, { childList: true, subtree: true });
        """

    // MARK: - Tombol cepat di ikon aplikasi

    func tombolCepat(_ jenis: String) {
        tombolTertunda = jenis
        jalankanTombol()
    }

    private func jalankanTombol() {
        guard sudahTampil, let t = tombolTertunda else { return }
        if t == "bicara" {
            tombolTertunda = nil
            jembatan.bukaBicara()
        } else if t == "tulis", jembatan.siap {
            tombolTertunda = nil
            web.evaluateJavaScript("location.hash = '#/hari'; setTimeout(() => document.getElementById('baru-cepat')?.click(), 300)")
        }
    }

    func webSiap() { jalankanTombol() }

    // MARK: - Warna

    func warnai(atas: String, bawah b: String) {
        let a = UIColor(hex: atas) ?? .systemBackground
        view.backgroundColor = a
        web?.backgroundColor = a
        bawah.backgroundColor = UIColor(hex: b) ?? a
        var r: CGFloat = 0, g: CGFloat = 0, bl: CGFloat = 0, al: CGFloat = 0
        a.resolvedColor(with: traitCollection).getRed(&r, green: &g, blue: &bl, alpha: &al)
        terang = 0.2126 * r + 0.7152 * g + 0.0722 * bl > 0.5
        setNeedsStatusBarAppearanceUpdate()
        if !atas.isEmpty {
            UserDefaults.standard.set(atas, forKey: "warnaAtas")
            UserDefaults.standard.set(b, forKey: "warnaBawah")
        }
    }

    // MARK: - Navigasi

    // Bentuk async dipakai supaya pasti dikenali sebagai bagian protokolnya.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async
        -> WKNavigationActionPolicy
    {
        guard let u = navigationAction.request.url else { return .cancel }
        if u.scheme == "https" && u.host == TUAN_RUMAH { return .allow }
        if u.scheme == "about" { return .allow }
        // Tautan ke luar dibuka di Safari, dan hanya kalau diketuk.
        if navigationAction.navigationType == .linkActivated { bukaLuar(u) }
        return .cancel
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let u = navigationAction.request.url, navigationAction.navigationType == .linkActivated {
            if u.host == TUAN_RUMAH { webView.load(navigationAction.request) } else { bukaLuar(u) }
        }
        return nil
    }

    private func bukaLuar(_ u: URL) {
        guard ["http", "https", "mailto", "tel"].contains(u.scheme ?? "") else { return }
        UIApplication.shared.open(u)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { macet.isHidden = false }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        jembatan.siap = false
        muat()
    }
}

extension UIColor {
    /// "#rgb" atau "#rrggbb", seperti yang ditulis di gaya.css.
    convenience init?(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        guard s.hasPrefix("#") else { return nil }
        s.removeFirst()
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        guard s.count == 6, let n = UInt32(s, radix: 16) else { return nil }
        self.init(
            red: CGFloat((n >> 16) & 255) / 255, green: CGFloat((n >> 8) & 255) / 255,
            blue: CGFloat(n & 255) / 255, alpha: 1)
    }
}

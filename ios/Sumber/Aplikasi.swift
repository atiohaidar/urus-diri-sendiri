import UIKit
import UserNotifications

/// Cangkang iOS untuk Urus Diri: web yang sama di WKWebView, ditambah yang tidak bisa dikerjakan Safari.
@main
final class Aplikasi: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Jadwal.daftarkanTombol()
        return true
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: "Layar", sessionRole: connectingSceneSession.role)
        c.delegateClass = Adegan.self
        return c
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .list, .sound])
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let teks = (response as? UNTextInputNotificationResponse)?.userText
        let aksi = response.actionIdentifier
        let isi = response.notification.request.content
        DispatchQueue.main.async {
            Jadwal.shared.tanggapi(aksi: aksi, teks: teks, isi: isi)
            completionHandler()
        }
    }
}

final class Adegan: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let s = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: s)
        w.rootViewController = Layar.shared
        window = w
        w.makeKeyAndVisible()
        if let t = options.shortcutItem { Layar.shared.tombolCepat(t.type) }
    }

    func windowScene(
        _ windowScene: UIWindowScene,
        performActionFor shortcutItem: UIApplicationShortcutItem,
        completionHandler: @escaping (Bool) -> Void
    ) {
        Layar.shared.tombolCepat(shortcutItem.type)
        completionHandler(true)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        Jadwal.shared.pasang()
    }
}

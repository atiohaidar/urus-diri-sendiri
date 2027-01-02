import AVFoundation
import Speech
import UIKit

/// Lembar bicara: ucapan jadi tulisan dalam bahasa Indonesia.
final class Bicara: UIViewController {
    private let id = Titipan.idBaru()
    private var selesai: ((String, String?) -> Void)?
    private let pengenal = SFSpeechRecognizer(locale: Locale(identifier: "id-ID"))
    private let mesin = AVAudioEngine()
    private var permintaan: SFSpeechAudioBufferRecognitionRequest?
    private var tugas: SFSpeechRecognitionTask?
    private var putaran = 0
    private var pasangTap = false
    /// Yang sudah pasti, dari sebelum jeda atau sesi sebelumnya.
    private var pokok = ""

    private let ket = UILabel()
    private let isian = UITextView()
    private let ulang = UIButton(configuration: .tinted())

    init(selesai: @escaping (String, String?) -> Void) {
        self.selesai = selesai
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        ket.text = "Menyiapkan…"
        ket.textColor = .secondaryLabel
        ket.numberOfLines = 0
        isian.font = .preferredFont(forTextStyle: .title3)
        isian.backgroundColor = .secondarySystemBackground
        isian.layer.cornerRadius = 12

        ulang.setTitle("Bicara lagi", for: .normal)
        ulang.isHidden = true
        ulang.addAction(UIAction { [weak self] _ in self?.mulai() }, for: .touchUpInside)
        let batal = UIButton(configuration: .plain())
        batal.setTitle("Batal", for: .normal)
        batal.addAction(UIAction { [weak self] _ in self?.tutup(simpan: false) }, for: .touchUpInside)
        let simpan = UIButton(configuration: .filled())
        simpan.setTitle("Simpan", for: .normal)
        simpan.addAction(UIAction { [weak self] _ in self?.tutup(simpan: true) }, for: .touchUpInside)

        let tombol = UIStackView(arrangedSubviews: [batal, ulang, UIView(), simpan])
        tombol.spacing = 8
        let susun = UIStackView(arrangedSubviews: [ket, isian, tombol])
        susun.axis = .vertical
        susun.spacing = 12
        susun.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(susun)
        NSLayoutConstraint.activate([
            susun.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 20),
            susun.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 20),
            susun.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -20),
            susun.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor, constant: -20),
        ])
        mintaIzin()
    }

    private func mintaIzin() {
        SFSpeechRecognizer.requestAuthorization { status in
            AVAudioApplication.requestRecordPermission { boleh in
                DispatchQueue.main.async { [weak self] in
                    guard let self = self else { return }
                    if status == .authorized && boleh {
                        self.mulai()
                    } else {
                        self.ket.text = "Izin mikrofon atau pengenalan suara belum diberikan. Nyalakan di Pengaturan iPad."
                    }
                }
            }
        }
    }

    private func mulai() {
        guard selesai != nil else { return }
        hentikan()
        guard let pengenal = pengenal, pengenal.isAvailable else {
            ket.text = "Pengenalan suara sedang tidak tersedia. Periksa internet, lalu coba lagi."
            ulang.isHidden = false
            return
        }
        view.endEditing(true)
        pokok = isian.text.trimmingCharacters(in: .whitespacesAndNewlines)
        let r = SFSpeechAudioBufferRecognitionRequest()
        r.shouldReportPartialResults = true
        r.addsPunctuation = true
        permintaan = r
        do {
            let sesi = AVAudioSession.sharedInstance()
            try sesi.setCategory(.record, mode: .measurement, options: .duckOthers)
            try sesi.setActive(true, options: .notifyOthersOnDeactivation)
            let masuk = mesin.inputNode
            let format = masuk.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { throw NSError(domain: "mik", code: 1) }
            masuk.installTap(onBus: 0, bufferSize: 1024, format: format) { buf, _ in r.append(buf) }
            pasangTap = true
            mesin.prepare()
            try mesin.start()
        } catch {
            hentikan()
            ket.text = "Mikrofon tidak bisa dipakai sekarang."
            ulang.isHidden = false
            return
        }
        ket.text = "Mendengarkan… ketuk Simpan kalau sudah."
        ulang.isHidden = true
        isian.isEditable = false
        let ini = putaran
        tugas = pengenal.recognitionTask(with: r) { [weak self] hasil, galat in
            DispatchQueue.main.async {
                guard let self = self, ini == self.putaran else { return }
                if let h = hasil {
                    let baru = h.bestTranscription.formattedString
                    let gabung = [self.pokok, baru].filter { !$0.isEmpty }.joined(separator: " ")
                    self.isian.text = gabung
                    Titipan.pegang(self.id, gabung)
                    // Sesudah jeda, pengenal memulai kalimat baru dari kosong: kunci yang sudah ada.
                    if h.speechRecognitionMetadata != nil { self.pokok = gabung }
                }
                if galat != nil || hasil?.isFinal == true {
                    self.hentikan()
                    self.ket.text = "Berhenti mendengarkan."
                    self.ulang.isHidden = false
                }
            }
        }
    }

    private func hentikan() {
        putaran += 1
        if mesin.isRunning { mesin.stop() }
        if pasangTap {
            mesin.inputNode.removeTap(onBus: 0)
            pasangTap = false
        }
        permintaan?.endAudio()
        permintaan = nil
        tugas?.cancel()
        tugas = nil
        isian.isEditable = true
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func tutup(simpan: Bool) {
        hentikan()
        let teks = isian.text.trimmingCharacters(in: .whitespacesAndNewlines)
        let s = selesai
        selesai = nil
        if simpan && !teks.isEmpty {
            Titipan.pegang(id, teks)
            dismiss(animated: true) { [id] in s?(id, teks) }
        } else {
            Titipan.buangUcapan(id)
            dismiss(animated: true) { s?("", nil) }
        }
    }
}

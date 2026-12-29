package tiruan

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.RecognitionService
import android.speech.SpeechRecognizer

/**
 * Pengganti layanan suara HP, hanya untuk uji. Naskah: `settings put global urus_suara "nomor:satu
 * dua|tiga|!2"`. Tiap potongan di antara | dipakai satu kali dengar. !n = galat n, # = diam
 * selamanya di tengah kata. Habis naskah = tidak terdengar apa-apa.
 */
class Suara : RecognitionService() {
    private val h = Handler(Looper.getMainLooper())
    private var kini = ""

    override fun onStartListening(i: Intent, c: Callback) {
        val s = Settings.Global.getString(contentResolver, "urus_suara").orEmpty()
        if (s != naskah) {
            naskah = s
            ke = 0
        }
        val p = s.substringAfter(':').split('|').getOrNull(ke++) ?: "!7"
        fun b(t: String) =
            Bundle().apply {
                putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(t))
            }
        kini = ""
        h.removeCallbacksAndMessages(null)
        c.readyForSpeech(Bundle())
        var t = 150L
        val galat = Regex("!(\\d+)$").find(p)?.groupValues?.get(1)?.toInt()
        val kata =
            p.removeSuffix("#").replace(Regex("!\\d+$"), "").trim().split(' ').filter {
                it.isNotEmpty()
            }
        if (kata.isNotEmpty()) h.postDelayed({ c.beginningOfSpeech() }, 100)
        kata.forEachIndexed { n, _ ->
            h.postDelayed(
                {
                    kini = kata.take(n + 1).joinToString(" ")
                    c.rmsChanged((n % 10).toFloat())
                    c.partialResults(b(kini))
                },
                t,
            )
            t += 120
        }
        if (!p.endsWith("#"))
            h.postDelayed(
                {
                    if (galat != null) c.error(galat)
                    else {
                        c.endOfSpeech()
                        c.results(b(kini))
                    }
                },
                t + if (galat == 7) 900 else 150,
            )
    }

    override fun onStopListening(c: Callback) {
        h.removeCallbacksAndMessages(null)
        if (kini.isEmpty()) c.error(7)
        else
            c.results(
                Bundle().apply {
                    putStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION, arrayListOf(kini))
                }
            )
    }

    override fun onCancel(c: Callback) {
        h.removeCallbacksAndMessages(null)
    }

    companion object {
        private var naskah = ""
        private var ke = 0
    }
}

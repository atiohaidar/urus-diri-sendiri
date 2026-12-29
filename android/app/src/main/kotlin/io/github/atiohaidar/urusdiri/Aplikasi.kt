package io.github.atiohaidar.urusdiri

import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import android.util.AtomicFile
import java.io.File
import java.util.concurrent.Executors

/** Tidak mengerjakan apa pun saat dimulai: alarm dan sinkron tidak perlu menyalakan WebView. */
class Aplikasi : Application()

/** Satu utas untuk pekerjaan disk dan jaringan. Mati sendiri kalau menganggur. */
object Kerja {
    private val utas = Executors.newCachedThreadPool()
    val layar = Handler(Looper.getMainLooper())

    fun jalan(f: () -> Unit) {
        utas.execute(f)
    }
}

object Simpan {
    /** Akun dan penunjuk sinkron. Tidak pernah ikut cadangan Google (allowBackup=false). */
    fun sinkron(c: Context): SharedPreferences =
        c.getSharedPreferences("sinkron", Context.MODE_PRIVATE)

    fun sidik(c: Context): SharedPreferences = c.getSharedPreferences("sidik", Context.MODE_PRIVATE)

    fun tampilan(c: Context): SharedPreferences =
        c.getSharedPreferences("tampilan", Context.MODE_PRIVATE)

    /** Jadwal alarm ada di penyimpanan yang bisa dibaca sebelum HP dibuka kuncinya. */
    fun jadwal(c: Context): SharedPreferences =
        c.createDeviceProtectedStorageContext().getSharedPreferences("jadwal", Context.MODE_PRIVATE)

    fun map(c: Context, nama: String) = File(c.noBackupFilesDir, nama).apply { mkdirs() }

    /** Utuh atau tidak sama sekali, walau baterai habis di tengah jalan. */
    fun tulis(f: File, isi: ByteArray) {
        val a = AtomicFile(f)
        val o = a.startWrite()
        try {
            o.write(isi)
            a.finishWrite(o)
        } catch (e: Throwable) {
            a.failWrite(o)
            throw e
        }
    }
}

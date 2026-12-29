package io.github.atiohaidar.urusdiri

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

/**
 * Tombol di panel notifikasi: "Bicara" langsung merekam, "Catat cepat" membuka lembar tulis. Hanya
 * hidup selama panelnya terbuka.
 */
class TombolBicara : Tombol(Bicara::class.java)

class TombolCatat : Tombol(Catat::class.java)

abstract class Tombol(private val layar: Class<*>) : TileService() {
    override fun onStartListening() {
        qsTile?.apply {
            state = Tile.STATE_INACTIVE
            updateTile()
        }
    }

    override fun onClick() {
        if (isLocked) unlockAndRun { buka() } else buka()
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    private fun buka() {
        val i = Intent(this, layar).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (Build.VERSION.SDK_INT >= 34)
            startActivityAndCollapse(
                PendingIntent.getActivity(
                    this,
                    0,
                    i,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
                )
            )
        else @Suppress("DEPRECATION") startActivityAndCollapse(i)
    }
}

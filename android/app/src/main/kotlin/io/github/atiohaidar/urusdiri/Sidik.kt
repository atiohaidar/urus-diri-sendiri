package io.github.atiohaidar.urusdiri

import android.app.Activity
import android.app.KeyguardManager
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import java.security.UnrecoverableKeyException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Sandi kunci catatan, hanya kalau pengguna menyalakannya. Diacak dengan kunci di Android Keystore
 * yang baru bisa dipakai sesudah sidik jari cocok, setiap kali. Menambah sidik jari baru di HP
 * mematikan kunci itu, dan simpanannya dibuang. `nama` adalah garam dan putaran dari catatannya,
 * jadi sandi yang berbeda disimpan terpisah.
 */
object Sidik {
    private const val ALIAS = "sandi-catatan"

    class Gagal(pesan: String) : Exception(pesan)

    fun tersedia(c: Context): Boolean =
        when {
            Build.VERSION.SDK_INT >= 30 ->
                c.getSystemService(BiometricManager::class.java)
                    .canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) ==
                    BiometricManager.BIOMETRIC_SUCCESS
            Build.VERSION.SDK_INT == 29 ->
                @Suppress("DEPRECATION")
                (c.getSystemService(BiometricManager::class.java).canAuthenticate() ==
                    BiometricManager.BIOMETRIC_SUCCESS)
            else ->
                c.packageManager.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT) &&
                    c.getSystemService(KeyguardManager::class.java).isDeviceSecure
        }

    fun daftar(c: Context): Set<String> = Simpan.sidik(c).all.keys

    fun lupakan(c: Context) {
        Simpan.sidik(c).edit().clear().commit()
        try {
            KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(ALIAS)
        } catch (_: Exception) {
            /* belum pernah dibuat */
        }
    }

    /** Buang sandi untuk kunci yang sudah tidak dipakai catatan mana pun. */
    fun sisakan(c: Context, dipakai: Set<String>) {
        val basi = daftar(c) - dipakai
        if (basi.isNotEmpty()) Simpan.sidik(c).edit().apply { basi.forEach { remove(it) } }.commit()
    }

    private fun kunci(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as SecretKey?)?.let {
            return it
        }
        val spek =
            KeyGenParameterSpec.Builder(
                    ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
                )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setUserAuthenticationRequired(true)
                .setInvalidatedByBiometricEnrollment(true)
                .apply {
                    if (Build.VERSION.SDK_INT >= 30)
                        setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG)
                }
                .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            .apply { init(spek) }
            .generateKey()
    }

    private fun sandiaan(c: Context, iv: ByteArray?): Cipher {
        val s = Cipher.getInstance("AES/GCM/NoPadding")
        fun siap() =
            if (iv == null) s.init(Cipher.ENCRYPT_MODE, kunci())
            else s.init(Cipher.DECRYPT_MODE, kunci(), GCMParameterSpec(128, iv))
        try {
            siap()
        } catch (e: Exception) {
            if (e !is KeyPermanentlyInvalidatedException && e !is UnrecoverableKeyException) throw e
            lupakan(c)
            if (iv != null) throw Gagal("Sidik jari di HP ini berubah. Buka dengan sandi dulu.")
            siap()
        }
        return s
    }

    private var batal: CancellationSignal? = null

    private fun tanya(
        a: Activity,
        judul: String,
        tolak: String,
        s: Cipher,
        hasil: (Result<Cipher>) -> Unit,
    ) {
        batal?.cancel()
        val sinyal = CancellationSignal().also { batal = it }
        BiometricPrompt.Builder(a)
            .setTitle(judul)
            .setNegativeButton(tolak, a.mainExecutor) { _, _ -> hasil(Result.failure(Gagal(""))) }
            .apply {
                if (Build.VERSION.SDK_INT >= 29) setConfirmationRequired(false)
                if (Build.VERSION.SDK_INT >= 30)
                    setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            }
            .build()
            .authenticate(
                BiometricPrompt.CryptoObject(s),
                sinyal,
                a.mainExecutor,
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(
                        r: BiometricPrompt.AuthenticationResult
                    ) = hasil(Result.success(r.cryptoObject!!.cipher!!))

                    override fun onAuthenticationError(kode: Int, pesan: CharSequence?) =
                        hasil(
                            Result.failure(
                                Gagal(
                                    if (
                                        kode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED ||
                                            kode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED
                                    )
                                        ""
                                    else pesan?.toString().orEmpty()
                                )
                            )
                        )
                },
            )
    }

    fun simpan(a: Activity, nama: String, sandi: String, hasil: (Result<String>) -> Unit) {
        val s =
            try {
                sandiaan(a, null)
            } catch (e: Exception) {
                return hasil(Result.failure(e))
            }
        tanya(a, "Simpan sandi kunci", "Batal", s) { r ->
            hasil(
                r.mapCatching {
                    val acak = it.doFinal(sandi.toByteArray())
                    Simpan.sidik(a)
                        .edit()
                        .putString(
                            nama,
                            Base64.encodeToString(it.iv, Base64.NO_WRAP) +
                                "." +
                                Base64.encodeToString(acak, Base64.NO_WRAP),
                        )
                        .commit()
                    ""
                }
            )
        }
    }

    fun buka(a: Activity, nama: String, hasil: (Result<String>) -> Unit) {
        val (iv, acak) =
            Simpan.sidik(a).getString(nama, null)?.split(".")?.map {
                Base64.decode(it, Base64.NO_WRAP)
            } ?: return hasil(Result.failure(Gagal("")))
        val s =
            try {
                sandiaan(a, iv)
            } catch (e: Exception) {
                return hasil(Result.failure(e))
            }
        tanya(a, "Buka catatan terkunci", "Pakai sandi", s) { r ->
            hasil(r.mapCatching { String(it.doFinal(acak)) })
        }
    }
}

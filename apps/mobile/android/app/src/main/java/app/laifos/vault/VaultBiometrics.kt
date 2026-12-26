package app.laifos.vault

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

@CapacitorPlugin(name = "VaultBiometrics")
class VaultBiometrics : Plugin() {
    private val strong = BiometricManager.Authenticators.BIOMETRIC_STRONG
    private val storage get() = context.getSharedPreferences("vault-biometrics", 0)
    private val store get() = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    private fun alias(call: PluginCall) = "vault.bio." + requireNotNull(call.getString("id"))
    private fun available() = BiometricManager.from(context).canAuthenticate(strong) == BiometricManager.BIOMETRIC_SUCCESS
    private val flags = Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING
    private var active: BiometricPrompt? = null

    @PluginMethod
    fun status(call: PluginCall) {
        runCatching {
            val id = alias(call)
            call.resolve(JSObject().put("supported", available()).put("enabled", storage.contains(id) && store.containsAlias(id))
                .put("automatic", storage.getBoolean("$id.auto", false)))
        }.onFailure { call.reject("Biometría no disponible.") }
    }

    @PluginMethod
    fun setAutomatic(call: PluginCall) {
        val id = alias(call)
        storage.edit().putBoolean("$id.auto", call.getBoolean("enabled", false) == true).apply()
        call.resolve()
    }

    @PluginMethod
    fun remove(call: PluginCall) {
        runCatching {
            val id = alias(call)
            store.deleteEntry(id)
            storage.edit().remove(id).remove("$id.auto").apply()
            call.resolve()
        }.onFailure { call.reject("No se pudo desactivar la biometría.") }
    }

    private fun generate(id: String): SecretKey {
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(id, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setUserAuthenticationRequired(true).build())
        return generator.generateKey()
    }

    @PluginMethod
    fun authenticate(call: PluginCall) {
        activity.runOnUiThread {
            if (active != null || !available()) {
                call.reject("Usa tu contraseña para continuar.")
                return@runOnUiThread
            }
            runCatching {
                val id = alias(call)
                val key = call.getString("key")
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                val encrypted = if (key != null) {
                    cipher.init(Cipher.ENCRYPT_MODE, generate(id))
                    null
                } else {
                    val bytes = Base64.decode(requireNotNull(storage.getString(id, null)), flags)
                    cipher.init(Cipher.DECRYPT_MODE, store.getKey(id, null), GCMParameterSpec(128, bytes, 0, 12))
                    bytes.copyOfRange(12, bytes.size)
                }
                val callback = object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationError(code: Int, message: CharSequence) {
                        active = null
                        call.reject("Usa tu contraseña o vuelve a intentarlo.")
                    }
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                        active = null
                        runCatching {
                            val verified = requireNotNull(result.cryptoObject?.cipher)
                            verified.updateAAD(id.toByteArray())
                            if (encrypted == null) {
                                val plain = Base64.decode(requireNotNull(key), flags)
                                val data = try { verified.iv + verified.doFinal(plain) } finally { plain.fill(0) }
                                check(storage.edit().putString(id, Base64.encodeToString(data, flags)).commit())
                                call.resolve()
                            } else {
                                val plain = verified.doFinal(encrypted)
                                try { call.resolve(JSObject().put("key", Base64.encodeToString(plain, flags))) }
                                finally { plain.fill(0) }
                            }
                        }.onFailure { call.reject("Usa tu contraseña para continuar.") }
                    }
                }
                val info = BiometricPrompt.PromptInfo.Builder().setTitle("LaifOS")
                    .setSubtitle(if (key == null) "Desbloquear bóveda" else "Activar acceso biométrico")
                    .setAllowedAuthenticators(strong).setNegativeButtonText("Cancelar").build()
                active = BiometricPrompt(activity, ContextCompat.getMainExecutor(context), callback)
                active?.authenticate(info, BiometricPrompt.CryptoObject(cipher))
            }.onFailure {
                active = null
                call.reject("Reconfigura la biometría desde Ajustes.")
            }
        }
    }
}

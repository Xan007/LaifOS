package app.laifos.vault

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.OutputStream
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

@CapacitorPlugin(name = "LaifosUpdates")
class UpdatesPlugin : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()
    private val base = BuildConfig.RELEASES
    private val apk get() = File(context.cacheDir, "updates/LaifOS.apk")

    override fun handleOnDestroy() {
        worker.shutdownNow()
        super.handleOnDestroy()
    }

    private fun download(path: String, out: OutputStream, limit: Int) {
        require(base.startsWith("https://github.com/"))
        val connection = URL(base + path).openConnection() as HttpsURLConnection
        connection.connectTimeout = 10000
        connection.readTimeout = 20000
        connection.useCaches = false
        try {
            require(connection.responseCode == 200)
            connection.inputStream.use { input ->
                val buffer = ByteArray(32768)
                var total = 0
                while (true) {
                    val count = input.read(buffer)
                    if (count == -1) break
                    total += count
                    require(total <= limit && !Thread.currentThread().isInterrupted)
                    out.write(buffer, 0, count)
                }
            }
        } finally {
            connection.disconnect()
        }
    }

    private fun latest(): JSONObject {
        val bytes = ByteArrayOutputStream()
        download("/latest/download/latest.json", bytes, 65536)
        return JSONObject(bytes.toString("UTF-8")).getJSONObject("android")
    }

    @PluginMethod
    fun check(call: PluginCall) {
        if (base.isEmpty()) return call.resolve(JSObject())
        worker.execute {
            try {
                if (apk.lastModified() < System.currentTimeMillis() - 86400000L) apk.delete()
                val release = latest()
                val result = JSObject()
                if (release.getInt("code") > BuildConfig.VERSION_CODE) {
                    result.put("version", release.getString("version"))
                }
                call.resolve(result)
            } catch (_: Exception) { call.reject("update_check") }
        }
    }

    @Suppress("DEPRECATION")
    private fun verify(file: File, release: JSONObject) {
        val pm = context.packageManager
        val installed = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
        val candidate = requireNotNull(pm.getPackageArchiveInfo(file.path, PackageManager.GET_SIGNATURES))
        require(candidate.packageName == context.packageName && candidate.versionCode > installed.versionCode)
        require(candidate.versionName == release.getString("version") && candidate.versionCode == release.getInt("code"))
        val signer = requireNotNull(installed.signatures).single()
        require(requireNotNull(candidate.signatures).single() == signer)
    }

    @PluginMethod
    fun install(call: PluginCall) {
        if (base.isEmpty()) return call.reject("unavailable")
        val version = call.getString("version") ?: return call.reject("version")
        if (!Regex("""[0-9]+\.[0-9]+\.[0-9]+""").matches(version)) return call.reject("version")
        if (Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()) {
            activity.runOnUiThread {
                try {
                    activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + context.packageName)))
                    call.resolve(JSObject().put("permission", true))
                } catch (_: Exception) { call.reject("permission") }
            }
            return
        }
        worker.execute {
            val file = apk
            try {
                val release = latest()
                require(release.getString("version") == version)
                file.parentFile?.mkdirs()
                file.outputStream().use { download("/download/v$version/LaifOS-Android.apk", it, 100 * 1024 * 1024) }
                val digest = MessageDigest.getInstance("SHA-256")
                file.inputStream().use { stream ->
                    val buffer = ByteArray(32768)
                    while (true) {
                        val count = stream.read(buffer)
                        if (count == -1) break
                        digest.update(buffer, 0, count)
                    }
                }
                require(digest.digest().joinToString("") { "%02x".format(it) } == release.getString("sha256"))
                verify(file, release)
                val uri = FileProvider.getUriForFile(context, context.packageName + ".fileprovider", file)
                activity.runOnUiThread {
                    try {
                        activity.startActivity(Intent(Intent.ACTION_VIEW)
                            .setDataAndType(uri, "application/vnd.android.package-archive")
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                        call.resolve()
                    } catch (_: Exception) { call.reject("installer") }
                }
            } catch (_: Exception) {
                file.delete()
                call.reject("update_failed")
            }
        }
    }
}

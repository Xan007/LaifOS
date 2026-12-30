package app.laifos.vault

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.OutputStream
import java.net.URL
import java.security.MessageDigest
import java.security.Signature
import java.security.cert.CertificateFactory
import java.util.concurrent.Executors
import java.util.zip.ZipInputStream
import javax.net.ssl.HttpsURLConnection

@CapacitorPlugin(name = "LaifosUpdates")
class UpdatesPlugin : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()
    private val base = BuildConfig.RELEASES
    private val apk get() = File(context.cacheDir, "updates/LaifOS.apk")
    private val otaRoot get() = File(context.filesDir, "web-ota")
    private val otaPrefs get() = context.getSharedPreferences(OTA_PREFS, Context.MODE_PRIVATE)

    override fun handleOnDestroy() {
        worker.shutdownNow()
        super.handleOnDestroy()
    }

    private fun download(path: String, out: OutputStream, limit: Int): Int {
        require(base.startsWith("https://github.com/"))
        val connection = URL(base + path).openConnection() as HttpsURLConnection
        connection.connectTimeout = 10000
        connection.readTimeout = 30000
        connection.useCaches = false
        try {
            val code = connection.responseCode
            if (code == 404) return 404
            require(code == 200)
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
            return 200
        } finally {
            connection.disconnect()
        }
    }

    private fun latestNative(): JSONObject {
        val bytes = ByteArrayOutputStream()
        require(download("/latest/download/latest.json", bytes, 65536) == 200)
        return JSONObject(bytes.toString("UTF-8")).getJSONObject("android")
    }

    private fun latestWebOta(): JSONObject? {
        val bytes = ByteArrayOutputStream()
        val status = download("/download/web-ota/web-latest.json", bytes, 65536)
        if (status == 404) return null
        require(status == 200)
        val manifest = JSONObject(bytes.toString("UTF-8"))
        val version = manifest.optString("version", "")
        val url = manifest.optString("url", "")
        val sha = manifest.optString("sha256", "")
        require(isWebOtaVersion(version))
        require(url == "$base/download/web-ota/LaifOS-Web.zip")
        require(Regex("^[0-9a-f]{64}$").matches(sha.lowercase()))
        return manifest
    }

    private fun compatible(manifest: JSONObject): Boolean {
        val min = manifest.optString("min_native", "")
        val max = manifest.optString("max_native", min)
        return nativeSatisfiesMin(BuildConfig.VERSION_NAME, min) && nativeSatisfiesMin(max, BuildConfig.VERSION_NAME)
    }

    private fun activeWebOtaVersion(): String? {
        if (otaPrefs.getInt("native_code", -1) != BuildConfig.VERSION_CODE) return null
        val ver = otaPrefs.getString("version", null) ?: return null
        val path = otaPrefs.getString("path", null) ?: return null
        return if (File(path, "index.html").isFile) ver else null
    }

    @PluginMethod
    fun check(call: PluginCall) {
        if (base.isEmpty()) return call.resolve(JSObject())
        worker.execute {
            try {
                if (apk.lastModified() < System.currentTimeMillis() - 86400000L) apk.delete()
                val result = JSObject()
                val nativeRelease = try { latestNative() } catch (_: Exception) { null }
                if (nativeRelease != null && nativeRelease.getInt("code") > BuildConfig.VERSION_CODE) {
                    result.put("version", nativeRelease.getString("version"))
                    return@execute call.resolve(result)
                }
                val web = latestWebOta()
                if (web != null && compatible(web)) {
                    val candidate = web.getString("version")
                    val current = activeWebOtaVersion()
                    if (current == null || candidate > current) {
                        result.put("version", candidate)
                    }
                }
                require(nativeRelease != null || result.has("version"))
                call.resolve(result)
            } catch (_: Exception) { call.reject("update_check") }
        }
    }

    @Suppress("DEPRECATION")
    private fun installedSignerCert() =
        CertificateFactory.getInstance("X.509").generateCertificate(
            ByteArrayInputStream(
                requireNotNull(
                    context.packageManager
                        .getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
                        .signatures
                ).single().toByteArray()
            )
        )

    @Suppress("DEPRECATION")
    private fun verifyApk(file: File, release: JSONObject) {
        val pm = context.packageManager
        val installed = pm.getPackageInfo(context.packageName, PackageManager.GET_SIGNATURES)
        val candidate = requireNotNull(pm.getPackageArchiveInfo(file.path, PackageManager.GET_SIGNATURES))
        require(candidate.packageName == context.packageName && candidate.versionCode > installed.versionCode)
        require(candidate.versionName == release.getString("version") && candidate.versionCode == release.getInt("code"))
        val signer = requireNotNull(installed.signatures).single()
        require(requireNotNull(candidate.signatures).single() == signer)
    }

    private fun installWebOta(call: PluginCall, version: String) {
        if (!isWebOtaVersion(version)) return call.reject("version")
        worker.execute {
            val tmpDir = File(otaRoot, "$version.tmp")
            val finalDir = File(otaRoot, version)
            try {
                val manifest = requireNotNull(latestWebOta())
                require(manifest.getString("version") == version)
                require(compatible(manifest))
                val previous = activeWebOtaVersion()
                require(previous == null || version > previous)
                val zipOut = ByteArrayOutputStream()
                require(download("/download/web-ota/LaifOS-Web.zip", zipOut, MAX_WEB_OTA_BYTES) == 200)
                val zipBytes = zipOut.toByteArray()

                val digest = MessageDigest.getInstance("SHA-256").digest(zipBytes)
                    .joinToString("") { "%02x".format(it) }
                require(digest == manifest.getString("sha256").lowercase())

                val sigBytes = Base64.decode(manifest.getString("android_sig"), Base64.DEFAULT)
                val verifier = Signature.getInstance("SHA256withRSA")
                verifier.initVerify(installedSignerCert().publicKey)
                verifier.update(zipBytes)
                require(verifier.verify(sigBytes))

                tmpDir.deleteRecursively()
                finalDir.deleteRecursively()
                require(tmpDir.mkdirs())
                val buffer = ByteArray(16384)
                val canonicalTmp = tmpDir.canonicalPath + File.separator
                var unpacked = 0
                ZipInputStream(ByteArrayInputStream(zipBytes)).use { zis ->
                    while (true) {
                        val entry = zis.nextEntry ?: break
                        val cleanName = entry.name.replace('\\', '/').trimStart('/')
                        if (cleanName.isEmpty() || entry.isDirectory) continue
                        require(!cleanName.contains("..") && !cleanName.startsWith("/"))
                        val outFile = File(tmpDir, cleanName)
                        require(outFile.canonicalPath.startsWith(canonicalTmp))
                        outFile.parentFile?.mkdirs()
                        outFile.outputStream().use { out ->
                            val buf = buffer
                            while (true) {
                                val n = zis.read(buf)
                                if (n == -1) break
                                unpacked += n
                                require(unpacked <= MAX_WEB_OTA_BYTES * 2)
                                out.write(buf, 0, n)
                            }
                        }
                    }
                }
                require(File(tmpDir, "index.html").isFile)
                require(tmpDir.renameTo(finalDir))

                otaPrefs.edit()
                    .putString("version", version)
                    .putInt("native_code", BuildConfig.VERSION_CODE)
                    .putString("path", finalDir.absolutePath)
                    .apply()

                otaRoot.listFiles()?.forEach { child ->
                    if (child.isDirectory && child != finalDir && child.name != previous) child.deleteRecursively()
                }

                activity.runOnUiThread {
                    try {
                        bridge.setServerBasePath(finalDir.absolutePath)
                        call.resolve(JSObject().put("applied", true))
                    } catch (_: Exception) {
                        call.reject("update_failed")
                    }
                }
            } catch (_: Exception) {
                tmpDir.deleteRecursively()
                call.reject("update_failed")
            }
        }
    }

    @PluginMethod
    fun install(call: PluginCall) {
        if (base.isEmpty()) return call.reject("unavailable")
        val version = call.getString("version") ?: return call.reject("version")
        if (version.startsWith("web-")) {
            installWebOta(call, version)
            return
        }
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
                val release = latestNative()
                require(release.getString("version") == version)
                file.parentFile?.mkdirs()
                file.outputStream().use { require(download("/download/v$version/LaifOS-Android.apk", it, 100 * 1024 * 1024) == 200) }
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
                verifyApk(file, release)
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

    companion object {
        const val OTA_PREFS = "laifos_web_ota"
        private const val MAX_WEB_OTA_BYTES = 25 * 1024 * 1024

        fun isWebOtaVersion(version: String): Boolean =
            Regex("^web-[0-9]{14}$").matches(version)

        fun nativeSatisfiesMin(current: String, minNative: String): Boolean {
            val semver = Regex("""[0-9]+\.[0-9]+\.[0-9]+""")
            if (!semver.matches(current) || !semver.matches(minNative)) return false
            val cur = current.split('.').mapNotNull { it.toIntOrNull() }
            val min = minNative.split('.').mapNotNull { it.toIntOrNull() }
            if (cur.size != 3 || min.size != 3) return false
            for (i in 0..2) {
                if (cur[i] != min[i]) return cur[i] > min[i]
            }
            return true
        }
    }
}

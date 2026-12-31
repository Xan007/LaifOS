package app.laifos.vault

import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.util.Locale
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Synthesizes local Android TextToSpeech directly to a temporary WAV file and
 * returns base64 bytes so the WebView can play it through Web Audio GainNode
 * (enabling real volume boost above 100%).
 */
@CapacitorPlugin(name = "LaifosLocalTts")
class LocalTtsPlugin : Plugin() {
    @Volatile private var tts: TextToSpeech? = null
    @Volatile private var ready = false
    private val initLock = Any()

    private fun ensureTts(): TextToSpeech? {
        if (ready && tts != null) return tts
        synchronized(initLock) {
            if (ready && tts != null) return tts
            val latch = CountDownLatch(1)
            var ok = false
            val instance = TextToSpeech(context.applicationContext) { status ->
                ok = status == TextToSpeech.SUCCESS
                latch.countDown()
            }
            latch.await(5, TimeUnit.SECONDS)
            if (!ok) {
                try { instance.shutdown() } catch (_: Throwable) {}
                return null
            }
            tts = instance
            ready = true
            return instance
        }
    }

    private fun selectSpanishVoice(engine: TextToSpeech, preferredUri: String?) {
        val voices = try { engine.voices } catch (_: Throwable) { null }
        if (!preferredUri.isNullOrBlank() && voices != null) {
            val match = voices.firstOrNull { it.name == preferredUri && it.locale.language.equals("es", ignoreCase = true) }
            if (match != null) {
                engine.voice = match
                return
            }
        }
        val candidates = listOf(Locale("es", "CO"), Locale("es", "419"), Locale("es", "MX"), Locale("es", "ES"), Locale("es"))
        for (locale in candidates) {
            val res = engine.setLanguage(locale)
            if (res >= TextToSpeech.LANG_AVAILABLE) return
        }
    }

    @PluginMethod
    fun synthesize(call: PluginCall) {
        val text = call.getString("text")?.trim().orEmpty()
        if (text.isEmpty() || text.length > 600) {
            call.reject("Invalid text")
            return
        }
        val speed = (call.getDouble("speed") ?: 1.0).toFloat().coerceIn(0.75f, 1.5f)
        val voiceUri = call.getString("voiceUri")

        Thread {
            val outFile = File(context.cacheDir, "laifos-tts-${UUID.randomUUID()}.wav")
            try {
                val engine = ensureTts()
                if (engine == null) {
                    call.reject("Android TTS unavailable")
                    return@Thread
                }
                selectSpanishVoice(engine, voiceUri)
                engine.setSpeechRate(speed)

                val utteranceId = UUID.randomUUID().toString()
                val done = CountDownLatch(1)
                var success = false
                engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onDone(id: String?) {
                        if (id == utteranceId) {
                            success = true
                            done.countDown()
                        }
                    }
                    @Deprecated("Deprecated in Java")
                    override fun onError(id: String?) {
                        if (id == utteranceId) done.countDown()
                    }
                    override fun onError(id: String?, errorCode: Int) {
                        if (id == utteranceId) done.countDown()
                    }
                })

                val params = Bundle()
                val queued = engine.synthesizeToFile(text, params, outFile, utteranceId)
                if (queued != TextToSpeech.SUCCESS) {
                    call.reject("TTS synthesis failed to start")
                    return@Thread
                }
                done.await(8, TimeUnit.SECONDS)
                if (!success || !outFile.isFile || outFile.length() < 44L) {
                    call.reject("TTS synthesis timed out or produced empty audio")
                    return@Thread
                }
                val b64 = Base64.encodeToString(outFile.readBytes(), Base64.NO_WRAP)
                val res = JSObject()
                res.put("wavBase64", b64)
                call.resolve(res)
            } catch (e: Throwable) {
                call.reject(e.message ?: "TTS synthesis error")
            } finally {
                try { if (outFile.exists()) outFile.delete() } catch (_: Throwable) {}
            }
        }.start()
    }

    override fun handleOnDestroy() {
        try { tts?.shutdown() } catch (_: Throwable) {}
        tts = null
        ready = false
        super.handleOnDestroy()
    }
}

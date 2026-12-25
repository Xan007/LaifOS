package app.laifos.vault

import android.content.Intent
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "ShareReceiver")
class ShareReceiverPlugin : Plugin() {
    override fun load() {
        instance = this
    }

    override fun handleOnDestroy() {
        if (instance === this) instance = null
    }

    @PluginMethod
    fun consumePendingShare(call: PluginCall) {
        val current = pendingShare
        pendingShare = null
        if (current == null) {
            call.resolve(JSObject().put("hasShare", false))
            return
        }
        val ret = JSObject()
            .put("hasShare", true)
            .put("text", current.text ?: "")
            .put("subject", current.subject ?: "")
        call.resolve(ret)
    }

    private fun emitShare(data: SharedTextPayload) {
        val payload = JSObject()
            .put("text", data.text ?: "")
            .put("subject", data.subject ?: "")
        notifyListeners("shareReceived", payload)
    }

    private data class SharedTextPayload(
        val text: String?,
        val subject: String?,
    )

    companion object {
        @Volatile
        private var pendingShare: SharedTextPayload? = null

        @Volatile
        private var instance: ShareReceiverPlugin? = null

        @JvmStatic
        fun handleIntent(intent: Intent?) {
            if (intent == null) return
            if (intent.action != Intent.ACTION_SEND) return
            val mime = intent.type ?: ""
            if (!mime.startsWith("text/")) return
            val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()
            if (text.isNullOrEmpty()) return
            val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim()
            val payload = SharedTextPayload(text = text, subject = subject)
            pendingShare = payload
            instance?.emitShare(payload)
        }
    }
}

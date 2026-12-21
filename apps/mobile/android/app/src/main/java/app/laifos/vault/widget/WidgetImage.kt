package app.laifos.vault.widget

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64

internal object WidgetImage {
    const val MAX_LENGTH = 65536
    private val png = byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10)

    fun decode(raw: String?): Bitmap? {
        if (raw == null || raw.length !in 44..MAX_LENGTH || raw.length % 4 != 0) return null
        val bytes = try {
            Base64.decode(raw, Base64.NO_WRAP)
        } catch (_: IllegalArgumentException) {
            return null
        }
        if (bytes.size < 33 || !png.indices.all { bytes[it] == png[it] }) return null
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        if (bounds.outMimeType != "image/png" ||
            !WidgetBounds.accepts(bounds.outWidth, bounds.outHeight)) return null
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
    }
}

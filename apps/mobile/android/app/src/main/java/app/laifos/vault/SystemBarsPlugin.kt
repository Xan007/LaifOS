package app.laifos.vault

import android.graphics.Color
import android.os.Build
import android.view.View
import androidx.core.view.WindowCompat
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "LaifosSystemBars")
class SystemBarsPlugin : Plugin() {
    @PluginMethod
    fun applyTheme(call: PluginCall) {
        val light = call.getString("theme") == "light"
        val color = Color.parseColor(if (light) "#f3f1ec" else "#1c1d22")
        activity.runOnUiThread {
            val window = activity.window
            (bridge.webView.parent as? View)?.setBackgroundColor(color)
            if (Build.VERSION.SDK_INT < 35) {
                window.statusBarColor = color
                window.navigationBarColor = if (Build.VERSION.SDK_INT < 26) Color.BLACK else color
            }
            WindowCompat.getInsetsController(window, window.decorView).apply {
                isAppearanceLightStatusBars = light
                isAppearanceLightNavigationBars = light
            }
            call.resolve()
        }
    }
}

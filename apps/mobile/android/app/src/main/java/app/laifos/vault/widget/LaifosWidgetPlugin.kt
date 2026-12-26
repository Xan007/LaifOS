package app.laifos.vault.widget

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "LaifosWidgetBridge")
class LaifosWidgetBridge : Plugin() {
    override fun load() {
        refreshWidgets(context)
    }

    @PluginMethod
    fun updateSnapshot(call: PluginCall) {
        LaifosWidgetStore.save(context, call)
        refreshWidgets(context)
        call.resolve()
    }

    @PluginMethod
    fun updateSession(call: PluginCall) {
        val prefs = LaifosWidgetStore.load(context)
        if (prefs.contains("date")) {
            prefs.edit().putInt("step", LaifosWidgetStore.count(call, "step"))
                .putInt("steps", LaifosWidgetStore.count(call, "steps"))
                .putBoolean("circuit", call.getBoolean("circuit") == true)
                .putLong("updated", System.currentTimeMillis()).apply()
            refreshWidgets(context)
        }
        call.resolve()
    }

    @PluginMethod
    fun clearSnapshot(call: PluginCall) {
        val saved = LaifosWidgetStore.load(context).edit().clear().commit()
        refreshWidgets(context)
        if (saved) call.resolve() else call.reject("Widget storage unavailable")
    }
}

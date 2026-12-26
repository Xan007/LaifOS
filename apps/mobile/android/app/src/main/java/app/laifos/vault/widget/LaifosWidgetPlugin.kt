package app.laifos.vault.widget

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "LaifosWidgetBridge")
class LaifosWidgetBridge : Plugin() {
    @PluginMethod
    fun openNotificationSettings(call: PluginCall) {
        val intent = if (android.os.Build.VERSION.SDK_INT >= 26)
            android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, context.packageName)
        else android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            android.net.Uri.parse("package:${context.packageName}"))
        activity.startActivity(intent)
        call.resolve()
    }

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

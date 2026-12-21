package app.laifos.vault.widget

import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "LaifosWidget")
class LaifosWidgetPlugin : Plugin() {
    @PluginMethod
    fun syncWidget(call: PluginCall) {
        val phrase = call.getString("phrase")?.trim()?.takeIf { it.isNotEmpty() }?.take(140)
        val entityName = call.getString("entityName")?.trim()?.takeIf { it.isNotEmpty() }?.take(40)
        val entityPreview = call.getString("entityPreviewPngBase64")?.takeIf { WidgetImage.decode(it) != null }
        val accentHex = call.getString("accentHex")?.trim()?.takeIf { it.matches(Regex("^#[0-9a-fA-F]{6}$")) }
        val theme = if (call.getString("theme") == "light") "light" else "dark"

        LaifosWidgetStore.save(
            context,
            LaifosWidgetData(
                synced = true,
                phrase = phrase,
                entityName = entityName,
                entityPreviewPngBase64 = entityPreview,
                accentHex = accentHex,
                theme = theme,
            ),
        )
        LaifosWidgetProvider.updateAllWidgets(context)
        call.resolve()
    }

    @PluginMethod
    fun clearWidget(call: PluginCall) {
        LaifosWidgetStore.clear(context)
        LaifosWidgetProvider.updateAllWidgets(context)
        call.resolve()
    }
}

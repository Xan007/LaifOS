package app.laifos.vault.widget

import android.content.Context
import android.content.SharedPreferences
import com.getcapacitor.PluginCall
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object LaifosWidgetStore {
    private val labels = setOf("Empuje", "Tirón", "Pierna", "Piernas", "Pierna y Cuerda", "Movilidad", "Torso", "Cuerpo completo")
    private val hex = Regex("#[a-fA-F0-9]{6}")
    fun today() = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun load(context: Context): SharedPreferences {
        val prefs = context.getSharedPreferences("laifos_home_widget_prefs", Context.MODE_PRIVATE)
        // Remove legacy phrases, names and custom drawings on upgrade.
        if (!prefs.contains("v3")) prefs.edit().clear().putBoolean("v3", true).apply()
        return prefs
    }

    fun save(context: Context, call: PluginCall) {
        val total = count(call, "total")
        val label = call.getString("routine")?.takeIf { it in labels && call.getBoolean("discrete") == false }
        load(context).edit()
            .putString("date", today())
            .putString("morning", call.getString("morning")?.takeIf {
                it in setOf("pending", "in_progress", "completed", "dismissed")
            })
            .putInt("morningEnd", (call.getInt("morningEnd") ?: 13).coerceIn(6, 15))
            .putBoolean("light", call.getString("theme") == "light")
            .putString("primary", call.getString("primaryHex")?.takeIf(hex::matches))
            .putString("accent", call.getString("accentHex")?.takeIf(hex::matches))
            .putBoolean("rest", call.getBoolean("rest") == true)
            .putInt("total", total)
            .putInt("week", count(call, "week"))
            .putInt("streak", count(call, "streak"))
            .putInt("idle", count(call, "idle"))
            .putInt("done", count(call, "done").coerceAtMost(total))
            .putInt("exercises", count(call, "exercises"))
            .putString("routine", label)
            .apply()
    }

    fun count(call: PluginCall, key: String) = (call.getInt(key) ?: 0).coerceIn(0, 999)
}

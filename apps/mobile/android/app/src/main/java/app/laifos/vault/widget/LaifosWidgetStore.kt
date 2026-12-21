package app.laifos.vault.widget

import android.content.Context

data class LaifosWidgetData(
    val synced: Boolean,
    val phrase: String?,
    val entityName: String?,
    val entityPreviewPngBase64: String?,
    val accentHex: String?,
    val theme: String,
)

object LaifosWidgetStore {
    private const val PREFS_NAME = "laifos_home_widget_prefs"
    private const val KEY_VERSION = "consent_version"
    private const val KEY_SYNCED = "synced"
    private const val KEY_PHRASE = "phrase"
    private const val KEY_ENTITY_NAME = "entityName"
    private const val KEY_ENTITY_PNG = "entityPreviewPngBase64"
    private const val KEY_ACCENT_HEX = "accentHex"
    private const val KEY_THEME = "theme"

    fun save(context: Context, data: LaifosWidgetData) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_VERSION, 2)
            .putBoolean(KEY_SYNCED, data.synced)
            .putString(KEY_PHRASE, data.phrase)
            .putString(KEY_ENTITY_NAME, data.entityName)
            .putString(KEY_ENTITY_PNG, data.entityPreviewPngBase64)
            .putString(KEY_ACCENT_HEX, data.accentHex)
            .putString(KEY_THEME, if (data.theme == "light") "light" else "dark")
            .apply()
    }

    fun load(context: Context): LaifosWidgetData {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (prefs.getInt(KEY_VERSION, 0) != 2 && prefs.contains(KEY_SYNCED)) clear(context)
        return LaifosWidgetData(
            synced = prefs.getBoolean(KEY_SYNCED, false),
            phrase = prefs.getString(KEY_PHRASE, null),
            entityName = prefs.getString(KEY_ENTITY_NAME, null),
            entityPreviewPngBase64 = prefs.getString(KEY_ENTITY_PNG, null),
            accentHex = prefs.getString(KEY_ACCENT_HEX, null),
            theme = prefs.getString(KEY_THEME, "dark") ?: "dark",
        )
    }

    fun clear(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .apply()
    }
}

package app.laifos.vault.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.widget.RemoteViews
import app.laifos.vault.MainActivity
import app.laifos.vault.R

class LaifosWidgetProvider : AppWidgetProvider() {
    override fun onDisabled(context: Context) {
        LaifosWidgetStore.clear(context)
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        val data = LaifosWidgetStore.load(context)
        if (appWidgetIds.isNotEmpty()) {
            appWidgetManager.updateAppWidget(appWidgetIds, buildViews(context, data))
        }
    }

    private fun buildViews(context: Context, data: LaifosWidgetData): RemoteViews {
        val isLight = data.theme == "light"
        val views = RemoteViews(context.packageName, R.layout.laifos_widget)

        val bgRes = if (isLight) R.drawable.widget_bg_light else R.drawable.widget_bg_dark
        val btnBgRes = if (isLight) R.drawable.widget_btn_light else R.drawable.widget_btn_dark
        val primaryText = Color.parseColor(if (isLight) "#2c2b28" else "#eae8e4")
        val mutedText = Color.parseColor(if (isLight) "#6b6964" else "#a5a3a0")

        views.setInt(R.id.widget_root, "setBackgroundResource", bgRes)
        views.setInt(R.id.widget_action_button, "setBackgroundResource", btnBgRes)
        views.setTextColor(R.id.widget_entity_name, mutedText)
        views.setTextColor(R.id.widget_phrase, primaryText)
        views.setTextColor(R.id.widget_action_button, primaryText)

        views.setTextViewText(R.id.widget_entity_name, data.entityName ?: "LaifOS")
        views.setTextViewText(
            R.id.widget_phrase,
            data.phrase ?: "Toca para abrir LaifOS",
        )

        val bitmap = WidgetImage.decode(data.entityPreviewPngBase64)
        if (bitmap != null) {
            views.setImageViewBitmap(R.id.widget_entity_icon, bitmap)
        } else {
            views.setImageViewResource(R.id.widget_entity_icon, R.drawable.ic_laifos_entity_placeholder)
        }

        views.setOnClickPendingIntent(
            R.id.widget_root,
            actionPendingIntent(context, 1001, "laifos://open?action=gentle-return"),
        )
        views.setOnClickPendingIntent(
            R.id.widget_action_button,
            actionPendingIntent(context, 1002, "laifos://open?action=ugly-entry"),
        )
        return views
    }

    private fun actionPendingIntent(context: Context, requestCode: Int, deepLink: String): PendingIntent {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(deepLink), context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    companion object {
        fun updateAllWidgets(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, LaifosWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            if (ids.isEmpty()) return
            val provider = LaifosWidgetProvider()
            provider.onUpdate(context, manager, ids)
        }
    }
}

package app.laifos.vault.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.RemoteViews
import app.laifos.vault.MainActivity
import app.laifos.vault.R
import kotlin.math.min

class LaifosCompanionWidget : SceneProvider(false)
class LaifosTrainingWidget : SceneProvider(true)

open class SceneProvider(private val training: Boolean) : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action in listOf(Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_DATE_CHANGED))
            updateAll(context)
    }

    fun updateAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        onUpdate(context, manager, manager.getAppWidgetIds(ComponentName(context, javaClass)))
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        onUpdate(context, manager, intArrayOf(id))
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        if (ids.isEmpty()) return
        val state = WidgetScene(LaifosWidgetStore.load(context), training)
        val renderer = WidgetCanvas(context, state)
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse("laifos://open?tab=${state.target}"), context, MainActivity::class.java)
        val metrics = context.resources.displayMetrics
        for (id in ids) {
            val options = manager.getAppWidgetOptions(id)
            val portrait = metrics.heightPixels >= metrics.widthPixels
            val widthKey = if (portrait) AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH else AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
            val heightKey = if (portrait) AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
            val w = options.getInt(widthKey, 144).coerceIn(80, 640)
            val h = options.getInt(heightKey, 144).coerceIn(80, 480)
            val density = min(metrics.density, 1000f/maxOf(w,h))
            val views = RemoteViews(context.packageName, R.layout.widget_scene)
            val radius = context.resources.getDimension(R.dimen.scene_radius)*density/metrics.density
            views.setImageViewBitmap(R.id.scene, renderer.render((w*density).toInt(),(h*density).toInt(),radius))
            views.setContentDescription(R.id.scene, "${state.title}, ${state.chip}")
            views.setOnClickPendingIntent(R.id.scene, PendingIntent.getActivity(context, id, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            manager.updateAppWidget(id, views)
        }
    }
}

fun refreshWidgets(context: Context) {
    LaifosWidgetProvider.updateAllWidgets(context)
    LaifosCompanionWidget().updateAll(context)
    LaifosTrainingWidget().updateAll(context)
}

package app.laifos.vault

import android.content.Intent
import androidx.core.content.ContextCompat
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Capacitor bridge to start, update, and stop [WorkoutForegroundService]
 * while a workout timer or rest countdown is running.
 */
@CapacitorPlugin(name = "LaifosWorkoutForeground")
class WorkoutForegroundPlugin : Plugin() {
    @PluginMethod
    fun start(call: PluginCall) {
        sendServiceIntent(
            action = WorkoutForegroundService.ACTION_START,
            title = call.getString("title"),
            phase = call.getString("phase"),
            startForeground = true,
        )
        call.resolve()
    }

    @PluginMethod
    fun update(call: PluginCall) {
        sendServiceIntent(
            action = WorkoutForegroundService.ACTION_UPDATE,
            title = call.getString("title"),
            phase = call.getString("phase"),
            startForeground = false,
        )
        call.resolve()
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        try {
            val intent = Intent(context, WorkoutForegroundService::class.java).apply {
                action = WorkoutForegroundService.ACTION_STOP
            }
            context.startService(intent)
        } catch (_: Throwable) {
            try {
                context.stopService(Intent(context, WorkoutForegroundService::class.java))
            } catch (_: Throwable) {
                // Ignore stop failures when service is not running.
            }
        }
        call.resolve()
    }

    private fun sendServiceIntent(action: String, title: String?, phase: String?, startForeground: Boolean) {
        try {
            val intent = Intent(context, WorkoutForegroundService::class.java).apply {
                this.action = action
                if (title != null) putExtra(WorkoutForegroundService.EXTRA_TITLE, title)
                if (phase != null) putExtra(WorkoutForegroundService.EXTRA_PHASE, phase)
            }
            if (startForeground) {
                ContextCompat.startForegroundService(context, intent)
            } else {
                context.startService(intent)
            }
        } catch (_: Throwable) {
            // Never block workout audio if background service restrictions reject launch.
        }
    }
}

package app.laifos.vault.widget

import android.content.SharedPreferences
import java.util.Calendar
import app.laifos.vault.BuildConfig
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

internal fun morningCue(date: String): String {
    val parser = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }
    val ordinal = (parser.parse(date)!!.time / 86400000L).toInt()
    val cues = BuildConfig.MORNING_CUES
    return cues[Math.floorMod(ordinal + 3, cues.size)]
}

internal class WidgetScene(p: SharedPreferences, val training: Boolean,
    hour: Int = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)) {
    private val fresh = p.getString("date", "") == LaifosWidgetStore.today()
    private val morning = p.getString("morning", null)?.let { if (fresh) it else "pending" }
    private val rest = fresh && p.getBoolean("rest", false)
    val total = if (fresh) p.getInt("total", 0) else 0
    val done = if (fresh) p.getInt("done", 0) else 0
    private val steps = p.getInt("steps", 0)
    private val live = steps > 0 && System.currentTimeMillis() - p.getLong("updated", 0) in 0..21600000L
    private val step = p.getInt("step", 1).coerceIn(1, maxOf(1, steps))
    private val unit = if (p.getBoolean("circuit", false)) "Vuelta" else "Serie"
    private val routine = if (fresh) p.getString("routine", null) else null
    private val invite = !live && !training && hour in 5 until p.getInt("morningEnd", 13) &&
        (morning == "pending" || morning == "in_progress")
    val pose = when {
        invite -> "morning"
        live -> "workout_live"
        training -> if (rest) "rest" else "workout_live"
        hour >= 22 || hour < 5 -> "night"
        rest -> "rest"
        fresh && p.getInt("idle", 0) >= 3 -> "gentle_return"
        fresh && p.getInt("streak", 0) >= 3 && hour < 16 -> "rhythm"
        total > 0 && done == total -> "done"
        total > 0 && hour >= 9 -> "pending"
        else -> "morning"
    }
    val title = when {
        invite -> if (morning == "in_progress") "¿Seguimos?" else morningCue(LaifosWidgetStore.today())
        live -> "$unit $step de $steps"
        training -> if (rest) "Día suave" else routine ?: "Entreno"
        pose == "night" -> "A descansar"
        pose == "rest" -> "Hoy descansas"
        pose == "pending" -> "${total - done} por hoy"
        pose == "done" -> "Día cumplido"
        pose == "rhythm" -> "Buen ritmo"
        pose == "gentle_return" -> "Aquí seguimos"
        else -> "Nuevo día"
    }
    val chip = when {
        invite -> if (morning == "in_progress") "Seguir" else "Hoy"
        training && live -> "En curso"
        training -> if (rest) "Abrir" else "▶ Empezar"
        live -> "$step/$steps"
        total > 0 -> "$done/$total"
        else -> "Hoy"
    }
    val target = when {
        invite -> "morning"
        live -> "active-workout"
        training -> "entreno"
        pose == "pending" || pose == "done" -> "arboles"
        else -> "hoy"
    }
    val dark = pose == "night" || !p.getBoolean("light", false)
    val primary = if (pose == "night") "#242749" else p.getString("primary", null) ?: "#423f61"
    val accent = p.getString("accent", null) ?: "#bba5ed"
    val week = p.getInt("week", 0)
}

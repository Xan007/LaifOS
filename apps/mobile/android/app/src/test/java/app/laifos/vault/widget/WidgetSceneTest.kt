package app.laifos.vault.widget

import android.content.SharedPreferences
import java.lang.reflect.Proxy
import org.junit.Assert.assertEquals
import org.junit.Test

class WidgetSceneTest {
    private fun scene(vararg entries: Pair<String, Any>): WidgetScene {
        val values = mapOf(*entries)
        val type = SharedPreferences::class.java
        val preferences = Proxy.newProxyInstance(type.classLoader, arrayOf(type)) { _, _, args ->
            values[args[0]] ?: args[1]
        } as SharedPreferences
        return WidgetScene(preferences, true)
    }

    @Test fun staleRoutineIsHidden() {
        val stale = scene("date" to "old", "routine" to "Empuje", "rest" to true)
        assertEquals("Entreno", stale.title)
        assertEquals("entreno", stale.target)
        assertEquals("Empuje", scene("date" to LaifosWidgetStore.today(), "routine" to "Empuje").title)
    }

    @Test fun activeSessionOverridesRestAndClampsProgress() {
        val live = scene("date" to LaifosWidgetStore.today(), "rest" to true,
            "steps" to 3, "step" to 4, "circuit" to true, "updated" to System.currentTimeMillis())
        assertEquals("Vuelta 3 de 3", live.title)
        assertEquals("active-workout", live.target)
        assertEquals("entreno", scene("steps" to 3, "updated" to 0L).target)
    }
}

package app.laifos.vault.widget

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetBoundsTest {
    @Test fun boundsBeforeAllocation() {
        assertTrue(WidgetBounds.accepts(128, 128))
        assertFalse(WidgetBounds.accepts(0, 32))
        assertFalse(WidgetBounds.accepts(128, 129))
        assertFalse(WidgetBounds.accepts(Int.MAX_VALUE, 1))
    }
}

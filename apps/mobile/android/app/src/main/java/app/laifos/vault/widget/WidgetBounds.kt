package app.laifos.vault.widget

internal object WidgetBounds {
    fun accepts(width: Int, height: Int) = width in 1..128 && height in 1..128
}

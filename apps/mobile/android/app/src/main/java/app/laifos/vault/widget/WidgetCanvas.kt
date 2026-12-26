package app.laifos.vault.widget

import android.content.Context
import android.graphics.*
import androidx.core.graphics.PathParser
import app.laifos.vault.R
import org.json.JSONObject
import kotlin.math.min

internal class WidgetCanvas(context: Context, private val state: WidgetScene) {
    private val art = context.resources.openRawResource(R.raw.widget_art).bufferedReader().use { JSONObject(it.readText()) }
    private val ink = Color.parseColor("#292833")
    private val cream = Color.parseColor("#fff6df")
    private val accent = Color.parseColor(state.accent)
    private val colors = mapOf("ink" to ink, "cream" to cream, "accent" to accent,
        "rose" to Color.parseColor("#f7aa93"), "sun" to Color.parseColor("#ffda80"),
        "leaf" to Color.parseColor("#96dba3"))
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        strokeJoin = Paint.Join.ROUND
        strokeCap = Paint.Cap.ROUND
        typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        textAlign = Paint.Align.CENTER
    }

    private fun Canvas.paths(key: String) {
        val group = art.getJSONArray(key)
        for (i in 0 until group.length()) {
            val line = group.optJSONArray(i)
            if (line == null) {
                paths(group.getString(i))
                continue
            }
            val path = PathParser.createPathFromPathData(line.getString(0))
            colors[line.getString(1)]?.let {
                paint.style = Paint.Style.FILL
                paint.color = it
                drawPath(path, paint)
            }
            if (line.getInt(2) > 0) {
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = line.getInt(2).toFloat()
                paint.color = colors.getValue(line.optString(3, "ink"))
                drawPath(path, paint)
            }
        }
    }

    fun render(width: Int, height: Int, radius: Float): Bitmap {
        val wide = width >= height * 1.55
        val w = if (wide) 304f else 144f
        val scale = min(width/w, height/144f)
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        with(Canvas(bitmap)) {
            paint.shader = LinearGradient(0f, 0f, width.toFloat(), height.toFloat(),
                Color.parseColor(state.primary), accent, Shader.TileMode.CLAMP)
            drawRoundRect(0f, 0f, width.toFloat(), height.toFloat(), radius, radius, paint)
            paint.shader = null
            clipPath(Path().apply { addRoundRect(RectF(0f,0f,width.toFloat(),height.toFloat()), radius,radius, Path.Direction.CW) })
            translate((width-w*scale)/2, height-144f*scale)
            scale(scale, scale)
            save()
            if (wide && state.training) translate(160f,0f)
            paint.color = if (state.pose == "morning") 0x55ffdb80 else 0x26ffffff
            drawCircle(70f, 88f, 83f, paint)
            paths("body")
            paths(state.pose)
            restore()
            paint.style = Paint.Style.FILL
            val x = if (!wide) 72f else if (state.training) 84f else 224f
            val y = if (wide) 55f else 122f
            paint.color = if (state.dark) ink else cream
            if (!wide) drawRoundRect(6f,106f,138f,138f,16f,16f,paint)
            else drawRoundRect(x-76,29f,x+76,79f,25f,25f,paint)
            paint.color = if (state.dark) cream else ink
            paint.textSize = if (wide) 20f else 16f
            paint.textSize *= min(1f, (if (wide) 140f else 118f)/paint.measureText(state.title))
            drawText(state.title,x,y-(paint.ascent()+paint.descent())/2,paint)
            val cx = if (wide) x else if (state.training) 53f else 34f
            val cy = if (wide) 100f else 20f
            val half = if (state.training) 45f else 26f
            paint.color = cream
            drawRoundRect(cx-half,cy-12,cx+half,cy+12,12f,12f,paint)
            paint.textSize = 12f
            paint.color = ink
            paint.textSize *= min(1f, (half*2-6)/paint.measureText(state.chip))
            drawText(state.chip,cx,cy+4,paint)
            if (wide && state.training) {
                if (state.pose == "rest" && !state.dark) paint.color = cream
                paint.textSize = 10f
                for (i in 0..3) {
                    val center = 198f+i*22
                    val n = (state.week shr (i*2)) and 3
                    drawRoundRect(center-6,124f-n*6,center+6,127f,3f,3f,paint)
                    drawText("ETPC"[i].toString(),center,139f,paint)
                }
            } else if (wide && state.total > 0) {
                val n = min(10,state.total)
                repeat(n) {
                    paint.color = if (it < state.done) cream else ink
                    drawCircle(x+(it-(n-1)/2f)*11,125f,3.5f,paint)
                }
            }
        }
        return bitmap
    }
}

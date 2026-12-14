package gyo.plugins.system_bars

import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.PixelFormat
import android.graphics.drawable.Drawable
import android.view.View
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/**
 * What the window shows behind the system bars. From Android 15 on the bars are
 * transparent, and the shell keeps its content clear of them: what is left is
 * the background of the window, which is the theme's own until the page gives
 * its colors. [view] is where the covered area is read, each time it is drawn.
 */
internal class BarsBackground(private val view: View, private val beneath: Drawable?) : Drawable() {

    /** The color over and beside the content, behind the status bar; null while the page gave none. */
    var statusBar: Int? = null

    /** The color under the content, behind the navigation bar; null while the page gave none. */
    var navigationBar: Int? = null

    override fun draw(canvas: Canvas) {
        val area = bounds
        beneath?.let {
            it.bounds = area
            it.draw(canvas)
        }
        val covered = ViewCompat.getRootWindowInsets(view)
            ?.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            ?: return
        navigationBar?.let { color ->
            fill(canvas, area.left, area.bottom - covered.bottom, area.right, area.bottom, color)
        }
        statusBar?.let { color ->
            fill(canvas, area.left, area.top, area.right, area.top + covered.top, color)
            fill(canvas, area.left, area.top, area.left + covered.left, area.bottom, color)
            fill(canvas, area.right - covered.right, area.top, area.right, area.bottom, color)
        }
    }

    private fun fill(canvas: Canvas, left: Int, top: Int, right: Int, bottom: Int, color: Int) {
        if (left >= right || top >= bottom) return
        val saved = canvas.save()
        canvas.clipRect(left, top, right, bottom)
        canvas.drawColor(color)
        canvas.restoreToCount(saved)
    }

    override fun setAlpha(alpha: Int) = Unit

    override fun setColorFilter(colorFilter: ColorFilter?) = Unit

    @Deprecated("Deprecated in Java")
    override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
}

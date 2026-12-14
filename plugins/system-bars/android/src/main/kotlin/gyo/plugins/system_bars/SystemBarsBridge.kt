package gyo.plugins.system_bars

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.util.Log
import android.view.Window
import androidx.core.view.WindowCompat
import gyo.plugins.bridge.BridgeHandler
import org.json.JSONObject

/**
 * The system bars in the colors of the page, so that they belong to its theme
 * and not to the shell's.
 *
 * method "set_colors":
 *   data     { statusBar?: String, navigationBar?: String }, each "#rgb", "#rrggbb" or
 *            "#rrggbbaa"; a bar that is left out stays as it is
 *   returns  true once they are painted; false when the shell gave no window to
 *            paint in, and when a color is none of these
 *
 * The icons of a bar, the clock, the battery and the buttons of the navigation,
 * are dark on a light color and light on a dark one. Until Android 14 the window
 * paints the bars itself; from Android 15 on they are transparent, and
 * [BarsBackground] paints the window behind them.
 */
class SystemBarsBridge(private val context: Context) : BridgeHandler {

    companion object {
        private const val TAG = "Gyo-SystemBars"
    }

    override fun handle(method: String, data: JSONObject): Any? {
        return when (method) {
            "set_colors" -> setColors(data)
            else -> {
                Log.w(TAG, "Unknown method: $method")
                null
            }
        }
    }

    private fun setColors(data: JSONObject): Boolean {
        var status: Int? = null
        var navigation: Int? = null
        if (data.has("statusBar")) {
            status = BarColor.parse(data.optString("statusBar")) ?: return notAColor("statusBar")
        }
        if (data.has("navigationBar")) {
            navigation = BarColor.parse(data.optString("navigationBar")) ?: return notAColor("navigationBar")
        }
        val activity = activityOf(context) ?: run {
            Log.w(TAG, "set_colors: the shell gave no window to paint in")
            return false
        }
        // A window is touched on the main thread only; handle() is called off it.
        activity.runOnUiThread { paint(activity.window, status, navigation) }
        return true
    }

    @Suppress("DEPRECATION") // The two colors paint the bars until Android 14; from 15 on Android ignores them.
    private fun paint(window: Window, status: Int?, navigation: Int?) {
        val decor = window.decorView
        val icons = WindowCompat.getInsetsController(window, decor)
        if (status != null) {
            window.statusBarColor = status
            icons.isAppearanceLightStatusBars = BarColor.isLight(status)
        }
        if (navigation != null) {
            window.navigationBarColor = navigation
            icons.isAppearanceLightNavigationBars = BarColor.isLight(navigation)
        }
        val background = decor.background as? BarsBackground
            ?: BarsBackground(decor, decor.background).also { window.setBackgroundDrawable(it) }
        if (status != null) background.statusBar = status
        if (navigation != null) background.navigationBar = navigation
        background.invalidateSelf()
    }

    private fun notAColor(bar: String): Boolean {
        Log.w(TAG, "set_colors: not a color in $bar")
        return false
    }

    private fun activityOf(context: Context): Activity? {
        var current: Context = context
        while (current is ContextWrapper) {
            if (current is Activity) return current
            current = current.baseContext
        }
        return null
    }
}

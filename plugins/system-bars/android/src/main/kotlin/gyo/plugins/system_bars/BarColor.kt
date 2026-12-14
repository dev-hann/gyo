package gyo.plugins.system_bars

/**
 * A color as the page gives it, and what reads on it.
 */
internal object BarColor {

    /**
     * The color that `value` names as CSS does, `#rgb`, `#rrggbb` or `#rrggbbaa`, opaque
     * unless the last pair says otherwise; null for anything else.
     */
    fun parse(value: String): Int? {
        if (value.length < 2 || value[0] != '#') return null
        val hex = value.substring(1)
        if (!hex.all { it in '0'..'9' || it.lowercaseChar() in 'a'..'f' }) return null
        return when (hex.length) {
            3 -> argb(
                alpha = 0xFF,
                red = 0x11 * hex.substring(0, 1).toInt(16),
                green = 0x11 * hex.substring(1, 2).toInt(16),
                blue = 0x11 * hex.substring(2, 3).toInt(16)
            )
            6 -> argb(
                alpha = 0xFF,
                red = hex.substring(0, 2).toInt(16),
                green = hex.substring(2, 4).toInt(16),
                blue = hex.substring(4, 6).toInt(16)
            )
            8 -> argb(
                alpha = hex.substring(6, 8).toInt(16),
                red = hex.substring(0, 2).toInt(16),
                green = hex.substring(2, 4).toInt(16),
                blue = hex.substring(4, 6).toInt(16)
            )
            else -> null
        }
    }

    /**
     * Whether dark icons read better on the color than light ones. The luminance is the one
     * WCAG defines; above 0.18 a dark icon has the better contrast, below it a light one.
     */
    fun isLight(color: Int): Boolean {
        fun channel(shift: Int): Double {
            val c = ((color shr shift) and 0xFF) / 255.0
            return if (c <= 0.03928) c / 12.92 else Math.pow((c + 0.055) / 1.055, 2.4)
        }
        val luminance = 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
        return luminance > 0.18
    }

    private fun argb(alpha: Int, red: Int, green: Int, blue: Int): Int =
        (alpha shl 24) or (red shl 16) or (green shl 8) or blue
}

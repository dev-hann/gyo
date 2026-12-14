package gyo.plugins.system_bars

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BarColorTest {

    @Test
    fun aColorIsReadInItsThreeForms() {
        assertEquals(0xFFFFFFFF.toInt(), BarColor.parse("#fff"))
        assertEquals(0xFFFFFFFF.toInt(), BarColor.parse("#ffffff"))
        assertEquals(0xFF1D2026.toInt(), BarColor.parse("#1d2026"))
        assertEquals(0xFF1D2026.toInt(), BarColor.parse("#1D2026"))
    }

    @Test
    fun theLastPairIsTheAlphaAsThePageWritesIt() {
        assertEquals(0x801D2026.toInt(), BarColor.parse("#1d202680"))
    }

    @Test
    fun anythingElseIsNoColor() {
        assertNull(BarColor.parse(""))
        assertNull(BarColor.parse("1d2026"))
        assertNull(BarColor.parse("red"))
        assertNull(BarColor.parse("#ff"))
        assertNull(BarColor.parse("#ffff"))
        assertNull(BarColor.parse("#fffffff"))
        assertNull(BarColor.parse("#1d2026ccdd"))
        assertNull(BarColor.parse("#gggggg"))
        assertNull(BarColor.parse("oklch(0.5 0.1 260)"))
    }

    @Test
    fun iconsAreDarkOnAColorThatIsLight() {
        assertTrue(BarColor.isLight(0xFFFFFFFF.toInt()))
        assertTrue(BarColor.isLight(0xFF03A9F4.toInt()))
        assertTrue(BarColor.isLight(0xFF808080.toInt()))
    }

    @Test
    fun iconsAreLightOnAColorThatIsDark() {
        assertFalse(BarColor.isLight(0xFF000000.toInt()))
        assertFalse(BarColor.isLight(0xFF1D2026.toInt()))
        assertFalse(BarColor.isLight(0xFF1976D2.toInt()))
    }
}

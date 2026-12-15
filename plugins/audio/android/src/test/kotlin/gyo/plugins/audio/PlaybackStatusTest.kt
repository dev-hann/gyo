package gyo.plugins.audio

import androidx.media3.common.Player
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PlaybackStatusTest {

    @Test
    fun anEmptyPlayerIsIdleWhateverElseItSays() {
        assertEquals("idle", PlaybackStatus.of(false, Player.STATE_IDLE, false, true))
        assertEquals("idle", PlaybackStatus.of(false, Player.STATE_READY, true, false))
    }

    @Test
    fun aFailedPlayerIsInError() {
        assertEquals("error", PlaybackStatus.of(true, Player.STATE_IDLE, true, true))
    }

    @Test
    fun thePlayerThatWantsToPlayIsLoadingOrPlaying() {
        assertEquals("loading", PlaybackStatus.of(true, Player.STATE_BUFFERING, true, false))
        assertEquals("playing", PlaybackStatus.of(true, Player.STATE_READY, true, false))
    }

    @Test
    fun thePlayerThatDoesNotWantToPlayIsLoadingOrPaused() {
        assertEquals("loading", PlaybackStatus.of(true, Player.STATE_BUFFERING, false, false))
        assertEquals("paused", PlaybackStatus.of(true, Player.STATE_READY, false, false))
    }

    @Test
    fun theEndIsTheEndHoweverItWasReached() {
        assertEquals("ended", PlaybackStatus.of(true, Player.STATE_ENDED, true, false))
        assertEquals("ended", PlaybackStatus.of(true, Player.STATE_ENDED, false, false))
    }

    @Test
    fun anItemThatIsStoppedWithoutBeingUnloadedIsIdle() {
        assertEquals("idle", PlaybackStatus.of(true, Player.STATE_IDLE, false, false))
    }

    @Test
    fun toLoadingThereAreTwoWays() {
        // One will be paused once the audio is ready, the other will play.
        assertEquals("load", PlaybackStatus.reason("loading", false, "idle"))
        assertEquals("buffer", PlaybackStatus.reason("loading", true, "playing"))
    }

    @Test
    fun audioThatArrivedIsLoadedNotPaused() {
        // Out of a loading, paused means the audio is there. After playing, it was paused.
        assertEquals("load", PlaybackStatus.reason("paused", false, "loading"))
        assertEquals("pause", PlaybackStatus.reason("paused", false, "playing"))
    }

    @Test
    fun everyOtherStatusNamesWhatHappened() {
        assertEquals("play", PlaybackStatus.reason("playing", true, "loading"))
        assertEquals("end", PlaybackStatus.reason("ended", true, "playing"))
        assertEquals("error", PlaybackStatus.reason("error", false, "playing"))
        assertEquals("stop", PlaybackStatus.reason("idle", false, "paused"))
    }

    @Test
    fun aFailureIsToldDownItsCauses() {
        val failure = IllegalStateException("Source error", IllegalStateException("Response code: 404"))

        assertEquals("Source error: Response code: 404", PlaybackStatus.describe(failure))
    }

    @Test
    fun aFailureSaysTheSameThingOnce() {
        val failure = RuntimeException("Source error", RuntimeException("Source error"))

        assertEquals("Source error", PlaybackStatus.describe(failure))
    }

    @Test
    fun aFailureThatSaysNothingIsNamedByItsClass() {
        assertEquals("IllegalStateException", PlaybackStatus.describe(IllegalStateException()))
    }

    @Test
    fun aCauseThatLeadsBackToWhereItStartedIsNotFollowed() {
        val first = RuntimeException("Source error")
        val second = RuntimeException(null as String?, first)
        first.initCause(second)

        assertEquals("Source error", PlaybackStatus.describe(first))
    }

    @Test
    fun aSpeedIsReadBetweenHalfAndThreeTimes() {
        assertEquals(1f, PlaybackSpeed.of(1.0))
        assertEquals(1.5f, PlaybackSpeed.of(1.5))
        assertEquals(0.5f, PlaybackSpeed.of(0.5))
        assertEquals(3f, PlaybackSpeed.of(3.0))
    }

    @Test
    fun anythingElseIsNoSpeed() {
        assertNull(PlaybackSpeed.of(0.0))
        assertNull(PlaybackSpeed.of(0.49))
        assertNull(PlaybackSpeed.of(3.01))
        assertNull(PlaybackSpeed.of(-1.0))
        assertNull(PlaybackSpeed.of(Double.NaN))
    }
}

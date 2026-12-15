/** Where the playback is. Native is the one that knows: the page reads it from the events. */
export type AudioStatus =
  /** Nothing is loaded. */
  | 'idle'
  /** The audio is not ready yet: its first bytes are still to arrive. */
  | 'loading'
  | 'playing'
  | 'paused'
  /** The audio played to its end. */
  | 'ended'
  /** The audio could not be loaded, or failed while it played. `error` says why. */
  | 'error';

/** What changed the status. `load` and `buffer` are the two ways to `loading`: the first will be paused once ready, the second will play. `sleep` is a pause by the sleep timer. */
export type AudioReason = 'load' | 'buffer' | 'play' | 'pause' | 'sleep' | 'end' | 'error' | 'stop';

export interface AudioLoadRequest {
  /** Where the audio is: an `http` or `https` address. */
  url: string;
  /** What the notification and the lock screen show as the title. */
  title?: string;
  /** What they show under the title. */
  artist?: string;
  /** A picture they show, when the device can. */
  artworkUrl?: string;
}

export interface AudioState {
  status: AudioStatus;
  reason: AudioReason;
  /** Where the playback is. */
  positionMs: number;
  /** How long the audio is; -1 while native does not know. */
  durationMs: number;
  /** The address of the audio loaded, or an empty string while nothing is. */
  url: string;
  /** How fast the audio plays: 1 as it was recorded, else what `setSpeed()` asked for. Kept for what is loaded afterwards. */
  speed: number;
  /** What is left of the sleep timer in milliseconds; 0 while none is set. */
  sleepMs: number;
  /** Why it failed, with `status` `error` only. */
  error?: string;
}

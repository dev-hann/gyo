import { Bridge } from '@gyo-framework/bridge';
import type { Unsubscribe } from '@gyo-framework/bridge';
import type { AudioLoadRequest, AudioState } from './types';

const BRIDGE_NAME = 'audio';
// A stream is prepared once its first seconds arrived: longer than a call, shorter than a file.
const TIMEOUT_MS = 60_000;
const MIN_SPEED = 0.5;
const MAX_SPEED = 3;

/** What native publishes whenever the playback changes and, at most every 250 ms, while it plays. */
interface AudioEvent extends AudioState {
  type: 'state';
}

/**
 * Plays audio natively: the page only gives the orders and reads what became
 * of them. The audio goes on when the app is behind another or the screen is
 * off, and follows the system's media controls.
 */
export class AudioPlayer {
  private bridge: Bridge;
  private listeners = new Set<(state: AudioState) => void>();
  private stopListening: (() => void) | null = null;

  constructor() {
    this.bridge = new Bridge(BRIDGE_NAME, { timeout: TIMEOUT_MS });
    this.stopListening = this.bridge.listen((event) => this.onEvent(event));
  }

  /**
   * Prepares the audio at the address and replaces what was loaded before.
   * Resolves with the state once the audio can play, paused at its start;
   * it does not play by itself. Rejects when the audio cannot be loaded.
   */
  load(request: AudioLoadRequest): Promise<AudioState> {
    return this.bridge.invoke<AudioState>('load', request);
  }

  /** Plays, or goes on after a pause; after the end, from the start. Rejects when nothing is loaded. */
  play(): Promise<void> {
    return this.bridge.invoke('play');
  }

  /** Pauses and keeps the position. */
  pause(): Promise<void> {
    return this.bridge.invoke('pause');
  }

  /** Plays from `positionMs` on. Rejects when nothing is loaded. */
  seek(positionMs: number): Promise<void> {
    return this.bridge.invoke('seek', { positionMs });
  }

  /** Ends the playback and unloads the audio: the notification goes with it, and the sleep timer with it. */
  stop(): Promise<void> {
    return this.bridge.invoke('stop');
  }

  /**
   * Plays the audio at `speed`, 0.5 to 3: 1 as it was recorded. Kept for what
   * is loaded afterwards. Rejects outside that range, and with nothing loaded.
   */
  setSpeed(speed: number): Promise<void> {
    if (!Number.isFinite(speed) || speed < MIN_SPEED || speed > MAX_SPEED) {
      return Promise.reject(new RangeError(`speed must be between ${MIN_SPEED} and ${MAX_SPEED}`));
    }
    return this.bridge.invoke('set_speed', { speed });
  }

  /**
   * Pauses the audio once `ms` have gone by, and says so with the reason
   * `sleep`; one pause, after which playing on is the page's to ask. Asked
   * without `ms`, the timer is taken away. Rejects for a negative `ms`.
   */
  sleepAfter(ms?: number): Promise<void> {
    if (ms !== undefined && (!Number.isFinite(ms) || ms < 0)) {
      return Promise.reject(new RangeError('ms must be 0 or more'));
    }
    return this.bridge.invoke('sleep_after', ms === undefined ? undefined : { ms });
  }

  /** The state as native has it now, for a page that was not told: one that was just loaded while the audio played. */
  getState(): Promise<AudioState> {
    return this.bridge.invoke<AudioState>('get_state');
  }

  /** Called with each state native publishes: every change of status, and the position while it plays. */
  listen(callback: (state: AudioState) => void): Unsubscribe {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  isAvailable(): boolean {
    return this.bridge.isAvailable();
  }

  /** Stops nothing that plays: rejects the calls native has not answered and stops listening for the state. */
  destroy(): void {
    this.listeners.clear();
    this.stopListening?.();
    this.stopListening = null;
    this.bridge.destroy();
  }

  private onEvent(event: unknown): void {
    const { type, ...state } = (event ?? {}) as Partial<AudioEvent>;
    if (type !== 'state' || state.status === undefined) return;
    for (const listener of this.listeners) {
      try {
        listener(state as AudioState);
      } catch {
        // One page redrawn badly must not keep the others from what native told.
      }
    }
  }
}

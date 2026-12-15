import type { BridgeRequest } from '@gyo-framework/bridge';
import { AudioPlayer } from '../AudioPlayer';
import type { AudioState } from '../types';

interface AudioMessage extends BridgeRequest {
  methodName:
    'load' | 'play' | 'pause' | 'seek' | 'stop' | 'get_state' | 'set_speed' | 'sleep_after';
  data?: { url?: string; title?: string; positionMs?: number; speed?: number; ms?: number };
}

/** What was posted to the native side, once the bridge has had a turn to send it. */
async function posted(postMessage: jest.Mock, count = 1): Promise<AudioMessage[]> {
  for (let turn = 0; turn < 10 && postMessage.mock.calls.length < count; turn++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (postMessage.mock.calls.length < count) {
    throw new Error(`native was asked ${postMessage.mock.calls.length} times, not ${count}`);
  }
  return postMessage.mock.calls.map(([raw]) => JSON.parse(raw) as AudioMessage);
}

const url = 'https://example.com/meditation/2026/20261213.mp3';

const ready: AudioState = {
  status: 'paused',
  reason: 'load',
  positionMs: 0,
  durationMs: 940_000,
  url,
  speed: 1,
  sleepMs: 0,
};

describe('AudioPlayer', () => {
  let player: AudioPlayer;
  let postMessage: jest.Mock;

  beforeEach(() => {
    delete (window as unknown as Record<string, unknown>).gyoBridge;
    delete (window as unknown as Record<string, unknown>).webkit;
    postMessage = jest.fn();
    window.androidBridge = { postMessage };
    player = new AudioPlayer();
  });

  afterEach(() => {
    player.destroy();
  });

  describe('constructor', () => {
    it('should create instance with audio bridge name', () => {
      expect((player as unknown as { bridge: { getName: () => string } }).bridge.getName()).toBe(
        'audio'
      );
    });

    it('should give a slow stream a minute to become playable before the call is cut off', () => {
      // A stream is prepared once its first seconds arrived: longer than a call, shorter than a file.
      const timeout = (player as unknown as { bridge: { timeout: number } }).bridge.timeout;
      expect(timeout).toBe(60 * 1000);
    });
  });

  describe('isAvailable', () => {
    it('should return true when the Android bridge is present', () => {
      expect(player.isAvailable()).toBe(true);
    });

    it('should return false when no native bridge is present', () => {
      delete (window as unknown as Record<string, unknown>).androidBridge;
      expect(player.isAvailable()).toBe(false);
    });
  });

  describe('load', () => {
    it('should post the address and what the notification shows', async () => {
      const pending = player.load({ url, title: '묵상', artist: '매일성경' });
      pending.catch(() => undefined);

      const [message] = await posted(postMessage);

      expect(message).toMatchObject({
        bridgeName: 'audio',
        methodName: 'load',
        data: { url, title: '묵상', artist: '매일성경' },
      });
    });

    it('should resolve with the state once native can play', async () => {
      const pending = player.load({ url });
      const [message] = await posted(postMessage);

      window.gyoBridge?.resolve(message.callbackId, ready);

      await expect(pending).resolves.toEqual(ready);
    });

    it('should reject with what native says when the audio cannot be loaded', async () => {
      const pending = player.load({ url });
      const [message] = await posted(postMessage);

      window.gyoBridge?.reject(message.callbackId, 'Source error: Response code: 404');

      await expect(pending).rejects.toThrow('Source error: Response code: 404');
    });

    it('should reject when there is no native side to play', async () => {
      delete (window as unknown as Record<string, unknown>).androidBridge;
      const inBrowser = new AudioPlayer();

      await expect(inBrowser.load({ url })).rejects.toThrow('No native bridge found');
      inBrowser.destroy();
    });
  });

  describe('play', () => {
    it('should tell native to play', async () => {
      const pending = player.play();
      const [message] = await posted(postMessage);
      window.gyoBridge?.resolve(message.callbackId, undefined);

      await expect(pending).resolves.toBeUndefined();
      expect(message.methodName).toBe('play');
    });
  });

  describe('pause', () => {
    it('should tell native to pause', async () => {
      const pending = player.pause();
      const [message] = await posted(postMessage);
      window.gyoBridge?.resolve(message.callbackId, undefined);

      await expect(pending).resolves.toBeUndefined();
      expect(message.methodName).toBe('pause');
    });
  });

  describe('seek', () => {
    it('should tell native where to play from', async () => {
      const pending = player.seek(90_000);
      const [message] = await posted(postMessage);
      window.gyoBridge?.resolve(message.callbackId, undefined);

      await expect(pending).resolves.toBeUndefined();
      expect(message).toMatchObject({ methodName: 'seek', data: { positionMs: 90_000 } });
    });
  });

  describe('stop', () => {
    it('should tell native to stop', async () => {
      const pending = player.stop();
      const [message] = await posted(postMessage);
      window.gyoBridge?.resolve(message.callbackId, undefined);

      await expect(pending).resolves.toBeUndefined();
      expect(message.methodName).toBe('stop');
    });
  });

  describe('getState', () => {
    it('should resolve with what native has now', async () => {
      const pending = player.getState();
      const [message] = await posted(postMessage);

      expect(message.methodName).toBe('get_state');
      window.gyoBridge?.resolve(message.callbackId, ready);

      await expect(pending).resolves.toEqual(ready);
    });
  });

  describe('listen', () => {
    it('should give the state of each event native publishes', async () => {
      const listener = jest.fn();
      player.listen(listener);

      window.gyoBridge?.publish('audio', { type: 'state', ...ready });
      window.gyoBridge?.publish('audio', {
        type: 'state',
        status: 'playing',
        reason: 'play',
        positionMs: 250,
        durationMs: 940_000,
        url,
      });

      expect(listener).toHaveBeenCalledTimes(2);
      expect(listener).toHaveBeenNthCalledWith(1, ready);
      expect(listener).toHaveBeenNthCalledWith(2, {
        status: 'playing',
        reason: 'play',
        positionMs: 250,
        durationMs: 940_000,
        url,
      });
    });

    it('should give a failed load its error', async () => {
      const listener = jest.fn();
      player.listen(listener);

      window.gyoBridge?.publish('audio', {
        type: 'state',
        status: 'error',
        reason: 'error',
        positionMs: 0,
        durationMs: -1,
        url,
        error: 'Source error: Response code: 404',
      });

      expect(listener).toHaveBeenCalledWith({
        status: 'error',
        reason: 'error',
        positionMs: 0,
        durationMs: -1,
        url,
        error: 'Source error: Response code: 404',
      });
    });

    it('should leave out what is not a state event', () => {
      const listener = jest.fn();
      player.listen(listener);

      // An event of another kind, and what is no event at all.
      window.gyoBridge?.publish('audio', { type: 'something-else' });
      window.gyoBridge?.publish('audio', null);
      window.gyoBridge?.publish('audio', { status: 'playing' });

      expect(listener).not.toHaveBeenCalled();
    });

    it('should not hold up the others for a listener that throws', () => {
      const after = jest.fn();
      player.listen(() => {
        throw new Error('A page that redraws badly');
      });
      player.listen(after);

      window.gyoBridge?.publish('audio', { type: 'state', ...ready });

      expect(after).toHaveBeenCalledTimes(1);
    });

    it('should tell nothing to a listener that was unsubscribed', () => {
      const listener = jest.fn();
      const unsubscribe = player.listen(listener);
      unsubscribe();

      window.gyoBridge?.publish('audio', { type: 'state', ...ready });

      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('destroy', () => {
    it('should make the player unavailable', () => {
      expect(player.isAvailable()).toBe(true);

      player.destroy();

      expect(player.isAvailable()).toBe(false);
    });

    it('should reject a load native has not answered', async () => {
      const pending = player.load({ url });
      await posted(postMessage);

      player.destroy();

      await expect(pending).rejects.toThrow('destroyed');
    });

    it('should tell no listener any more', () => {
      const listener = jest.fn();
      player.listen(listener);
      player.destroy();

      // Native may still publish: the bridge takes no instance any more.
      window.gyoBridge?.publish('audio', { type: 'state', ...ready });

      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('setSpeed', () => {
    it('should post the speed asked for', async () => {
      const pending = player.setSpeed(1.5);
      pending.catch(() => undefined);

      const [message] = await posted(postMessage);

      expect(message.methodName).toBe('set_speed');
      expect(message.data).toEqual({ speed: 1.5 });
    });

    it('should post nothing for a speed the audio cannot play at', async () => {
      await expect(player.setSpeed(0)).rejects.toThrow(RangeError);
      await expect(player.setSpeed(4)).rejects.toThrow(RangeError);
      await expect(player.setSpeed(Number.NaN)).rejects.toThrow(RangeError);

      expect(postMessage).not.toHaveBeenCalled();
    });
  });

  describe('sleepAfter', () => {
    it('should post the timer asked for', async () => {
      const pending = player.sleepAfter(90_000);
      pending.catch(() => undefined);

      const [message] = await posted(postMessage);

      expect(message.methodName).toBe('sleep_after');
      expect(message.data).toEqual({ ms: 90_000 });
    });

    it('should take the timer away when asked without a time', async () => {
      const pending = player.sleepAfter();
      pending.catch(() => undefined);

      const [message] = await posted(postMessage);

      expect(message.methodName).toBe('sleep_after');
      expect(message.data).toBeUndefined();
    });

    it('should post nothing for a time that cannot go by', async () => {
      await expect(player.sleepAfter(-1)).rejects.toThrow(RangeError);

      expect(postMessage).not.toHaveBeenCalled();
    });
  });
});

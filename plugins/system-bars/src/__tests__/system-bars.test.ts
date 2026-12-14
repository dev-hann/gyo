import { SystemBars } from '../SystemBars';
import type { BridgeRequest } from '@gyo-framework/bridge';

describe('SystemBars', () => {
  let bars: SystemBars;
  let postMessage: jest.Mock;

  beforeEach(() => {
    delete (window as unknown as Record<string, unknown>).gyoBridge;
    postMessage = jest.fn();
    window.androidBridge = { postMessage }; // what the real Bridge posts to
    bars = new SystemBars();
  });

  afterEach(() => {
    bars.destroy(); // rejects the calls native has not answered
  });

  describe('isAvailable', () => {
    it('should be false without a native side', () => {
      delete (window as unknown as Record<string, unknown>).androidBridge;

      expect(new SystemBars().isAvailable()).toBe(false);
    });

    it('should be true with the Android bridge', () => {
      expect(bars.isAvailable()).toBe(true);
    });
  });

  describe('setColors', () => {
    it('should ask the bridge for both bars and resolve what native answers', async () => {
      for (const answered of [true, false]) {
        const pending = bars.setColors({ statusBar: '#1d2026', navigationBar: '#ffffff' });
        await Promise.resolve(); // the Bridge posts on the next microtasks

        const posted = postMessage.mock.calls[postMessage.mock.calls.length - 1][0] as string;
        const request = JSON.parse(posted) as BridgeRequest;
        expect(request.bridgeName).toBe('system_bars');
        expect(request.methodName).toBe('set_colors');
        expect(request.data).toEqual({ statusBar: '#1d2026', navigationBar: '#ffffff' });
        window.gyoBridge?.resolve(request.callbackId, answered);

        await expect(pending).resolves.toBe(answered);
      }
    });

    it('should name the one bar that is given', async () => {
      const pending = bars.setColors({ navigationBar: '#000000' });
      await Promise.resolve();

      const request = JSON.parse(postMessage.mock.calls[0][0] as string) as BridgeRequest;
      expect(request.data).toEqual({ navigationBar: '#000000' });
      window.gyoBridge?.resolve(request.callbackId, true);

      await expect(pending).resolves.toBe(true);
    });

    it('should take the three forms of a color as they are written', async () => {
      const colors = { statusBar: '#FfF', navigationBar: '#1D202680' };

      const pending = bars.setColors(colors);
      await Promise.resolve();

      const request = JSON.parse(postMessage.mock.calls[0][0] as string) as BridgeRequest;
      expect(request.data).toEqual(colors);
      window.gyoBridge?.resolve(request.callbackId, true);

      await expect(pending).resolves.toBe(true);
    });

    it('should reject the colors of no bar, and post nothing', async () => {
      await expect(bars.setColors({})).rejects.toThrow(TypeError);

      expect(postMessage).not.toHaveBeenCalled();
    });

    it('should reject a color that is not a hex color, and post nothing', async () => {
      await expect(bars.setColors({ statusBar: 'red' })).rejects.toThrow(TypeError);
      await expect(bars.setColors({ statusBar: '#12345' })).rejects.toThrow(TypeError);
      await expect(bars.setColors({ navigationBar: 'oklch(0.5 0.1 260)' })).rejects.toThrow(
        TypeError
      );
      await expect(
        bars.setColors({ navigationBar: '#1d2026', statusBar: 'white' })
      ).rejects.toThrow(TypeError);

      expect(postMessage).not.toHaveBeenCalled();
    });

    it('should reject with no native side', async () => {
      delete (window as unknown as Record<string, unknown>).androidBridge;

      await expect(new SystemBars().setColors({ statusBar: '#ffffff' })).rejects.toThrow();
    });
  });

  describe('destroy', () => {
    it('should take the native side away', () => {
      expect(bars.isAvailable()).toBe(true);

      bars.destroy();

      expect(bars.isAvailable()).toBe(false);
    });
  });
});

import { Bridge } from '@gyo-framework/bridge';
import type { SystemBarsColors } from './types';

const BRIDGE_NAME = 'system_bars';
const HEX_COLOR = /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i;

/**
 * The system bars in the colors of the page: a page with a theme of its own has
 * bars that belong to it, rather than to the shell.
 */
export class SystemBars {
  private bridge: Bridge;

  constructor() {
    this.bridge = new Bridge(BRIDGE_NAME);
  }

  /**
   * Paints the bars that are given; the icons of each take the color that reads on
   * it. Resolves once they are painted, with `false` when the shell has no window
   * to paint in. Rejects with no color at all, and for a color that is not
   * `#rgb`, `#rrggbb` or `#rrggbbaa`.
   */
  async setColors(colors: SystemBarsColors): Promise<boolean> {
    const { statusBar, navigationBar } = colors;
    if (statusBar === undefined && navigationBar === undefined) {
      throw new TypeError('setColors needs the color of a bar');
    }
    for (const color of [statusBar, navigationBar]) {
      if (color !== undefined && !HEX_COLOR.test(color)) {
        throw new TypeError(`Not a color: ${color}`);
      }
    }
    return this.bridge.invoke<boolean>('set_colors', { statusBar, navigationBar });
  }

  isAvailable(): boolean {
    return this.bridge.isAvailable();
  }

  destroy(): void {
    this.bridge.destroy();
  }
}

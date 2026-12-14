# @gyo-community/system-bars

Gyo plugin for painting the status bar and the navigation bar in the colors of the page.

## Installation

```bash
npm install @gyo-community/system-bars
```

## Usage

```typescript
import { SystemBars } from '@gyo-community/system-bars';

const bars = new SystemBars();

// The colors of the page's own theme, as hex
await bars.setColors({ statusBar: '#1d2026', navigationBar: '#1d2026' });

// Check availability
if (bars.isAvailable()) {
  // running in WebView with native bridge
}

// Cleanup
bars.destroy();
```

## API

### `SystemBars`

| Method | Returns | Description |
|--------|---------|-------------|
| `setColors(colors)` | `Promise<boolean>` | Paints the bars that are given. Resolves once they are painted, with `false` when the shell has no window to paint in. Rejects with no color at all, and for a color that is not `#rgb`, `#rrggbb` or `#rrggbbaa` |
| `isAvailable()` | `boolean` | Check if native bridge is available |
| `destroy()` | `void` | Clean up resources |

The icons of a bar, the clock, the battery and the buttons of the navigation, are dark on a light color and light on a dark one. A bar that is left out stays as it is.

### Types

```typescript
interface SystemBarsColors {
  // The color of the status bar: "#rgb", "#rrggbb" or "#rrggbbaa"
  statusBar?: string;
  // The color of the navigation bar, in the same forms
  navigationBar?: string;
}
```

## Android Setup

`gyo run`, `gyo build android` and `gyo install` include the plugin's Android module in the app and register the handler. Nothing in `MainActivity.kt` needs editing.

No permissions are needed.

Until Android 14 the window paints the bars with the colors. From Android 15 on the bars are transparent: the window behind them is painted with `statusBar` above and at the sides, and with `navigationBar` below.

## Peer Dependencies

- `@gyo-framework/bridge@^0.2.0`

## License

MIT

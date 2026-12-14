# @gyo-community/system-bars

## 0.1.0 - 2026-12-14

- `SystemBars.setColors()`: the status bar and the navigation bar in the colors of the page, through `set_colors` of `SystemBarsBridge`. The icons of a bar are dark on a light color and light on a dark one. Until Android 14 the window paints the bars; from Android 15 on they are transparent, and the window behind them is painted in the two colors

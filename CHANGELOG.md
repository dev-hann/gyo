# Changelog

## [Unreleased]

### Added

- `@gyo-community/audio` 0.2.0: `AudioPlayer.setSpeed(speed)` plays at half to three times the speed, kept for what is loaded
  afterwards, and `AudioPlayer.sleepAfter(ms?)` pauses once the time has gone by, told with the reason `sleep`. The state
  carries `speed` and `sleepMs`. E2E: the audio suite plays at the speed the page asks for and is paused by the timer
- `@gyo-community/audio` 0.1.0: `AudioPlayer` plays audio through a Media3 `ExoPlayer` in a `MediaSessionService`,
  so that it goes on behind another app and with the screen off and follows the media controls of the system. The page
  gives the orders (`load`, `play`, `pause`, `seek`, `stop`) and is told the state on every change and at most every
  250 ms while the audio plays, for what it asked and for what the controls of the system did
- E2E: `cli/e2e/device-audio.e2e.test.ts` runs it on a device: loaded, played, playing behind the launcher and with
  the screen off for longer than Android takes to freeze a cached app, paused and played by the media keys, sought,
  stopped, and an audio the server does not have. The Android compile suite now runs the JVM tests of the modules too
- `@gyo-community/system-bars` 0.1.0: `SystemBars.setColors()` paints the status bar and the navigation bar in the colors
  of the page, with icons that read on them — dark on a light color and light on a dark one. Until Android 14 the window
  paints the bars; from Android 15 on they are transparent, and the window behind them is painted in the two colors

### Changed

- Android: the page decides Back, and the shell hands the press on. Back closes full-screen video, then dispatches a cancelable `gyo:backbutton` event on `window` whose `detail.canGoBack` is the WebView's own answer about its history, and waits: a press the page takes with `preventDefault()` does nothing else, and a press it leaves puts the app behind the one in front. The shell no longer goes to the previous page by itself — a page goes back a page itself with `history.back()`, told whether it can by the event — so a page that does not listen for `gyo:backbutton` is put behind the one in front on every press, wherever it is. The event was a plain `Event` before; a listener that only calls `preventDefault()` needs no change
- Android: `app/build.gradle` reads the version from `gyo.config.json` itself — `version` is `versionName` and
  `platforms.android.versionCode` is `versionCode`, `1` when unset — so `gyo run` and `gyo build` no longer write the
  version into the file, and a committed `android/` no longer goes stale against the config. A project made by gyo
  0.4.0 or earlier holds the version as two literal lines; its first build with 0.5.0 replaces them once with the
  lines that read `gyo.config.json` and says that the file changed, which is the project's to commit. A build stops
  before Gradle when `app/build.gradle` holds its version neither way. The config is read through
  `providers.fileContents`, so that a stored configuration cache is dropped when `gyo.config.json` changes. E2E: the
  Android compile suite asks Gradle for the version — from the config, without a version code, under the
  configuration cache, and after that one-time migration

## [0.4.0] - 2026-11-28

### Added

- Android: a handler can publish an event to the page for its bridge. `BridgeHandler.attachEvents(publish)` gives it the
  way when a WebView starts serving the bridge and takes it away with `null` when none does; `BridgeRegistry` has
  `attach` and `detach` for that, the bridge of a WebView attaches itself when it is made, and `MainActivity` detaches
  it in `onDestroy`. The page received events in `Bridge.listen` before; no handler could send one. The native side of
  the bridge is a template of the CLI: a project made before this version has to take the new `gyo-bridge` sources by
  hand, as it does any other change to a template
- `@gyo-community/device-info` 0.2.0: `PackageInfo.getInfo()` — the installed app's package name, name, `versionName`
  and `versionCode`
- `@gyo-community/http` 0.2.0: `Downloader.download()` — a file into the cache of the app, with its progress as events
  on the bridge and `cancel()`
- `@gyo-community/app-launcher` 0.2.0: `ApkInstaller` — `canInstall()`, `openInstallSettings()` and `install({ path })`,
  the system's installer for an app that is not in a store
- E2E: `cli/e2e/device-update.e2e.test.ts` runs the three on a device with Android 8 or later, the progress events
  included; its two steps that show a screen of the system are skipped on an image that has no installer (ATD)
- JVM unit tests of the `gyo-bridge` module: `BridgeRegistryEventsTest`, with `testOptions.unitTests.returnDefaultValues`
  in the module's Gradle file so that the registry's `Log` calls do not fail the tests

## [0.3.0] - 2026-11-28

### Added

- Android: the page can take the back button. The app tells it with a cancelable `gyo:backbutton` event on `window` before acting on Back; a page that calls `preventDefault()` keeps the app from acting, for a modal that closes on back or one that has to stay open. Unless the page takes it, Back closes full-screen video, then goes to the previous page, then puts the app behind the one in front
- `@gyo-community/media` plugin: `saveToGallery()` stores an image, a video or any other download through `MediaStore`, without a permission from Android 10 on, and `share()` offers a downloaded file or a text through the system chooser. A failure resolves as a value that names its kind, because the bridge rejects with a message only

### Changed

- Every dependency is on its latest major: TypeScript 6.0, Jest 30 with ts-jest 29.4 and `@types/jest` 30, tsup 9, ESLint 10.16 with typescript-eslint 8.74, Prettier 3.10 and lint-staged 17; in the CLI, Commander 15, chalk 6, inquirer 14, ora 10, open 11 and `@types/node` 26. TypeScript stays at 6: ts-jest and typescript-eslint do not accept 7 yet
- The unit tests of the CLI need Node 24.9: `chalk`, `commander`, `ora` and `open` are ESM-only and the tests stay CommonJS, so Jest runs with the VM modules of Node and requires ESM natively. The root `engines.node` says so
- TypeScript 6 no longer picks `@types/jest` up by itself. `tsconfig.base.json` names it in `types`, once for every package

### Fixed

- Android: Back stopped going back in the page once it had left the app. Since Android 12 the system moves an app to the back instead of finishing it, so a back handler that switched itself off stayed off for good. It leaves the app as the system does and stays on
- Android 13 to 15: the back gesture has the system's animation

## [0.2.0] - 2026-11-27

### Added

- `gyo upgrade` command: `--check`, `--version` flags
- `gyo debug <platform>` command: Chrome DevTools (Android), Safari Web Inspector (iOS)
- Bridge configurable timeout via `new Bridge(name, { timeout })`
- BridgeRegistry for Android and iOS
- Android: full-screen video; `element.requestFullscreen()` was rejected with "Fullscreen is not supported"
- Android: `version`, `platforms.android.versionCode`, `displayName` and `platforms.android.icon` in gyo.config.json set the app's version, launcher name and icon; `gyo run` and `gyo build` sync them before every build
- Android: release signing through `android/keystore.properties`, which `gyo build android --release` writes from the `GYO_ANDROID_KEYSTORE_*` variables
- `@gyo-framework/http` plugin: GET requests that run outside the WebView with the caller's headers. Redirects are followed, the raw body comes back as base64, and requests that name the same `jar` share cookies that survive app restarts
- End-to-end suites for the built bundle (`test:e2e:local`) and for an Android build with every official plugin (`test:e2e:android`)
- `@gyo-framework/accessibility` and `@gyo-framework/notification-listener`: the accessibility service and the notification listener service as plugins, with `isEnabled()` and `openSettings()`. `screen-reader`, `screen-action`, `screen-find` and `notification-reader` bring them and read through them, instead of waiting for a service the app has to write
- `requestPermissions()` in `@gyo-framework/bridge`: asks the user for Android run-time permissions through a handler the Android shell registers in every app. Android handlers can answer a call later through `handleAsync`
- Android: a WebView too old to restrict the bridge per frame is told apart in the log, and the fallback checks the main frame's host
- Android: the shell uploads through the system picker, downloads what the WebView cannot show, explains a server it cannot reach and offers Retry, and says when it has no server to load instead of stopping. It keeps its page through a change of dark mode, font size or keyboard
- Android: the app's data is no longer part of system backups (`allowBackup="false"`)

### Changed

- Android: the generated project builds with Android Gradle Plugin 9.5.3 and Gradle 9.9.2, with Kotlin built into the plugin, and compiles against and targets API 36, which Google Play requires since August 2026. Code is compiled for Java 17. The app keeps its page clear of the system bars and the keyboard, since Android 15 draws apps that target 35 or later edge to edge, and handles Back through `OnBackPressedCallback`
- Every package is versioned above what is on npm, and the plugins require `@gyo-framework/bridge@^0.2.0`. The newer versions on npm had been published from work that was never committed to the repository; their Kotlin is brought back: `app-launcher` lists the apps through the launcher intent, `notification-reader` returns the notifications newest first with their ids and the expanded text
- ESLint has one configuration for every TypeScript source; it used to list each package
- The unit tests of every command run it the way the entry point does, on a project `gyo create` makes. They used to reach into private members over a mocked file system, which is how most of the fixes above stayed invisible
- `platforms.ios.bundleId` is gone from the gyo.config.json of a new project. Nothing read it, and its default did not match the bundle ID `gyo create` writes into `ios/xtool.yml`. The bundle ID of an iOS app is `bundleID` in that file; a `bundleId` left in an older config does no harm
- The command of a platform says which platform it is for. `gyo build` and `gyo run` no longer pass it along, and it no longer validates a platform that was chosen for it. A command that only another command runs no longer declares a name for Commander
- The framework is two packages, `@gyo-framework/cli` and `@gyo-framework/bridge`: what the shell cannot run without. Every add-on feature is a community plugin under `@gyo-community`, six packages where there were eleven under `@gyo-framework`. `device-info`, `app-launcher` and `http` move under the new scope as they are; the others are merged, below. In the repository, `bridge/` and `cli/` are at the top level and `plugins/` holds the six
- The Android module of every plugin names its Kotlin sources the way Android Gradle Plugin 9 wants: `srcDirs` is deprecated there and warned about on every build
- `@gyo-framework/notification-listener` and `@gyo-framework/notification-reader` are one package, `@gyo-community/notifications`. The reader could not build without the listener, and nothing in its `package.json` said so: `gyo install` stopped with a message to install the other. One Android module declares the service and answers both classes
- `@gyo-framework/contact-search`, `@gyo-framework/sms-sender` and `@gyo-framework/phone-caller` are one package, `@gyo-community/communication`, with one bridge and one Android module. The classes keep their methods; the import path is the change
- `@gyo-framework/accessibility`, `screen-reader`, `screen-action` and `screen-find` are one package, `@gyo-community/accessibility`. The three screen plugins could not build without the accessibility service and said so nowhere: `gyo install` stopped with a message to install the other. One Android module declares the service and answers all four classes. Two types that were both called `FindResult` are `ScreenReaderFindResult` and `ScreenFindResult`
- The tests of an app use `@gyo-framework/bridge/testing`: `createBridgeMock(name)` answers requests of the real `Bridge` through `requests()`, `resolve()`, `reject()` and `emitEvent()`, and `setPlatform()` and `cleanupPlatform()` stand in for the native object. It was `@gyo-framework/test-utils`, a package of its own, whose mock could not answer anything and kept the `Bridge` from installing what settles its promises
- Plugin naming unified to `@gyo-framework/*` scope
- Clean architecture: core, services, utils, commands layers
- Removed hot reload (WebSocket-based)
- Removed unused dependencies (chokidar, ws)
- A plugin's `android/` directory is a Gradle library module, included in the app build from where node_modules keeps the package. gyo no longer copies plugin sources into the app or edits `MainActivity.kt`; the manifest merger brings what a module declares and the module brings its own dependencies. The native bridge is the `gyo-bridge` module of the generated project
- Run-time permissions are declared by the app in `android/app/src/main/AndroidManifest.xml`. A plugin lists the ones it needs under `gyo.android.permissions`, and `gyo install` warns about the ones missing
- `gyo run`, `gyo build` and `gyo install` fail when a plugin cannot be included, instead of leaving a broken build for Gradle to find
- `gyo build ios --release` fails; it used to produce the same development build as without the flag
- `gyo config set` gives the value the type of the one it replaces, so `version 2` stays a string; only a new key is read as a boolean or a number
- Each command error is reported once
- Android: the native bridge is registered as a WebView message listener for the origin of `serverUrl`, so Android never injects it into another origin, third-party iframes included. Navigation to another origin opens outside the WebView
- iOS: `IOSBridgeInterface` no longer implements the script message handler; that path had no origin check. `WebViewController` is the handler, as the template always used it
- iOS: a bridge call and a navigation are checked against the whole origin of `serverUrl`, scheme and port included; only the host was compared
- GitHub Actions runs lint, typecheck, unit tests, the build, the bundle tests and an Android build with every official plugin. Build artifacts, nested lockfiles and the auto-improve skill are no longer tracked

### Fixed

- `gyo create` writes a valid Android package name for hyphenated names and names starting with a digit
- `gyo doctor` asked for Node 18, JDK 11 and API 24, less than the CLI and a generated project need. It requires the Node release of `engines.node`, JDK 17 and the platform of the template's `compileSdk`. It no longer calls the environment ready and then lists dependencies to fix when only the optional iOS tools are missing
- `gyo run` fails before spawning the dev server when its port is already in use
- `gyo run` no longer writes the detected LAN address into `gyo.config.json`; `gyo build` resolves a `localhost` development profile to the LAN address itself
- New projects ignore `android/app/src/main/assets/gyo-config.json`, which `gyo run` and `gyo build` generate
- `gyo run` leaves nothing behind: `Ctrl+C`, `SIGTERM`, a crash and the exit of the launcher all stop the dev server's process group and the log process. Earlier the CLI survived the death of the shell or task runner that launched it and kept both running
- Android: bridge callbacks and events embed ids and messages as JSON strings, like iOS; an error message with a quote, a backslash or a newline no longer leaves the web promise pending
- Android: debug builds permit cleartext traffic, so a real device can load the dev server that `gyo run` starts on the LAN; release builds stay strict
- Android: the `webview` settings in `gyo.config.json` (`userAgent`, `allowFileAccess`, `allowUniversalAccessFromFileURLs`) are now applied; they were written but never read. `gyo create` no longer writes a default `userAgent`, and the `gyo-webview/1.0` default from earlier versions is ignored
- `gyo install` and the sync before `gyo build android` never copied a plugin's sources: they looked under `android/src/main/kotlin/<package>` without the `gyo/plugins` prefix, and never registered the handlers from `MainActivity.kt`. A generated project now builds with all ten official plugins
- `gyo upgrade` crashed with "fs.readJson is not a function", and read the repository's package.json instead of the CLI's
- Bridge: a call that native had answered still reported a timeout to the interceptors thirty seconds later, and `destroy()` left pending calls unsettled for good
- `gyo run` left the dev server running when its terminal closed (SIGHUP), and when the server never opened its port
- `gyo config set name 123` stored a number and left a config that no command, itself included, could read
- `gyo run` reported success while the dev server listened on localhost only, and the device could not reach it. It now says that the device will not reach the server and how to start it on every interface
- `gyo clean ios` left `.build`, where SwiftPM keeps the build, and could report success after a failed removal
- `gyo run` on Android installed the app and did not launch it. The package name is read from a build file written for Android Gradle Plugin 9, `applicationId = "..."`, as well as from an older one
- `gyo run` on iOS searched the device's syslog for the app instead of following the bundle ID xtool had printed, when the project name has a hyphen or starts with a digit: `demo-app` becomes `com.example.demo_app`, and the underscore was not looked for
- `bundleID` is read from `xtool.yml` as YAML: a quoted value, a trailing comment and a commented-out line above the real one were taken to be part of it
- `gyo build ios --release` is refused before the web app is built and before the profile is asked for
- `gyo create` ignores `ios/Sources/Resources/gyo-config.json`, as it does the Android one. A development build writes this machine's address into it
- An Android build that fails having printed nothing is reported as `Unknown error`, not with an empty line
- `gyo run -d <id>` had no effect on iOS: xtool was not told which device to use. It gets the device with `--udid`
- `gyo run` on Android printed each line of the page's console with the tag and the process that `adb logcat` adds, and with where WebView says the line came from
- `gyo upgrade` installed the version npm calls latest even when the installed one is newer, a local build or a pre-release, and `--check` called that version new. What npm calls latest is installed only when it is newer; a version asked for with `--version` is installed whatever it is
- `gyo doctor` took `android-sdk-arm-dbt-license` for the licence a build needs. Only `android-sdk-license` counts
- `gyo doctor --fix` called the optional iOS tools missing dependencies. It names them optional, as `gyo doctor` does, both what it installs and what it leaves
- `gyo config` outside a project says that it is not a gyo project and which command makes one, as the other commands do
- `gyo doctor -v` printed an empty pair of brackets after the JDK version where Java cannot be looked for
- `gyo run` asked the dev server to stop only when the CLI exited. When the platform part failed after the server had started, the error went on to `gyo run` with the server still running, to be killed at exit. The server is asked to stop before the error goes on, and one that ends while it is being stopped is no longer reported as stopped unexpectedly
- `gyo config set platforms.android.versionCode 1` was refused: `1` was read as `true`. A number is read as a number; `yes`, `no`, `on` and `off` still read as booleans
- A display name with `$` in it corrupted `strings.xml`: `$1` and `$&` were taken for the matched text
- A keystore password, alias or path outside Latin-1 did not reach Gradle. `keystore.properties` is written the way Java reads it now
- `gyo run` connected the dev server's output to a pipe nobody read. A server that printed more than a pipe holds waited for that write for good. Its output is not connected any more; what it prints on stderr still is
- `@gyo-community/accessibility`: `ScreenAction.tap()` and `swipe()` resolved to `true` whenever nothing was thrown, whether the system had taken the gesture or not. They resolve to `false` when it did not, and `Accessibility.openSettings()` is typed with the `error` the native side returns when it could not open the settings
- `@gyo-community/notifications`: `NotificationListener.openSettings()` is typed with the `error` the native side returns when it could not open the settings
- `gyo install` told a project with no plugin to install `@gyo-framework/<name>`. Plugins are published under `@gyo-community`
- Plugins that had never been compiled: `screen-action` and `screen-find` were missing imports, `screen-action` had a JVM signature clash and the three screen plugins did not take the `Context` every handler receives. `app-launcher` now declares the `<queries>` that make other apps visible on Android 11 and later

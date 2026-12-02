# {{PROJECT_NAME}}

A cross-platform application built with [gyo](https://github.com/dev-hann/gyo): a web application in `lib/`, served over HTTP and wrapped in native WebView shells for Android and iOS.

## Prerequisites

- Node.js 24 or later
- Android: Android Studio, which brings the Android SDK; JDK 17
- iOS: [xtool](https://xtool.sh) (`curl -fsSL https://xtool.sh | sh`), and on Linux `libimobiledevice-utils`

## 1. Add your web application

Put any web application (React, Next.js, Vue, Svelte, plain HTML...) in `lib/`:

```bash
cd lib
npm create vite@latest .        # or any framework of your choice
npm install
```

## 2. Configure the dev server

Edit `gyo.config.json`:

- `script.start` — the command that starts your dev server
- `profiles.development.serverUrl` — the URL your dev server serves on

The device reaches the dev server over your network, so the server must listen on `0.0.0.0`, not only on localhost. With Vite:

```bash
npm run dev -- --host 0.0.0.0
```

Set `script.start` to that command, host flag included.

## 3. Run

```bash
gyo run
```

## Build

```bash
gyo build android      # asks for the deploy URL the first time
gyo build ios
```

Deploy the web application to a server first, then build with the profile that points at it:

```bash
gyo build android -p production
```

## Plugins

A Gyo plugin is an npm package that gives the web layer a native ability. The framework's add-on features are published under `@gyo-community`. Install one in `lib/`; the next `gyo run`, `gyo build` or `gyo install` adds its Android code to the app:

```bash
cd lib && npm install @gyo-community/http
```

Permissions the system has to ask the user for, such as contacts or SMS, go in `android/app/src/main/AndroidManifest.xml`. `gyo install` lists the ones an installed plugin needs.

## The back button

On Android, the back button and the back gesture first close a full-screen video. Every other press goes to the page: the app dispatches `gyo:backbutton` on `window`, a cancelable event whose `detail.canGoBack` says whether the WebView has a page to go back to, which the page cannot know by itself. The app waits for the page: a press the page takes does nothing else, and a press it leaves puts the app behind the one in front, where it keeps its state.

The page decides what Back does in it. Take the press with `preventDefault()`, whatever you then do:

```typescript
window.addEventListener('gyo:backbutton', (event) => {
  // An overlay is open: close the frontmost one, the way its own close button does.
  if (closeFrontmostOverlay()) {
    event.preventDefault();
    return;
  }
  // A page before this one: go there, the way the app's own back arrow does.
  if (event.detail.canGoBack) {
    window.history.back();
    event.preventDefault();
  }
  // Nothing to close and nowhere to go: the press is left alone, and the app goes behind the one in front.
});
```

The app never goes back in the history for the page. A page of several screens gives each its own history entry (`history.pushState`), so that `canGoBack` says true on all but the first, and `history.back()` returns to the one before.

Nothing is asynchronous here: the decision is taken when the event arrives. A page that takes Back once takes it always; a page that does not listen for `gyo:backbutton` is put behind the one in front on every press, wherever it is. A page that cannot answer, such as the server's error page or one still loading, leaves the press alone the same way.

## Project Structure

```
{{PROJECT_NAME}}/
├── lib/                # Your web application (any framework)
│   └── package.json
├── android/            # Android native shell
├── ios/                # iOS native shell
├── gyo.config.json     # Server URLs, start script, app identity
└── README.md
```

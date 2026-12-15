import * as http from 'http';
import * as path from 'path';
import fs from 'fs-extra';
import { exec, execCLI, createTempDir, cleanupDir, adbDeviceIds, stripAnsi } from './helpers';

// The native side of `@gyo-community/audio` on a device: the orders of the
// page reach a player of the app, the page is told what becomes of them, and
// the audio goes on behind another app and with the screen off, which is
// where the audio element of a page is stopped. The controls of the system
// act on the same player, and the page is told of that too. It takes no
// internet: the page and the audio come from a server of the test.
const ROOT_DIR = path.resolve(__dirname, '../..');
const PROJECT_NAME = 'e2e-device-audio';
// `gyo create` turns the hyphenated project name into a valid Android package.
const PACKAGE_NAME = 'com.example.e2e_device_audio';
const SERVICE = 'gyo.plugins.audio.PlaybackService';
const BUILD_TIMEOUT_MS = 600_000;
const PLUGINS = ['audio'];
// Android freezes an app it counts as cached after about a minute in the background.
const AWAY_MS = 80_000;
// Longer than the whole run: an audio that ends would end the playback the test looks at.
const TONE_SECONDS = 150;
// What an audio is swapped for while it plays: another length, so that the two are told apart.
const SHORT_SECONDS = 30;

// The page reports every result as `E2E-AUDIO <name> <json>`, which the
// WebView prints to logcat. Before the test acts on the device it stops and
// asks `/continue`, and goes on once the test did and came back.
const PAGE = `<!doctype html>
<meta charset="utf-8">
<title>e2e audio</title>
<script type="importmap">
  { "imports": {
      "@gyo-framework/bridge": "/vendor/bridge.js",
      "@gyo-community/audio": "/vendor/audio.js"
  } }
</script>
<script type="module">
  import { AudioPlayer } from '@gyo-community/audio';

  const say = (name, value) => console.log('E2E-AUDIO ' + name + ' ' + JSON.stringify(value));
  const go = (step) => new Promise((resolve) => {
    const ask = () => fetch('/continue?after=' + step).then(
      (response) => (response.ok ? resolve() : setTimeout(ask, 300)),
      () => setTimeout(ask, 300)
    );
    ask();
  });
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const player = new AudioPlayer();
  const states = [];
  player.listen((state) => states.push({ ...state, at: Date.now() }));
  const statuses = (from) => [...new Set(states.slice(from).map((state) => state.status))];
  const neverBackwards = (slice) =>
    slice.every((state, at) => at === 0 || state.positionMs >= slice[at - 1].positionMs);
  const waitFor = (status, from, timeoutMs = 15000) => new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs;
    const check = () => {
      const found = states.slice(from).find((state) => state.status === status);
      if (found) return resolve(found);
      if (Date.now() > deadline) return reject(new Error('No ' + status + ' in ' + timeoutMs + 'ms'));
      setTimeout(check, 50);
    };
    check();
  });

  say('available', { available: player.isAvailable() });
  say('initial', await player.getState());

  let mark = states.length;
  const loaded = await player.load({ url: location.origin + '/tone.wav', title: 'Tone' });
  await sleep(300);
  say('loaded', { loaded, statuses: statuses(mark) });

  // Asked to pause what is paused already: an answer all the same.
  await player.pause();

  mark = states.length;
  await player.play();
  await sleep(3000);
  const foreground = states.slice(mark);
  say('played', {
    statuses: statuses(mark),
    count: foreground.length,
    neverBackwards: neverBackwards(foreground),
    last: foreground[foreground.length - 1]
  });

  // The test puts the app behind the launcher and turns the screen off, and lets it go on after a while.
  mark = states.length;
  await go('background');
  const away = states.slice(mark);
  const gaps = away.slice(1).map((state, at) => state.at - away[at].at);
  say('background', {
    count: away.length,
    statuses: statuses(mark),
    maxGapMs: Math.max(0, ...gaps),
    advancedMs: away[away.length - 1].positionMs - away[0].positionMs
  });

  // The test presses pause and play the way a lock screen or a headset does.
  mark = states.length;
  await go('remote-pause');
  say('remote-paused', await waitFor('paused', mark));
  mark = states.length;
  await go('remote-play');
  say('remote-played', await waitFor('playing', mark));

  // Another audio while one plays. The load answers for the audio it asked for, not for the one that was
  // ready before it.
  mark = states.length;
  const swapped = await player.load({ url: location.origin + '/short.wav', title: 'Short' });
  await sleep(300);
  say('swapped', { loaded: swapped, statuses: statuses(mark) });

  // On with the new audio, playing.
  await player.play();
  await sleep(1500);

  mark = states.length;
  await player.seek(10000);
  await sleep(600);
  const afterSeek = await player.getState();
  await player.pause();
  await sleep(600);
  const paused = await player.getState();
  // Asked again for what is already so.
  await player.pause();
  await sleep(1000);
  const still = await player.getState();
  say('paused', { afterSeek, paused, still, statuses: statuses(mark) });

  // Twice as fast, as the player itself says, and then as it was again.
  await player.setSpeed(2);
  await sleep(600);
  const fast = await player.getState();
  await player.setSpeed(1);
  await sleep(600);
  say('speed', { fast, slow: await player.getState() });

  // The sleep timer pauses the audio after its time, and the state says that the timer did it.
  mark = states.length;
  await player.play();
  await sleep(1000);
  await player.sleepAfter(2000);
  // Told at once, with what is left of the timer.
  const timing = states.slice(mark).find((state) => state.sleepMs > 0);
  const slept = await waitFor('paused', mark);
  say('slept', { timing, slept, statuses: statuses(mark) });

  mark = states.length;
  await player.stop();
  // Nothing left to stop: an answer all the same.
  await player.stop();
  await sleep(600);
  say('stopped', { state: await player.getState(), statuses: statuses(mark) });
  // The test looks at what the system shows before the page loads anything again.
  await go('after-stop');

  let missing;
  try {
    await player.load({ url: location.origin + '/missing.wav' });
    missing = { failed: false };
  } catch (error) {
    missing = { failed: true, message: error.message, state: await player.getState() };
  }
  say('missing', missing);

  say('done', {});
</script>
`;

// Copies what the page needs next to it: itself, and the packages its import map names.
const LIB_BUILD = `import { copyFile, cp, mkdir } from 'node:fs/promises';

await mkdir('dist/vendor', { recursive: true });
await cp('public', 'dist', { recursive: true });
await copyFile('node_modules/@gyo-framework/bridge/dist/index.js', 'dist/vendor/bridge.js');
for (const name of ${JSON.stringify(PLUGINS)}) {
  await copyFile('node_modules/@gyo-community/' + name + '/dist/index.js', 'dist/vendor/' + name + '.js');
}
`;

/** A tone as a WAV file: 16-bit PCM, one channel, what every device decodes. */
function tone(seconds: number): Buffer {
  const rate = 22050;
  const samples = seconds * rate;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples * 2, 40);
  for (let at = 0; at < samples; at++) {
    wav.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * at) / rate) * 6000), 44 + at * 2);
  }
  return wav;
}

let tempDir: string;
let projectDir: string;
let server: http.Server;
let audio: Buffer;
let short: Buffer;

/** The step the page may go on from. It is taken by the first request that asks for it. */
let released = '';

const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A port nothing listens on. */
async function freePort(): Promise<number> {
  const probe = http.createServer();
  await new Promise((resolve) => probe.listen(0, resolve));
  const address = probe.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

/** Serves the built page, the tone as an audio server does (in the ranges asked for), and answers the page when it may go on. */
function serve(directory: string, port: number): Promise<void> {
  server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname === '/continue') {
      const go = url.searchParams.get('after') === released;
      if (go) released = '';
      response.writeHead(go ? 204 : 404).end();
      return;
    }
    if (url.pathname === '/tone.wav') {
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
      const from = range ? Number(range[1]) : 0;
      const to =
        range && range[2] ? Math.min(Number(range[2]), audio.length - 1) : audio.length - 1;
      response.writeHead(range ? 206 : 200, {
        'Content-Type': 'audio/wav',
        'Content-Length': to - from + 1,
        'Accept-Ranges': 'bytes',
        ...(range ? { 'Content-Range': `bytes ${from}-${to}/${audio.length}` } : {}),
      });
      response.end(audio.subarray(from, to + 1));
      return;
    }
    if (url.pathname === '/short.wav') {
      response.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': short.length,
        'Accept-Ranges': 'bytes',
      });
      response.end(short);
      return;
    }
    if (url.pathname === '/missing.wav') {
      response.writeHead(404).end();
      return;
    }
    const file = path.join(directory, url.pathname === '/' ? 'index.html' : url.pathname);
    if (!file.startsWith(directory)) {
      response.writeHead(403).end();
      return;
    }
    fs.readFile(file).then(
      (body) => {
        response
          .writeHead(200, {
            'Content-Type': file.endsWith('.html')
              ? 'text/html; charset=utf-8'
              : file.endsWith('.js')
                ? 'text/javascript; charset=utf-8'
                : 'application/octet-stream',
          })
          .end(body);
      },
      () => response.writeHead(404).end()
    );
  });
  return new Promise((resolve) => server.listen(port, '0.0.0.0', resolve));
}

/** An emulator comes first: it reaches this machine as 10.0.2.2. */
const device = adbDeviceIds()[0];

/** `it`, or a variant that skips with the reason folded into the test name. */
function itUnless(reason: string): jest.It {
  if (!reason) return it;
  return ((name: string, fn?: jest.ProvidesCallback, timeout?: number) =>
    it.skip(`${name} — ${reason}`, fn, timeout)) as unknown as jest.It;
}

const itIfDevice: jest.It = itUnless(!device ? 'No Android device connected' : '');

/** What the device printed for the page. */
async function deviceLog(): Promise<string> {
  const result = await exec(`adb -s ${device} shell logcat -d -v brief -s WebView-Console:I`);
  return result.stdout;
}

/** What the page reported for `name`, once it has. */
async function pageResult(name: string, timeoutMs = 60_000): Promise<Record<string, unknown>> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const match = (await deviceLog()).match(new RegExp(`E2E-AUDIO ${name} (\\{.*\\})`));
    if (match) {
      return JSON.parse(match[1]) as Record<string, unknown>;
    }
    await settle(1_000);
  }
  throw new Error(
    `The page did not report "${name}" within ${timeoutMs}ms:\n${(await deviceLog()).slice(-2000)}`
  );
}

/** A key pressed on the device, as `adb shell input` presses it. */
async function press(key: string): Promise<void> {
  await exec(`adb -s ${device} shell input keyevent ${key}`);
}

/** How the system lists the playback service: in the foreground while it plays, or not. */
async function serviceIsForeground(): Promise<boolean> {
  const result = await exec(`adb -s ${device} shell dumpsys activity services ${PACKAGE_NAME}`);
  return /isForeground=true/.test(result.stdout);
}

/** Whether the app has a notification up: the one of the media session while there is audio to control. */
async function hasNotification(): Promise<boolean> {
  const result = await exec(`adb -s ${device} shell dumpsys notification --noredact`);
  return new RegExp(`pkg=${PACKAGE_NAME}\\b`).test(result.stdout);
}

/** How the system lists the sessions of the app: playing, or not. */
async function sessionIsPlaying(): Promise<boolean> {
  const result = await exec(`adb -s ${device} shell dumpsys media_session`);
  const mine = result.stdout.slice(result.stdout.indexOf(`package=${PACKAGE_NAME}`));
  return /state=PLAYING\(3\)/.test(mine);
}

async function writeWebApp(libPath: string): Promise<void> {
  await fs.outputJson(path.join(libPath, 'package.json'), {
    name: 'e2e-lib',
    version: '1.0.0',
    private: true,
    scripts: { build: 'node build.mjs' },
  });
  await fs.outputFile(path.join(libPath, 'build.mjs'), LIB_BUILD);
  await fs.outputFile(path.join(libPath, 'public', 'index.html'), PAGE);

  // Installed the way npm link, pnpm and workspaces install: as symlinks.
  await fs.ensureDir(path.join(libPath, 'node_modules', '@gyo-community'));
  for (const name of PLUGINS) {
    await fs.symlink(
      path.join(ROOT_DIR, 'plugins', name),
      path.join(libPath, 'node_modules', '@gyo-community', name)
    );
  }
  await fs.ensureDir(path.join(libPath, 'node_modules', '@gyo-framework'));
  await fs.symlink(
    path.join(ROOT_DIR, 'bridge'),
    path.join(libPath, 'node_modules', '@gyo-framework', 'bridge')
  );
}

beforeAll(async () => {
  // Nothing to run without a device.
  if (!device) return;
  await exec(`adb -s ${device} uninstall ${PACKAGE_NAME} || true`);

  // The page imports the built packages.
  for (const directory of [
    path.join(ROOT_DIR, 'bridge'),
    ...PLUGINS.map((name) => path.join(ROOT_DIR, 'plugins', name)),
  ]) {
    const built = await exec('npm run build', { cwd: directory, timeout: 120_000 });
    expect(built.exitCode).toBe(0);
  }

  tempDir = await createTempDir('gyo-e2e-audio-');
  projectDir = path.join(tempDir, PROJECT_NAME);
  console.log(`[e2e:audio] Temp dir: ${tempDir}`);

  const created = await execCLI(['create', PROJECT_NAME], { cwd: tempDir, timeout: 180_000 });
  expect(created.exitCode).toBe(0);

  await writeWebApp(path.join(projectDir, 'lib'));

  // A device is given this machine's LAN address, which gyo finds for a localhost url.
  const port = await freePort();
  const address = `http://10.0.2.2:${port}`;
  const configured = await execCLI(['config', 'set', 'profiles.development.serverUrl', address], {
    cwd: projectDir,
  });
  expect(configured.exitCode).toBe(0);

  const built = await execCLI(['build', 'android'], { cwd: projectDir, timeout: BUILD_TIMEOUT_MS });
  if (built.exitCode !== 0) {
    console.log(stripAnsi(built.stdout).slice(-4000));
    console.log(built.stderr.slice(-2000));
  }
  expect(built.exitCode).toBe(0);

  audio = tone(TONE_SECONDS);
  short = tone(SHORT_SECONDS);
  await serve(path.join(projectDir, 'lib', 'dist'), port);
}, BUILD_TIMEOUT_MS + 180_000);

afterAll(async () => {
  if (device) {
    // A step that failed may have left the device asleep.
    await exec(`adb -s ${device} shell input keyevent KEYCODE_WAKEUP || true`).catch(() => {});
    await exec(`adb -s ${device} uninstall ${PACKAGE_NAME} || true`).catch(() => {});
  }
  if (server) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
  if (tempDir) {
    await cleanupDir(tempDir);
  }
}, 60_000);

describe('E2E Device: audio that goes on in the background', () => {
  // Every step needs the one before it on the device: after a failure the
  // rest would only wait for what is not coming.
  let failedAt = '';
  let stepPassed = false;

  afterEach(() => {
    if (!stepPassed && !failedAt) {
      failedAt = String(expect.getState().currentTestName);
    }
    stepPassed = false;
  });

  const needsEarlierSteps = () => {
    if (failedAt) {
      throw new Error(`Not run: "${failedAt}" failed first.`);
    }
  };

  itIfDevice(
    'should install the app and load the page',
    async () => {
      const installed = await exec(
        `adb -s ${device} install -r ${projectDir}/android/app/build/outputs/apk/debug/app-debug.apk`,
        { timeout: 120_000 }
      );
      expect(installed.exitCode).toBe(0);

      await exec(`adb -s ${device} logcat -c`);
      const started = await exec(
        `adb -s ${device} shell am start -n ${PACKAGE_NAME}/.MainActivity`
      );
      expect(started.exitCode).toBe(0);

      expect(await pageResult('available')).toEqual({ available: true });
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should start with nothing loaded',
    async () => {
      needsEarlierSteps();
      expect(await pageResult('initial')).toEqual({
        status: 'idle',
        reason: 'stop',
        positionMs: 0,
        durationMs: -1,
        url: '',
        speed: 1,
        sleepMs: 0,
      });
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should load the audio and tell the page it can play',
    async () => {
      needsEarlierSteps();
      const loaded = (await pageResult('loaded')) as {
        loaded: Record<string, unknown>;
        statuses: string[];
      };

      // Loaded paused, at its start, with its length known.
      expect(loaded.loaded).toEqual({
        status: 'paused',
        reason: 'load',
        positionMs: 0,
        durationMs: TONE_SECONDS * 1000,
        url: expect.stringMatching(/^http:\/\/10\.0\.2\.2:\d+\/tone\.wav$/),
        speed: 1,
        sleepMs: 0,
      });
      expect(loaded.statuses[0]).toBe('loading');
      expect(loaded.statuses.at(-1)).toBe('paused');
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should play, telling the page where it is',
    async () => {
      needsEarlierSteps();
      const played = (await pageResult('played')) as {
        statuses: string[];
        count: number;
        neverBackwards: boolean;
        last: { status: string; reason: string; positionMs: number };
      };

      // Three seconds, at most four times a second, never a position taken back.
      expect(played.statuses.at(-1)).toBe('playing');
      expect(played.count).toBeGreaterThanOrEqual(8);
      expect(played.count).toBeLessThanOrEqual(20);
      expect(played.neverBackwards).toBe(true);
      expect(played.last).toMatchObject({ status: 'playing', reason: 'play' });
      expect(played.last.positionMs).toBeGreaterThanOrEqual(2000);
      expect(played.last.positionMs).toBeLessThanOrEqual(4000);
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should go on playing behind another app and with the screen off',
    async () => {
      needsEarlierSteps();
      await press('KEYCODE_HOME');
      await press('KEYCODE_SLEEP');
      await settle(3_000);

      // The service of the player is in the foreground, with the media notification up and the session of the app
      // the one playing.
      expect(await serviceIsForeground()).toBe(true);
      expect(await hasNotification()).toBe(true);
      expect(await sessionIsPlaying()).toBe(true);

      // Longer than the minute after which Android freezes an app it counts as cached.
      await settle(AWAY_MS);
      expect(await sessionIsPlaying()).toBe(true);

      await press('KEYCODE_WAKEUP');
      await exec(`adb -s ${device} shell wm dismiss-keyguard`);
      await exec(`adb -s ${device} shell am start -n ${PACKAGE_NAME}/.MainActivity`);
      released = 'background';

      const away = (await pageResult('background', 30_000)) as {
        count: number;
        statuses: string[];
        maxGapMs: number;
        advancedMs: number;
      };

      // Told all along, and never anything but playing.
      expect(away.statuses).toEqual(['playing']);
      expect(away.count).toBeGreaterThanOrEqual(AWAY_MS / 1000);
      expect(away.maxGapMs).toBeLessThan(5_000);
      expect(away.advancedMs).toBeGreaterThanOrEqual(AWAY_MS * 0.8);
      stepPassed = true;
    },
    AWAY_MS + 120_000
  );

  itIfDevice(
    'should follow the controls of the system, telling the page',
    async () => {
      needsEarlierSteps();
      released = 'remote-pause';
      await settle(1_500);
      await press('KEYCODE_MEDIA_PAUSE');
      expect(await pageResult('remote-paused')).toMatchObject({
        status: 'paused',
        reason: 'pause',
      });

      released = 'remote-play';
      await settle(1_500);
      await press('KEYCODE_MEDIA_PLAY');
      expect(await pageResult('remote-played')).toMatchObject({
        status: 'playing',
        reason: 'play',
      });
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should load another audio while one plays, and answer for the new one',
    async () => {
      needsEarlierSteps();
      const swapped = (await pageResult('swapped')) as {
        loaded: { status: string; positionMs: number; durationMs: number; url: string };
        statuses: string[];
      };

      // Not the audio that was ready before it: another length, from its start.
      expect(swapped.loaded).toEqual({
        status: 'paused',
        reason: 'load',
        positionMs: 0,
        durationMs: SHORT_SECONDS * 1000,
        url: expect.stringMatching(/^http:\/\/10\.0\.2\.2:\d+\/short\.wav$/),
        speed: 1,
        sleepMs: 0,
      });
      expect(swapped.statuses).toContain('loading');
      expect(swapped.statuses.at(-1)).toBe('paused');
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should seek and pause where the page asks',
    async () => {
      needsEarlierSteps();
      const paused = (await pageResult('paused')) as {
        afterSeek: { status: string; positionMs: number };
        paused: { status: string; positionMs: number };
        still: { status: string; positionMs: number };
        statuses: string[];
      };

      // Ten seconds in, and then no further.
      expect(paused.afterSeek.positionMs).toBeGreaterThanOrEqual(10_000);
      expect(paused.afterSeek.positionMs).toBeLessThan(11_000);
      expect(paused.statuses.at(-1)).toBe('paused');
      expect(paused.paused.status).toBe('paused');
      // Never a position taken back: the player's own is a little behind the clock once paused.
      expect(paused.paused.positionMs).toBeGreaterThanOrEqual(paused.afterSeek.positionMs);
      expect(paused.still.status).toBe('paused');
      expect(paused.still.positionMs).toBe(paused.paused.positionMs);
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should play at the speed the page asks for',
    async () => {
      needsEarlierSteps();
      const speed = (await pageResult('speed')) as {
        fast: { speed: number; status: string };
        slow: { speed: number; status: string };
      };

      expect(speed.fast.speed).toBe(2);
      expect(speed.slow.speed).toBe(1);
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should pause by the sleep timer, telling the page that the timer did it',
    async () => {
      needsEarlierSteps();
      const sleep = (await pageResult('slept')) as {
        timing?: { status: string; sleepMs: number };
        slept: { status: string; reason: string; sleepMs: number };
        statuses: string[];
      };

      // Told with the timer set, and then paused by it, with nothing left of the timer.
      expect(sleep.timing).toMatchObject({ status: 'playing' });
      expect(sleep.timing?.sleepMs).toBeGreaterThan(1500);
      expect(sleep.timing?.sleepMs).toBeLessThanOrEqual(2000);
      expect(sleep.slept).toMatchObject({ status: 'paused', reason: 'sleep', sleepMs: 0 });
      expect(sleep.statuses.filter((status) => status === 'paused')).toHaveLength(1);
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should stop and unload, leaving the foreground',
    async () => {
      needsEarlierSteps();
      const stopped = (await pageResult('stopped')) as {
        state: Record<string, unknown>;
        statuses: string[];
      };

      expect(stopped.state).toEqual({
        status: 'idle',
        reason: 'stop',
        positionMs: 0,
        durationMs: -1,
        url: '',
        speed: 1,
        sleepMs: 0,
      });
      expect(stopped.statuses.at(-1)).toBe('idle');
      // Nothing plays and nothing is loaded: the notification is gone and the service is no longer in the foreground.
      expect(await hasNotification()).toBe(false);
      expect(await serviceIsForeground()).toBe(false);
      expect(await sessionIsPlaying()).toBe(false);
      released = 'after-stop';
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should fail an audio the server does not have, telling the page why',
    async () => {
      needsEarlierSteps();
      const missing = (await pageResult('missing')) as {
        failed: boolean;
        message?: string;
        state: { status: string; url: string; error?: string };
      };

      expect(missing.failed).toBe(true);
      expect(missing.message).toContain('404');
      expect(missing.state.status).toBe('error');
      expect(missing.state.url).toMatch(/\/missing\.wav$/);
      expect(missing.state.error).toContain('404');
      stepPassed = true;
    },
    180_000
  );

  itIfDevice(
    'should come to its end',
    async () => {
      needsEarlierSteps();
      expect(await pageResult('done')).toEqual({});
      stepPassed = true;
    },
    180_000
  );
});

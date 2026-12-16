import * as path from 'path';
import fs from 'fs-extra';
import { execCLI, exec, createTempDir, cleanupDir, itIfAndroidSdk, stripAnsi } from './helpers';

// The unit tests mock the file system and nothing else compiles Kotlin: this
// is the only place where the generated Android project is built with every
// official plugin in it, and where the JVM tests of the Android modules run.
// It found four compile errors in plugins that had never been compiled.
// It is also where Gradle is asked for the version itself: a build script that
// reads gyo.config.json the wrong way builds the version it saw first.
const ROOT_DIR = path.resolve(__dirname, '../..');
const PROJECT_NAME = 'e2e-android-app';
const GRADLE_TIMEOUT_MS = 600_000;
/** Where the Android Gradle Plugin merges the manifest of the debug app: 9 writes the first, 8 the second. */
const MERGED_MANIFESTS = ['merged_manifest', 'merged_manifests'].map(
  (dir) => `app/build/intermediates/${dir}/debug/processDebugMainManifest/AndroidManifest.xml`
);

interface LocalPlugin {
  name: string;
  dir: string;
}

/** Every package under plugins/ that brings an Android module. */
async function localPlugins(): Promise<LocalPlugin[]> {
  const pluginsDir = path.join(ROOT_DIR, 'plugins');
  const plugins: LocalPlugin[] = [];

  for (const entry of await fs.readdir(pluginsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(pluginsDir, entry.name);
    const pkgJsonPath = path.join(dir, 'package.json');
    if (!(await fs.pathExists(pkgJsonPath))) continue;

    const pkgJson = await fs.readJson(pkgJsonPath);
    if (pkgJson.gyo?.android) {
      plugins.push({ name: pkgJson.name as string, dir });
    }
  }

  return plugins.sort((a, b) => a.name.localeCompare(b.name));
}

let tempDir: string;
let projectDir: string;
let androidDir: string;
let plugins: LocalPlugin[];
/** app/build.gradle as `gyo create` writes it. */
let gradleAsCreated: string;

/** Names version `name` and version code `code` in gyo.config.json; no code leaves the field out. */
async function setVersion(name: string, code?: number): Promise<void> {
  const file = path.join(projectDir, 'gyo.config.json');
  const config: { version: string; platforms: { android: { versionCode?: number } } } =
    await fs.readJson(file);
  config.version = name;
  if (code === undefined) {
    delete config.platforms.android.versionCode;
  } else {
    config.platforms.android.versionCode = code;
  }
  await fs.writeJson(file, config, { spaces: 2 });
}

/** versionCode and versionName of the manifest Gradle merged for the debug app. */
async function manifestVersion(): Promise<{ code: string; name: string }> {
  let manifest: string | undefined;
  for (const file of MERGED_MANIFESTS) {
    if (await fs.pathExists(path.join(androidDir, file))) {
      manifest = await fs.readFile(path.join(androidDir, file), 'utf-8');
    }
  }
  if (manifest === undefined) {
    throw new Error(
      `Gradle left no merged debug manifest in app/build/intermediates of ${androidDir}`
    );
  }
  return {
    code: manifest.match(/android:versionCode="([^"]*)"/)?.[1] ?? '',
    name: manifest.match(/android:versionName="([^"]*)"/)?.[1] ?? '',
  };
}

/** Runs what merges the debug manifest: Gradle configures the app and writes the version into it. */
function mergeManifest(...options: string[]): Promise<{ exitCode: number; stdout: string }> {
  return exec(`./gradlew :app:processDebugMainManifest --console=plain ${options.join(' ')}`, {
    cwd: androidDir,
    timeout: GRADLE_TIMEOUT_MS,
  });
}

/** `app/build.gradle` as gyo 0.4.0 left it: the version as two literal lines, naming another version, where the template reads gyo.config.json. */
function buildGradleOfGyo04(template: string): string {
  const first = template.indexOf('        // The version is read from gyo.config.json');
  const last = template.indexOf('\n', template.indexOf('        versionName = gyoConfig.version'));
  const literal = [
    '// versionCode and versionName follow gyo.config.json; `gyo build` and',
    '// `gyo run` rewrite these two lines.',
    'versionCode = 40000',
    'versionName = "4.0.0"',
  ]
    .map((line) => `        ${line}`)
    .join('\n');
  return `${template.slice(0, first)}${literal}${template.slice(last)}`;
}

beforeAll(async () => {
  plugins = await localPlugins();
  tempDir = await createTempDir('gyo-e2e-android-');
  projectDir = path.join(tempDir, PROJECT_NAME);
  androidDir = path.join(projectDir, 'android');
  console.log(`[e2e:android] Temp dir: ${tempDir}`);

  const created = await execCLI(['create', PROJECT_NAME], { cwd: tempDir });
  expect(created.exitCode).toBe(0);
  gradleAsCreated = await fs.readFile(path.join(androidDir, 'app/build.gradle'), 'utf-8');

  // Installed the way npm link, pnpm and workspaces install: as symlinks.
  for (const plugin of plugins) {
    // Under the package's own scope, as npm would put it.
    const link = path.join(projectDir, 'lib', 'node_modules', ...plugin.name.split('/'));
    await fs.ensureDir(path.dirname(link));
    await fs.symlink(plugin.dir, link);
  }

  const installed = await execCLI(['install'], { cwd: projectDir });
  console.log(stripAnsi(installed.stdout));
  expect(installed.exitCode).toBe(0);
}, 120_000);

afterAll(async () => {
  // `gyo build` starts a Gradle daemon; the suite leaves none behind.
  await exec('./gradlew --stop', { cwd: androidDir }).catch(() => undefined);
  await cleanupDir(tempDir);
}, 60_000);

describe('E2E Android: plugins as Gradle modules', () => {
  it('should include every official plugin as a module', async () => {
    const settings = await fs.readFile(
      path.join(projectDir, 'android', 'gyo.settings.gradle'),
      'utf-8'
    );

    expect(plugins.length).toBeGreaterThan(0);
    for (const { name } of plugins) {
      expect(settings).toContain(`projectDir = file('`);
      expect(settings).toMatch(new RegExp(`^include ':gyo-plugin-${name.split('/')[1]}'$`, 'm'));
    }
  });

  itIfAndroidSdk()(
    'should build the app with every official plugin in it, and pass the JVM tests of the modules',
    async () => {
      const result = await exec(
        './gradlew :app:assembleDebug testDebugUnitTest --no-daemon --console=plain',
        {
          cwd: androidDir,
          timeout: GRADLE_TIMEOUT_MS,
        }
      );

      if (result.exitCode !== 0) {
        console.log(result.stdout.slice(-6000));
        console.log(result.stderr.slice(-2000));
      }

      expect(result.exitCode).toBe(0);
      expect(
        await fs.pathExists(path.join(androidDir, 'app/build/outputs/apk/debug/app-debug.apk'))
      ).toBe(true);
    },
    GRADLE_TIMEOUT_MS + 120_000
  );
});

// app/build.gradle reads the version from gyo.config.json itself. Gradle is
// what has to get that right, so it is asked here and not in a unit test.
describe('E2E Android: the version from gyo.config.json', () => {
  itIfAndroidSdk()(
    'should put the version and the version code of gyo.config.json into the manifest',
    async () => {
      await setVersion('3.15.0', 73);

      const result = await mergeManifest();
      if (result.exitCode !== 0) {
        console.log(result.stdout.slice(-6000));
      }

      expect(result.exitCode).toBe(0);
      expect(await manifestVersion()).toEqual({ code: '73', name: '3.15.0' });
    },
    GRADLE_TIMEOUT_MS
  );

  itIfAndroidSdk()(
    'should build 1 as the version code when gyo.config.json gives none',
    async () => {
      await setVersion('3.15.0');

      const result = await mergeManifest();
      if (result.exitCode !== 0) {
        console.log(result.stdout.slice(-6000));
      }

      expect(result.exitCode).toBe(0);
      expect(await manifestVersion()).toEqual({ code: '1', name: '3.15.0' });
    },
    GRADLE_TIMEOUT_MS
  );

  // The file is read through Gradle for this: a plain read leaves a stored
  // configuration cache standing, with the version it saw first.
  itIfAndroidSdk()(
    'should build the version gyo.config.json holds now, with the configuration cache on',
    async () => {
      await setVersion('1.0.0', 5);
      expect((await mergeManifest('--configuration-cache')).exitCode).toBe(0);
      expect(await manifestVersion()).toEqual({ code: '5', name: '1.0.0' });

      await setVersion('2.0.0', 7);
      expect((await mergeManifest('--configuration-cache')).exitCode).toBe(0);

      expect(await manifestVersion()).toEqual({ code: '7', name: '2.0.0' });
    },
    GRADLE_TIMEOUT_MS
  );

  itIfAndroidSdk()(
    'should give a project made by gyo 0.4.0 the version lines of the template, and build the version of gyo.config.json',
    async () => {
      await setVersion('3.15.0', 73);
      await fs.writeFile(
        path.join(androidDir, 'app/build.gradle'),
        buildGradleOfGyo04(gradleAsCreated)
      );

      const built = await execCLI(['build', 'android'], {
        cwd: projectDir,
        timeout: GRADLE_TIMEOUT_MS,
      });
      if (built.exitCode !== 0) {
        console.log(stripAnsi(built.stdout).slice(-6000));
        console.log(stripAnsi(built.stderr).slice(-2000));
      }

      expect(built.exitCode).toBe(0);
      expect(await fs.readFile(path.join(androidDir, 'app/build.gradle'), 'utf-8')).toBe(
        gradleAsCreated
      );
      expect(stripAnsi(built.stdout)).toContain(
        'app/build.gradle now reads its version from gyo.config.json, as a project made by gyo 0.5.0 does. Commit it.'
      );
      expect(await manifestVersion()).toEqual({ code: '73', name: '3.15.0' });
    },
    GRADLE_TIMEOUT_MS + 120_000
  );
});

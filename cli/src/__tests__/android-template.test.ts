import fs from 'fs-extra';
import { createTestProject } from './helpers/project';
import type { TestProject } from './helpers/project';

// `utils/paths` reads import.meta.url, which Jest's CommonJS transform cannot run. Point it at the real templates instead.
jest.mock('../utils/paths', () => ({
  getTemplatesPath: () => jest.requireActual('path').join(__dirname, '../../templates'),
}));

// The spinner writes to the terminal, and is ESM-only.
jest.mock('ora', () => () => ({
  start: jest.fn(),
  stop: jest.fn(),
  succeed: jest.fn(),
  fail: jest.fn(),
  warn: jest.fn(),
}));

// The Android shell is Kotlin, which no Jest test can run. What it hands to
// the page is JavaScript: that is read from the project `gyo create` writes
// and run here. The rest of the shell is only asserted where a wrong line
// has been shipped before.
describe('Android shell', () => {
  let project: TestProject;

  const read = (...segments: string[]): string =>
    fs.readFileSync(project.android(...segments), 'utf-8');
  const activity = (): string => read('app/src/main/java/com/example/demo_app/MainActivity.kt');

  beforeEach(async () => {
    project = await createTestProject();
  });

  afterEach(() => project.remove());

  describe('the back button', () => {
    /** The page's `window`, as far as the script is concerned: where the event goes and who hears it. */
    let page: EventTarget;

    /** Where in the script the shell puts the WebView's own answer about its history. */
    const CAN_GO_BACK = '${webView.canGoBack()}';

    beforeEach(() => {
      page = new EventTarget();
      Object.assign(globalThis, { window: page });
    });

    afterEach(() => {
      delete (globalThis as { window?: unknown }).window;
    });

    /** Runs what the shell asks the page when Back is pressed; true when the page takes it. */
    function askThePage(canGoBack = false): unknown {
      const script = activity().match(/askThePageAboutBack\(\)[^\n]*= """([\s\S]*?)"""/)?.[1];
      if (script === undefined) {
        throw new Error('The shell does not ask the page about Back');
      }
      // With the WebView's answer where the shell puts it. Then as a script, for its
      // completion value: that is what evaluateJavascript hands back.
      return (0, eval)(script.replace(CAN_GO_BACK, String(canGoBack)));
    }

    it('should leave the press to the app when nothing on the page takes it', () => {
      expect(askThePage()).toBe(false);
    });

    it('should let the page take the back press, as a modal that must stay open does', () => {
      const stay = (event: Event): void => event.preventDefault();
      page.addEventListener('gyo:backbutton', stay);

      expect(askThePage()).toBe(true);

      page.removeEventListener('gyo:backbutton', stay);
    });

    it('should tell the page with a cancelable event on window, and whether it can go back', () => {
      const heard: CustomEvent[] = [];
      const listen = (event: Event): void => {
        heard.push(event as CustomEvent);
      };
      page.addEventListener('gyo:backbutton', listen);

      askThePage(true);
      askThePage(false);

      // The page cannot see the history of the WebView: the shell tells it.
      expect(heard.map((event) => [event.type, event.cancelable, event.detail])).toEqual([
        ['gyo:backbutton', true, { canGoBack: true }],
        ['gyo:backbutton', true, { canGoBack: false }],
      ]);
      page.removeEventListener('gyo:backbutton', listen);
    });

    it('should not go back in the page by itself', () => {
      // What Back does in the page is the page's to decide: it closes an overlay or goes
      // back a page itself, told whether it can by the event. The shell only puts the app
      // behind the one in front when the page leaves the press.
      const shell = activity();
      const handler = shell.match(/private val backHandler[\s\S]*?\n {4}}\n/)?.[0] ?? '';

      expect(shell).not.toContain('webView.goBack()');
      expect(shell.match(/webView\.canGoBack\(\)/g)).toHaveLength(1);
      expect(handler).toContain('if (taken != "true") moveTaskToBack(true)');
    });

    it('should not be switched off once it has left the app', () => {
      // Android 12 and later move a launcher activity to the back instead of
      // finishing it. A handler that switched itself off before that stayed
      // off: Back never went back in the page again.
      const handler = activity();

      expect(handler).not.toMatch(/isEnabled\s*=\s*false/);
      expect(handler).toContain('moveTaskToBack(true)');
    });

    it('should animate the back gesture on Android 13 to 15', () => {
      expect(read('app/src/main/AndroidManifest.xml')).toContain(
        'android:enableOnBackInvokedCallback="true"'
      );
    });
  });
});

/* The Playwright adapter behind the import route: cases, skins and viewports from a report. */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { png } from './fixture.js';
import { json, result, shot, test, type Suite, write } from './playwright-report.js';
import { readPlaywright } from '../src/adapters/imports/playwright/index.js';
import { idFrom } from '../src/adapters/imports/playwright/ids.js';

let dir: string;
let app: string;
const options = { generator: 'test', revision: 'r1', name: 'app' };

/** A JSON report the way `--reporter=json` writes it, with attachment paths under `base`. */
function report(base: string): { config: unknown; suites: Suite[] } {
  const at = (rel: string) => join(base, 'test-results', rel);
  return {
    config: { configFile: join(base, 'playwright.config.ts'), rootDir: join(base, 'tests') },
    suites: [
      {
        title: 'checkout.spec.ts',
        file: 'checkout.spec.ts',
        specs: [],
        suites: [
          {
            title: 'Checkout',
            file: 'checkout.spec.ts',
            specs: [
              {
                title: 'empty cart',
                tests: [
                  test('desktop', [
                    result('failed', [shot('screenshot', at('old.png'))], 0),
                    result('passed', [shot('screenshot', at('cart-desktop.png'))], 1),
                  ]),
                  test('phone', [
                    result('failed', [
                      shot('cart-actual.png', at('cart-phone-actual.png')),
                      shot('cart-expected.png', at('cart-phone-expected.png')),
                      shot('cart-diff.png', at('cart-phone-diff.png')),
                      { name: 'video', contentType: 'video/webm', path: at('video.webm') },
                    ]),
                  ]),
                ],
              },
              {
                title: 'paid',
                tests: [
                  test('desktop', [result('passed', [shot('screenshot', at('paid-desktop.png'))])]),
                  test('phone', [result('passed', [])]),
                ],
              },
              { title: 'skipped', tests: [test('desktop', [], 'skipped')] },
            ],
          },
        ],
      },
      {
        title: 'home.spec.ts',
        file: 'home.spec.ts',
        specs: [
          {
            title: 'home',
            tests: [
              test('desktop', [
                result('passed', [
                  shot('screenshot', at('home.png')),
                  { name: 'screenshot', contentType: 'image/jpeg', path: at('home.jpeg') },
                  { name: 'inline', contentType: 'image/png', body: 'iVBORw0KGgo=' },
                ]),
              ]),
            ],
          },
        ],
      },
    ],
  };
}

const config = {
  product: 'Shop',
  projects: { desktop: { viewport: 'desktop', skin: 'light' }, phone: { viewport: 'phone', skin: 'light' } },
};

function writeSuite(base = app) {
  json(join(app, 'beetle-design.playwright.json'), config);
  json(join(app, 'results.json'), report(base));
  const files = ['cart-desktop.png', 'cart-phone-actual.png', 'cart-phone-expected.png', 'cart-phone-diff.png'];
  files.forEach((f, i) => write(join(app, 'test-results', f), png(f.includes('phone') ? 39 : 144, 90, i)));
  write(join(app, 'test-results', 'paid-desktop.png'), png(144, 90, 9));
  write(join(app, 'test-results', 'home.png'), png(144, 120, 10));
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beetle-design-pw-')));
  app = join(dir, 'app');
  mkdirSync(app);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('playwright adapter: JSON report', () => {
  it('turns the last result of each test into shots, cases and notes', async () => {
    writeSuite();
    const { manifest: m, files, notes } = await readPlaywright(app, options);
    expect(m.product).toMatchObject({ name: 'Shop', revision: 'r1', generator: 'test' });
    expect(m.skins).toEqual([{ id: 'light', label: 'Light' }]);
    expect(m.viewports).toEqual([
      { id: 'phone', label: 'Phone', width: 390 },
      { id: 'desktop', label: 'Desktop', width: 1440 },
    ]);
    expect(m.cases).toEqual([
      {
        id: 'checkout.empty-cart',
        section: 'Checkout',
        title: 'Checkout › empty cart',
        status: 'captured',
        expectedViewports: ['desktop', 'phone'],
      },
      {
        id: 'checkout.paid',
        section: 'Checkout',
        title: 'Checkout › paid',
        status: 'captured',
        expectedViewports: ['desktop', 'phone'],
      },
      { id: 'home', section: 'home.spec.ts', title: 'home', status: 'captured', expectedViewports: ['desktop'] },
    ]);
    expect(m.shots.map((s) => [s.id, s.variant, s.file, s.width, s.height])).toEqual([
      ['light:desktop:checkout.empty-cart', '', 'shots/light/desktop/checkout.empty-cart.png', 144, 90],
      ['light:phone:checkout.empty-cart', '', 'shots/light/phone/checkout.empty-cart.png', 39, 90],
      ['light:desktop:checkout.paid', '', 'shots/light/desktop/checkout.paid.png', 144, 90],
      ['light:desktop:home', '', 'shots/light/desktop/home.png', 144, 120],
    ]);
    // The failed comparison: the expected image is the shot, this run's actual and diff its evidence.
    expect(m.shots[1]?.evidence).toEqual({
      actual: 'shots/light/phone/checkout.empty-cart.actual.png',
      diff: 'shots/light/phone/checkout.empty-cart.diff.png',
    });
    expect(files.find((f) => f.path === m.shots[1]?.file)?.source).toEqual({
      file: join(app, 'test-results', 'cart-phone-expected.png'),
    });
    expect([m.scans, m.findings, m.boards]).toEqual([[], [], []]);
    expect(files).toHaveLength(7);
    expect(notes).toEqual([
      '3 cases and 4 shots from results.json.',
      '1 test failed in at least one project.',
      "1 screenshot comparison failed: the expected image is the shot, this run's images its evidence.",
      'Left out 1 JPEG screenshot; Beetle Design takes PNG only.',
      'Left out 1 PNG attachment stored inside the report, not as files.',
      'No accessibility scans: every shot counts as not scanned.',
    ]);
  });

  it('finds attachments of a report written elsewhere, for example on CI', async () => {
    writeSuite('/home/runner/work/shop');
    const { manifest } = await readPlaywright(app, options);
    expect(manifest.shots).toHaveLength(4);
  });

  it('finds attachments when the archive holds only the folder the report was written to', async () => {
    // Made in a container: the config is /repo/web/visual, the report and its results are in
    // /repo/web/visual/dist, and the archive is the contents of dist/.
    writeSuite();
    const made = report('/repo/web/visual/dist');
    made.config = { configFile: '/repo/web/visual/playwright.config.ts', rootDir: '/repo/web/visual/specs' };
    // The reporter's outputFile is report.json there, and no config names it.
    rmSync(join(app, 'beetle-design.playwright.json'));
    rmSync(join(app, 'results.json'));
    json(join(app, 'report.json'), made);
    const { manifest } = await readPlaywright(app, options);
    expect(manifest.shots).toHaveLength(4);
  });

  it('does not take a lone JSON file that is not a report for one', async () => {
    write(join(app, 'tests', 'home.spec.ts-snapshots', 'home-chromium-linux.png'), png(144, 90, 1));
    json(join(app, 'package.json'), { name: 'shop' });
    const { manifest } = await readPlaywright(app, options);
    expect(manifest.shots).toHaveLength(1);
  });

  it('makes each project a skin and each screenshot width a viewport when there is no config', async () => {
    writeSuite();
    rmSync(join(app, 'beetle-design.playwright.json'));
    const { manifest } = await readPlaywright(app, options);
    expect(manifest.product.name).toBe('app');
    // Tests that ran are not a list of what should exist.
    expect(manifest.caseList).toBe(false);
    expect(manifest.skins).toEqual([
      { id: 'desktop', label: 'desktop' },
      { id: 'phone', label: 'phone' },
    ]);
    expect(manifest.viewports).toEqual([
      { id: '39px', label: '39 px', width: 39 },
      { id: '144px', label: '144 px', width: 144 },
    ]);
  });
});

describe('playwright adapter: snapshot folders', () => {
  beforeEach(() => {
    const snaps = join(app, 'tests', 'home.spec.ts-snapshots');
    write(join(snaps, 'home-chromium-linux.png'), png(144, 90, 1));
    write(join(snaps, 'home-Mobile-Safari-linux.png'), png(39, 90, 2));
    write(join(snaps, 'home-chromium-darwin.png'), png(144, 90, 3));
    write(join(snaps, 'menu-open-chromium-linux.png'), png(144, 90, 4));
    write(join(snaps, 'home.aria.yml'), '- heading "Home"');
    write(join(app, 'node_modules', 'x', 'a.spec.ts-snapshots', 'x-chromium-linux.png'), 'not read');
  });

  it('reads <name>-<project>-<platform>.png and keeps the chosen platform', async () => {
    json(join(app, 'beetle-design.playwright.json'), {
      platform: 'linux',
      projects: {
        chromium: { viewport: 'desktop', skin: 'light' },
        'Mobile Safari': { viewport: 'phone', skin: 'light' },
      },
    });
    const { manifest: m, notes } = await readPlaywright(app, options);
    expect(m.cases.map((c) => [c.id, c.section, c.expectedViewports])).toEqual([
      ['home', 'tests/home.spec.ts', ['desktop', 'phone']],
      ['menu-open', 'tests/home.spec.ts', ['desktop']],
    ]);
    expect(m.shots.map((s) => s.id)).toEqual(['light:phone:home', 'light:desktop:home', 'light:desktop:menu-open']);
    expect(notes).toEqual([
      '2 cases and 3 shots from snapshot folders.',
      'Left out 1 file in snapshot folders that is not PNG.',
      'Left out 1 snapshot for platforms other than linux.',
      'No accessibility scans: every shot counts as not scanned.',
    ]);
  });

  it('refuses two platforms of one snapshot as the same shot', async () => {
    await expect(readPlaywright(app, options)).rejects.toThrow(
      /home-chromium-linux.png and .*home-chromium-darwin.png are the same shot \(case home, skin chromium, viewport 144px\)/,
    );
  });

  it('refuses a snapshot whose project is not known', async () => {
    write(join(app, 'tests', 'home.spec.ts-snapshots', 'home-tablet-linux.png'), png(80, 90, 5));
    json(join(app, 'beetle-design.playwright.json'), { platform: 'linux' });
    await expect(readPlaywright(app, options)).rejects.toThrow(
      /home-tablet-linux.png names no known Playwright project/,
    );
  });

  it('does not follow a symbolic link to a folder outside', async () => {
    rmSync(join(app, 'tests'), { recursive: true });
    write(join(dir, 'outside', 'a.spec.ts-snapshots', 'a-chromium-linux.png'), png(10, 10));
    symlinkSync(join(dir, 'outside'), join(app, 'linked'));
    await expect(readPlaywright(app, options)).rejects.toThrow(/has no results.json .* and no \*-snapshots folders/);
  });
});

describe('playwright adapter: refusals', () => {
  it('refuses two projects that map to the same viewport and skin', async () => {
    writeSuite();
    json(join(app, 'beetle-design.playwright.json'), {
      projects: { desktop: config.projects.desktop, phone: config.projects.desktop },
    });
    write(join(app, 'test-results', 'cart-phone-actual.png'), png(39, 90));
    const rep = report(app);
    rep.suites[1]!.specs[0]!.tests.push(
      test('phone', [result('passed', [shot('screenshot', join(app, 'test-results', 'home.png'))])]),
    );
    json(join(app, 'results.json'), rep);
    await expect(readPlaywright(app, options)).rejects.toThrow(
      /are the same shot \(case home, skin light, viewport desktop\)/,
    );
  });

  it('refuses an attachment that is not a PNG', async () => {
    writeSuite();
    write(join(app, 'test-results', 'home.png'), 'GIF89a not a png');
    await expect(readPlaywright(app, options)).rejects.toThrow(
      'Attachment "screenshot" of "home" (desktop) is not a PNG file.',
    );
  });

  it('refuses an attachment path or symbolic link that leads outside the folder', async () => {
    writeSuite();
    write(join(dir, 'secret.png'), png(10, 10));
    rmSync(join(app, 'test-results', 'home.png'));
    symlinkSync(join(dir, 'secret.png'), join(app, 'test-results', 'home.png'));
    await expect(readPlaywright(app, options)).rejects.toThrow(
      /leads outside .* every file must stay inside the folder/,
    );
    const rep = report(app);
    rep.suites[1]!.specs[0]!.tests[0]!.results[0] = result('passed', [shot('screenshot', '../secret.png')]);
    json(join(app, 'results.json'), rep);
    await expect(readPlaywright(app, options)).rejects.toThrow(/leads outside/);
  });

  it('refuses a missing attachment, a bad config and a file that is not a report', async () => {
    writeSuite();
    rmSync(join(app, 'test-results', 'home.png'));
    await expect(readPlaywright(app, options)).rejects.toThrow(
      /Attachment "screenshot" of "home" \(desktop\) is not at/,
    );
    json(join(app, 'beetle-design.playwright.json'), { projects: {}, colours: true });
    await expect(readPlaywright(app, options)).rejects.toThrow(
      'beetle-design.playwright.json has an unknown key "colours"',
    );
    json(join(app, 'beetle-design.playwright.json'), { projects: { desktop: { viewport: 'a b', skin: 'x' } } });
    await expect(readPlaywright(app, options)).rejects.toThrow(/project "desktop" has a viewport that is not 1 to 32/);
    rmSync(join(app, 'beetle-design.playwright.json'));
    json(join(app, 'results.json'), { tests: [] });
    await expect(readPlaywright(app, options)).rejects.toThrow('results.json is not a Playwright JSON report');
  });

  it('refuses two tests that become the same case id', async () => {
    writeSuite();
    const rep = report(app);
    rep.suites[1]!.specs.push({
      title: 'Home',
      tests: [test('desktop', [result('passed', [shot('x', join(app, 'test-results', 'home.png'))])])],
    });
    json(join(app, 'results.json'), rep);
    await expect(readPlaywright(app, options)).rejects.toThrow(
      '"home" and "Home" (home.spec.ts) both become case home; rename one.',
    );
  });

  it('refuses a folder with nothing to read', async () => {
    await expect(readPlaywright(app, options)).rejects.toThrow(/has no results.json/);
    await expect(readPlaywright(join(dir, 'nowhere'), options)).rejects.toThrow(/is not a folder/);
  });
});

describe('playwright case ids', () => {
  it('shortens long titles with a hash and names titles without Latin letters by hash', () => {
    const long = idFrom(['a'.repeat(120)], 80);
    expect(long).toMatch(/^a{71}-[0-9a-f]{8}$/);
    expect(idFrom(['購入', '空'], 80)).toMatch(/^case-[0-9a-f]{8}$/);
    expect(idFrom(['Sign in', 'Wrong password!'], 80)).toBe('sign-in.wrong-password');
  });
});

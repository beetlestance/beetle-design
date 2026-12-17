/* The Playwright adapter on standard output: screenshots each test attaches, test.fixme, failed
   comparisons and axe-core scans attached as accessibility-scan-results. */
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { png } from './fixture.js';
import {
  axe,
  fixme,
  json,
  oneFile,
  result,
  scan,
  shot,
  test,
  write,
  type Attachment,
  type Spec,
} from './playwright-report.js';
import { readPlaywright } from '../src/adapters/imports/playwright/index.js';
import { summarize } from '../src/domain/bundle.js';

let dir: string;
const options = { generator: 'test', revision: 'r1', name: 'app' };

/** Writes a PNG of the given size into the folder and returns its attachment. */
function image(name: string, width: number, height = 50, shade = 1): Attachment {
  const path = join(dir, 'results', `${name}-${width}-${shade}.png`);
  write(path, png(width, height, shade));
  return shot(name, path);
}
const passed = (project: string, ...attachments: Attachment[]) => test(project, [result('passed', attachments)]);
function read(specs: Spec[], describe = 'Checkout') {
  json(join(dir, 'report.json'), oneFile('checkout.spec.ts', describe, specs));
  return readPlaywright(dir, options);
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beetle-design-pwr-')));
  mkdirSync(join(dir, 'results'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('playwright report: cases, viewports and variants', () => {
  it('makes a case per test, a viewport per width and variants of several shots at one width', async () => {
    const { manifest: m } = await read([
      { title: 'one shot', tests: [passed('darkroom', image('cart.png', 1440))] },
      {
        title: 'widths',
        tests: [passed('darkroom', image('home.png', 390), image('home.png', 1440, 50, 2), image('home.png', 1280))],
      },
      {
        title: 'menu',
        tests: [passed('darkroom', image('closed.png', 1440), image('open.png', 1440, 50, 3), image('open.png', 390))],
      },
    ]);
    expect(m.cases.map((c) => [c.id, c.section, c.title, c.expectedViewports])).toEqual([
      ['checkout.one-shot', 'Checkout', 'Checkout › one shot', ['desktop']],
      ['checkout.widths', 'Checkout', 'Checkout › widths', ['1280px', 'desktop', 'phone']],
      ['checkout.menu', 'Checkout', 'Checkout › menu', ['desktop', 'phone']],
    ]);
    expect(m.viewports).toEqual([
      { id: 'phone', label: 'Phone', width: 390 },
      { id: '1280px', label: '1,280 px', width: 1280 },
      { id: 'desktop', label: 'Desktop', width: 1440 },
    ]);
    expect(m.skins).toEqual([{ id: 'darkroom', label: 'darkroom' }]);
    expect(m.shots.map((s) => s.id)).toEqual([
      'darkroom:desktop:checkout.one-shot',
      'darkroom:phone:checkout.widths',
      'darkroom:desktop:checkout.widths',
      'darkroom:1280px:checkout.widths',
      'darkroom:desktop:checkout.menu:closed',
      'darkroom:desktop:checkout.menu:open',
      'darkroom:phone:checkout.menu',
    ]);
  });

  it('groups a test without a describe block by its spec file and names widths from the config', async () => {
    json(join(dir, 'beetle-design.playwright.json'), { viewports: { '1280': 'laptop' } });
    const { manifest: m } = await read([{ title: 'home', tests: [passed('light', image('home.png', 1280))] }], '');
    expect(m.cases.map((c) => [c.id, c.section])).toEqual([['home', 'checkout.spec.ts']]);
    expect(m.viewports).toEqual([{ id: 'laptop', label: 'Laptop', width: 1280 }]);
  });
});

describe('playwright report: missing shots and test.fixme', () => {
  it('finds a shot one skin has and another lacks, and turns a fixme into a case with its reason', async () => {
    const { manifest: m, notes } = await read([
      {
        title: 'address refused',
        tests: [passed('scarab', image('a.png', 1440), image('a.png', 390)), passed('darkroom', image('a.png', 390))],
      },
      { title: 'code expired', tests: [fixme('scarab', 'pairing codes do not expire yet'), fixme('darkroom', '')] },
    ]);
    expect(m.skins.map((s) => s.id)).toEqual(['darkroom', 'scarab']);
    expect(m.cases).toEqual([
      {
        id: 'checkout.address-refused',
        section: 'Checkout',
        title: 'Checkout › address refused',
        status: 'captured',
        expectedViewports: ['desktop', 'phone'],
      },
      {
        id: 'checkout.code-expired',
        section: 'Checkout',
        title: 'Checkout › code expired',
        status: 'known-issue',
        expectedViewports: [],
        note: 'pairing codes do not expire yet; no reason given',
      },
    ]);
    // desktop is expected of every skin, and darkroom has none.
    expect(m.shots.filter((s) => s.viewport === 'desktop').map((s) => s.skin)).toEqual(['scarab']);
    expect(notes).toContain('1 case marked test.fixme: not captured, nothing expected.');
  });

  it('leaves a plain skip out and says when a fixme covers some projects only', async () => {
    const { manifest: m, notes } = await read([
      { title: 'skipped', tests: [test('scarab', [result('skipped', [])], 'skipped')] },
      { title: 'half', tests: [passed('scarab', image('h.png', 1440)), fixme('darkroom', 'later')] },
    ]);
    expect(m.cases.map((c) => [c.id, c.status])).toEqual([['checkout.half', 'captured']]);
    expect(notes).toContain('1 test marked test.fixme in some projects only; those projects show it as not captured.');
  });

  it('expects nothing of a skin whose project skipped the test, fixme or plain skip', async () => {
    const { manifest: m } = await read([
      { title: 'both', tests: [passed('scarab', image('b.png', 1440)), passed('darkroom', image('b.png', 1440))] },
      { title: 'fixed later', tests: [passed('scarab', image('f.png', 1440)), fixme('darkroom', 'later')] },
      {
        title: 'scarab only',
        tests: [passed('scarab', image('s.png', 1440)), test('darkroom', [result('skipped', [])], 'skipped')],
      },
    ]);
    expect(m.cases.map((c) => [c.id, c.expectedSkins])).toEqual([
      ['checkout.both', undefined],
      ['checkout.fixed-later', ['scarab']],
      ['checkout.scarab-only', ['scarab']],
    ]);
  });
});

describe('playwright report: failed comparisons', () => {
  it('keeps the expected image as the shot, and an actual alone as the shot without evidence', async () => {
    const parts = (name: string, which: string[]) =>
      which.map((part, i) => image(`${name}-${part}.png`, 1440, 50, i + 1));
    const { manifest: m, notes } = await read([
      { title: 'changed', tests: [test('light', [result('failed', parts('cart', ['expected', 'actual', 'diff']))])] },
      { title: 'new', tests: [test('light', [result('failed', parts('new', ['actual']))])] },
      { title: 'diff only', tests: [test('light', [result('failed', parts('odd', ['diff']))])] },
    ]);
    expect(m.shots.map((s) => [s.id, s.evidence])).toEqual([
      [
        'light:desktop:checkout.changed',
        {
          actual: 'shots/light/desktop/checkout.changed.actual.png',
          diff: 'shots/light/desktop/checkout.changed.diff.png',
        },
      ],
      ['light:desktop:checkout.new', undefined],
    ]);
    expect(notes).toContain('Left out 1 failed comparison with only a diff image.');
  });
});

describe('playwright report: accessibility scans', () => {
  const contrast = (nodes: unknown[]) => ({
    id: 'color-contrast',
    impact: 'serious',
    help: 'Elements must meet minimum color contrast ratio thresholds',
    nodes,
  });
  const node = (extra: object) => ({
    target: ['.search > input'],
    html: '<input class="field">',
    failureSummary: 'Fix any of the following: insufficient contrast',
    ...extra,
  });

  it('links each scan to the screenshot before it and turns nodes into findings with boxes', async () => {
    const results = axe(
      [
        contrast([
          node({ boundingRect: { x: 10, y: 20, width: 30, height: 10 } }),
          node({ target: [['my-app', 'button']], impact: 'critical' }),
          node({ boundingRect: { left: 5, top: 1012, width: 10, height: 10 } }),
          node({ boundingRect: { x: 700, y: 40, width: 100, height: 10 } }),
        ]),
      ],
      720,
    );
    const { manifest: m, notes } = await read([
      {
        title: 'search',
        tests: [passed('light', image('a.png', 1440, 900), scan(results), image('b.png', 1440, 900, 2), scan(axe([])))],
      },
    ]);
    expect(m.scans).toEqual([
      { shot: 'light:desktop:checkout.search:a', tool: 'axe-core 4.10.3' },
      { shot: 'light:desktop:checkout.search:b', tool: 'axe-core 4.10.3' },
    ]);
    expect(m.findings.map((f) => [f.shot, f.impact, f.selector, f.box, f.unmeasured])).toEqual([
      [
        'light:desktop:checkout.search:a',
        'serious',
        '.search > input',
        { x: 20, y: 40, width: 60, height: 20 },
        undefined,
      ],
      [
        'light:desktop:checkout.search:a',
        'critical',
        'my-app >>> button',
        undefined,
        'The scan has no rectangle for this node.',
      ],
      [
        'light:desktop:checkout.search:a',
        'serious',
        '.search > input',
        undefined,
        'The rectangle falls outside the image (top 2,024 px; the screenshot is 900 px tall).',
      ],
      // Partly outside: clipped to the image.
      [
        'light:desktop:checkout.search:a',
        'serious',
        '.search > input',
        { x: 1400, y: 80, width: 40, height: 20 },
        undefined,
      ],
    ]);
    expect(m.findings[0]).toMatchObject({
      tool: 'axe-core 4.10.3',
      rule: 'color-contrast',
      message: 'Fix any of the following: insufficient contrast',
      snippet: '<input class="field">',
    });
    expect(notes).toContain('2 shots of 2 scanned: 4 findings, 2 outlined on the screenshot.');
  });

  it('follows a scan that names its screenshot, and counts one with no screenshot before it', async () => {
    const named = { ...axe([contrast([node({})])]), shot: 'a.png' };
    const { manifest: m, notes } = await read([
      {
        title: 'x',
        tests: [passed('light', scan(axe([])), image('a.png', 1440), image('b.png', 1440, 50, 2), scan(named))],
      },
    ]);
    expect(m.scans).toEqual([{ shot: 'light:desktop:checkout.x:a', tool: 'axe-core 4.10.3' }]);
    expect(m.findings.map((f) => f.shot)).toEqual(['light:desktop:checkout.x:a']);
    expect(notes).toContain('Left out 1 accessibility scan attached before any screenshot.');
  });

  it('reads a scan attached as a file and refuses one that is too large or not JSON', async () => {
    const file = join(dir, 'results', 'scan.json');
    write(file, JSON.stringify(axe([])));
    const asFile: Attachment = { name: 'accessibility-scan-results', contentType: 'application/json', path: file };
    const spec = (a: Attachment) => [{ title: 's', tests: [passed('light', image('a.png', 1440), a)] }];
    expect((await read(spec(asFile))).manifest.scans).toHaveLength(1);
    write(file, 'not json');
    await expect(read(spec(asFile))).rejects.toThrow(
      /^Attachment "accessibility-scan-results" of "Checkout › s" \(light\) is not JSON/,
    );
    const huge = { ...scan({}), body: 'A'.repeat(23 * 1024 * 1024) };
    await expect(read(spec(huge))).rejects.toThrow(/is larger than 16 MiB/);
    await expect(read(spec(scan({ violations: 'none' })))).rejects.toThrow(/is not axe-core results/);
  });
});

describe('playwright report: counts with a skipped skin', () => {
  it('counts nothing missing where a skin skipped the test', async () => {
    const { manifest: m } = await read([
      { title: 'both', tests: [passed('scarab', image('b.png', 1440)), passed('darkroom', image('b.png', 1440))] },
      { title: 'one', tests: [passed('scarab', image('o.png', 1440)), fixme('darkroom', 'later')] },
    ]);
    expect(summarize(m).missingShots).toBe(0);
  });
});

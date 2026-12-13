import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createServer } from 'node:net';
import { png } from '@beetle-design/backend/fixture';
import { testInstallation } from '@beetle-design/backend/installation';
import { client } from '../src/client.js';
import { push } from '../src/push.js';
import { readBeetleLab } from '../src/adapters/beetle-lab/index.js';
import { boardCandidates } from '../src/adapters/beetle-lab/boards.js';
import { parseCases } from '../src/adapters/beetle-lab/cases.js';

let dir: string;
const fixture = join(import.meta.dirname, 'fixtures', 'beetle-lab');

// Baselines as Beetle Lab lays them out; `upgrade-check-current` is captured but not listed,
// `upgrade-settings-draining` (a known issue) has no shot, `overview` lacks its phone shot in darkroom.
const baselines = [
  'scarab/session.visual.ts/session-signed-out-desktop.png',
  'scarab/session.visual.ts/session-signed-out-phone.png',
  'scarab/session.visual.ts/connection-lost-desktop.png',
  'scarab/overview/overview.visual.ts/overview-desktop.png',
  'scarab/overview/overview.visual.ts/overview-phone.png',
  'scarab/settings-states.visual.ts/upgrade-check-current-desktop.png',
  'scarab/runs/list.visual.ts/runs-empty-desktop.png',
  'scarab/runs/pinning.visual.ts/pinning-states-pending-desktop.png',
  'darkroom/overview/overview.visual.ts/overview-desktop.png',
  'darkroom/runs/list.visual.ts/runs-empty-desktop.png',
  'darkroom/notes/README.png',
];

function write(path: string, bytes: Buffer) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'beetle-design-lab-'));
  cpSync(fixture, join(dir, 'visual'), { recursive: true });
  baselines.forEach((path, i) =>
    write(join(dir, 'visual', 'baselines', path), png(path.includes('phone') ? 39 : 144, 90, i)),
  );
  write(join(dir, 'boards', 'overview.png'), png(144, 90, 200));
  write(join(dir, 'boards', 'phone-overview.png'), png(39, 90, 201));
  write(join(dir, 'boards', 'board-runs-empty.png'), png(144, 90, 202));
  write(join(dir, 'boards', 'pinning-pending.png'), png(144, 90, 203));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('Beetle Lab case lists', () => {
  it('reads boards, notes, viewports and statuses, including rows without a board', () => {
    const cases = parseCases(
      [
        '## 1. Session and connection — `specs/session.visual.ts`',
        '- [x] a — Session / Signed out — note one — D P',
        '- [x] b — — Organization from cache — D',
        '- [x] c — — — nothing loaded yet — D',
        '- [!] d — Upgrade / States — has a — dash inside — D T U',
        '- [ ] e — Runs / Empty — D',
        '- [?] f — not a status — D',
      ].join('\n'),
    );
    expect(cases.map((c) => [c.id, c.section, c.status, c.board, c.note, c.viewports.join(' ')])).toEqual([
      ['a', 'Session and connection', 'captured', 'Session / Signed out', 'note one', 'desktop phone'],
      ['b', 'Session and connection', 'captured', '', 'Organization from cache', 'desktop'],
      ['c', 'Session and connection', 'captured', '', 'nothing loaded yet', 'desktop'],
      [
        'd',
        'Session and connection',
        'known-issue',
        'Upgrade / States',
        'has a — dash inside',
        'desktop tablet ultrawide',
      ],
      ['e', 'Session and connection', 'not-written', 'Runs / Empty', '', 'desktop'],
    ]);
  });

  it('names board files the way the gallery does', () => {
    expect(boardCandidates('Run result / Failed', 'x', 'desktop')).toEqual([
      'run-result-failed.png',
      'board-run-result-failed.png',
    ]);
    expect(boardCandidates('Overview + Shell', 'overview', 'phone').slice(0, 2)).toEqual([
      'phone-overview.png',
      'board-phone-overview.png',
    ]);
    expect(boardCandidates('Pinning / …', 'pinning-states-pending', 'desktop')[0]).toBe('pinning-pending.png');
    expect(boardCandidates('', 'x', 'desktop')).toEqual([]);
  });
});

describe('beetle-lab adapter', () => {
  it('builds a manifest with the counts the case list and baselines give', async () => {
    const bundle = await readBeetleLab(join(dir, 'visual'), {
      generator: 'test',
      revision: 'abc123',
      boards: join(dir, 'boards'),
    });
    const m = bundle.manifest;
    expect(m.product).toMatchObject({ name: 'Beetle Lab', revision: 'abc123', generator: 'test' });
    expect(m.caseList).toBe(true);
    expect(m.skins.map((s) => s.id)).toEqual(['darkroom', 'scarab']);
    expect(m.viewports.map((v) => [v.id, v.width])).toEqual([
      ['desktop', 1440],
      ['phone', 390],
    ]);
    expect(m.cases).toHaveLength(9);
    expect(m.cases.find((c) => c.id === 'upgrade-check-current')).toMatchObject({
      status: 'unlisted',
      section: 'Unlisted',
      expectedViewports: [],
    });
    expect(m.cases.find((c) => c.id === 'upgrade-settings-draining')).toMatchObject({
      status: 'known-issue',
      board: 'Upgrade / States',
    });
    expect(m.cases.find((c) => c.id === 'connection-lost')).toMatchObject({
      title: 'Connection-lost',
      note: 'Organization from cache when the API stops answering',
    });
    expect(m.shots).toHaveLength(10);
    expect(m.shots.find((s) => s.id === 'scarab:overview-phone')).toMatchObject({
      case: 'overview',
      viewport: 'phone',
      width: 39,
      height: 90,
      file: 'shots/scarab/overview/overview.visual.ts/overview-phone.png',
    });
    expect(m.scans).toEqual([
      { shot: 'darkroom:runs-empty-desktop', tool: 'axe' },
      { shot: 'scarab:overview-desktop', tool: 'axe' },
    ]);
    expect(m.findings.map((f) => [f.tool, f.rule, f.impact, f.selector])).toEqual([
      ['axe', 'color-contrast', 'serious', '.muted'],
      ['readability', 'readability-min-size', 'moderate', 'small'],
    ]);
    expect(m.boards).toEqual(
      expect.arrayContaining([
        { case: 'overview', viewport: 'desktop', file: 'boards/overview.png' },
        { case: 'overview', viewport: 'phone', file: 'boards/phone-overview.png' },
        { case: 'runs-empty', viewport: 'desktop', file: 'boards/board-runs-empty.png' },
        { case: 'pinning-states-pending', viewport: 'desktop', file: 'boards/pinning-pending.png' },
      ]),
    );
    expect(m.boards).toHaveLength(4);
    expect(bundle.files.map((f) => f.path)).toHaveLength(1 + 10 + 4);
    expect(bundle.notes).toEqual([
      '8 listed cases (1 known issue), 1 captured case not listed: upgrade-check-current.',
      '2 scanned shots from 3 result files; 1 result names no baseline and was left out.',
      'Boards matched for 3 cases (4 board files).',
      'Skipped 1 PNG without a viewport suffix, first darkroom/notes/README.png.',
    ]);
  });

  it('publishes through an installation with the expected shots it lacks counted as missing', async () => {
    const port = await new Promise<number>((resolve) => {
      const probe = createServer().listen(0, '127.0.0.1', () => {
        const { port } = probe.address() as { port: number };
        probe.close(() => resolve(port));
      });
    });
    mkdirSync(join(dir, 'data'));
    const { app, token } = testInstallation(join(dir, 'data'), [`127.0.0.1:${port}`]);
    await app.listen({ host: '127.0.0.1', port });
    try {
      const bundle = await readBeetleLab(join(dir, 'visual'), {
        generator: 'test',
        revision: 'abc123',
        boards: join(dir, 'boards'),
      });
      // Poll the seal every 10 ms, not once a second, so the test does not depend on suite load.
      const quick = { sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), every: 10 };
      const result = await push(
        client(new URL(`http://127.0.0.1:${port}`), token),
        bundle,
        () => undefined,
        undefined,
        quick,
      );
      expect(result.project).toEqual({ id: 'beetle-lab', name: 'Beetle Lab' });
      expect(result.revision.summary).toEqual({
        cases: 9,
        shots: 10,
        skins: 2,
        viewports: 2,
        boards: 4,
        scannedShots: 2,
        findings: 2,
        missingShots: 11,
      });
    } finally {
      await app.close();
    }
  });

  it('refuses a folder that is not a Beetle Lab screenshot suite', async () => {
    await expect(readBeetleLab(join(dir, 'boards'), { generator: 'test' })).rejects.toThrow(/has no skin folders/);
  });
});

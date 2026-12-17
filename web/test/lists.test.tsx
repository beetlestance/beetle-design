// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';
import { findingKeys } from '../src/features/review/findingKeys.js';
import { resetStorage } from './helpers.js';

const hex = (n: number) => n.toString(16).padStart(64, '0');
const SKINS = ['scarab', 'darkroom'];
const VIEWPORTS = [
  { id: 'desktop', label: 'Desktop', width: 1440 },
  { id: 'phone', label: 'Phone', width: 390 },
];

interface Options {
  cases: number;
  /** Shot ids left out although expected. */
  skip?: string[];
  statuses?: Record<number, string>;
  scanned?: (shotId: string) => boolean;
  findings?: (shotIds: string[]) => unknown[];
  boards?: number[];
  caseList?: boolean;
}

function shotsOf(o: Options) {
  const shots: Record<string, unknown>[] = [];
  const files: Record<string, string> = {};
  const images: Record<string, unknown> = {};
  for (let c = 0; c < o.cases; c++)
    for (const skin of SKINS)
      for (const vp of VIEWPORTS) {
        const id = `c${c}-${skin}-${vp.id}`;
        if (o.skip?.includes(id)) continue;
        const n = shots.length + 1;
        const s = { id, case: `c${c}`, variant: '', skin, viewport: vp.id, file: `shots/${n}.png` };
        shots.push({ ...s, width: vp.width, height: 1000, sha256: hex(n) });
        files[s.file] = hex(n);
        images[hex(n)] = { width: vp.width, height: 1000, thumbnail: { sha256: hex(0), width: 480, height: 300 } };
      }
  return { shots, files, images };
}

const casesOf = (o: Options) =>
  Array.from({ length: o.cases }, (_, c) => {
    const status = o.statuses?.[c] ?? 'captured';
    return {
      id: `c${c}`,
      section: 'Main',
      title: `Case ${c}`,
      status,
      ...(status === 'known-issue' ? { note: 'Spinner overlaps the title' } : {}),
      expectedViewports: status === 'unlisted' ? [] : VIEWPORTS.map((v) => v.id),
    };
  });

/** A revision of `cases` cases, each expected at both skins and viewports. */
function revisionOf(o: Options) {
  const { shots, files, images } = shotsOf(o);
  const ids = shots.map((s) => s.id as string);
  const scans = ids.filter((id) => o.scanned?.(id) ?? false).map((shot) => ({ shot, tool: 'axe' }));
  const boards = (o.boards ?? []).map((c) => ({ case: `c${c}`, viewport: 'desktop', file: `boards/${c}.png` }));
  for (const b of boards) files[b.file] = hex(1);
  const manifest = {
    version: 1,
    product: { name: 'Big app', revision: 'r1', generatedAt: '2026-12-13T05:00:00Z', generator: 'test 1' },
    skins: SKINS.map((id) => ({ id, label: id[0]?.toUpperCase() + id.slice(1) })),
    viewports: VIEWPORTS,
    ...(o.caseList === undefined ? {} : { caseList: o.caseList }),
    cases: casesOf(o),
    shots,
    scans,
    findings: o.findings?.(ids) ?? [],
    boards,
  };
  const summary = { cases: o.cases, shots: shots.length, skins: 2, viewports: 2, boards: 0, scannedShots: 0 };
  return {
    project: { id: 'big-app', name: 'Big app' },
    revision: {
      id: 'r'.repeat(32),
      label: 'r1',
      createdAt: '2026-12-13T05:00:00Z',
      summary: { ...summary, findings: manifest.findings.length, missingShots: o.skip?.length ?? 0 },
    },
    manifest,
    files,
    images,
  };
}

const URL = '/api/v1/projects/big-app/revisions/latest';

function open(path: string, body: unknown) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    if (String(input) !== URL) throw new Error(`unexpected fetch ${String(input)}`);
    return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const press = (key: string, el: Element = document.body) => act(() => void fireEvent.keyDown(el, { key }));
const block = (name: RegExp | string) => screen.getByRole('region', { name });
const search = (router: ReturnType<typeof open>) => new URLSearchParams(router.state.location.search);

const finding = (shot: string, rule: string, impact: string, box?: object) => ({
  shot,
  tool: 'axe',
  rule,
  impact,
  message: `${rule} on ${shot}`,
  selector: '#main',
  ...(box ? { box } : {}),
});

/** The stable key of the manifest's finding at `index`, as links carry it. */
const keyOf = (body: ReturnType<typeof revisionOf>, index: number) =>
  [...findingKeys(body.manifest.findings as never).values()][index];

beforeEach(resetStorage);

describe('Coverage', () => {
  const body = () =>
    revisionOf({
      cases: 4,
      skip: ['c1-darkroom-phone', 'c2-scarab-desktop'],
      statuses: { 3: 'unlisted' },
      scanned: (id) => id.startsWith('c0-'),
      boards: [0, 1, 2],
    });

  it('lists missing, unlisted, unscanned and boardless cases with their counts', async () => {
    open('/projects/big-app/review?view=coverage&revision=latest', body());
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Coverage' })).toBeInTheDocument();
    expect(screen.getByRole('main', { name: 'Coverage' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Coverage' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/never clean/)).toBeInTheDocument();
    // The reference's two columns: the claims on the left, Not scanned on the right.
    const columns = [...document.querySelectorAll('.ls-col')].map((c) =>
      [...c.querySelectorAll('h2')].map((h) => h.textContent),
    );
    expect(columns).toEqual([
      ['Expected but not captured 2', 'Known issues 0', 'Captured but not in the case list 1', 'No board reference 0'],
      ['Not scanned 10 shots in 3 cases'],
    ]);

    const missing = block(/Expected but not captured/);
    const lost = within(missing).getByRole('link', { name: 'c1: Darkroom · Phone · Scarab has it, missing' });
    expect(lost).toHaveAttribute('href', '/projects/big-app/review?revision=latest&case=c1');
    expect(within(block(/not in the case list/)).getByRole('link', { name: 'c3: 4 shots' })).toBeInTheDocument();
    expect(within(block(/Known issues/)).getByText('No known issues')).toBeInTheDocument();

    // Not scanned is counted per case, never as clean; the line opens the first unscanned shot.
    const unscanned = block(/Not scanned/);
    expect(within(unscanned).getByText('10 shots in 3 cases')).toBeInTheDocument();
    expect(within(unscanned).getByRole('link', { name: 'c2: 3 unscanned shots' })).toHaveAttribute(
      'href',
      '/projects/big-app/review?revision=latest&case=c2&shot=c2-scarab-phone',
    );
    // Case 3 has no board either, but it is unlisted: No board counts listed cases only.
    expect(within(block(/No board/)).getByText('Every listed case has a board')).toBeInTheDocument();
  });

  it('lists only listed cases without a board', async () => {
    open('/projects/big-app/review?view=coverage', revisionOf({ cases: 3, statuses: { 2: 'unlisted' }, boards: [0] }));
    const noBoard = await screen.findByRole('region', { name: /No board/ });
    expect(within(noBoard).getByText('1')).toBeInTheDocument();
    expect(
      within(noBoard)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['c1 No board named']);
  });

  it('opens an entry in Review and switches screens with keys 1 to 4', async () => {
    const router = open('/projects/big-app/review?view=coverage', body());
    fireEvent.click(await screen.findByRole('link', { name: 'c1: Darkroom · Phone · Scarab has it, missing' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Case 1' })).toBeInTheDocument();
    expect(search(router).get('view')).toBeNull();
    expect(search(router).get('case')).toBe('c1');
    press('4');
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Findings' })).toBeInTheDocument();
    press('3');
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Coverage' })).toBeInTheDocument();
    press('2');
    expect(await screen.findByRole('grid')).toBeInTheDocument();
    press('3');
    await screen.findByRole('heading', { level: 1, name: 'Big app: Coverage' });
    press('1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Case 1' })).toBeInTheDocument();
  });

  it('says what each empty group means', async () => {
    open('/projects/big-app/review?view=coverage', revisionOf({ cases: 2, scanned: () => true, boards: [0, 1] }));
    await screen.findByRole('heading', { level: 1, name: 'Big app: Coverage' });
    for (const text of [
      'Every expected shot was captured',
      'Every captured case is in the case list',
      'No known issues',
      'Every shot was scanned',
      'Every listed case has a board',
    ])
      expect(screen.getByText(text)).toBeInTheDocument();
    expect(within(screen.getByRole('main')).queryAllByRole('listitem')).toHaveLength(0);
  });
});

describe('Findings', () => {
  const body = () =>
    revisionOf({
      cases: 3,
      scanned: () => true,
      boards: [0, 1, 2],
      findings: () => [
        finding('c2-scarab-desktop', 'region', 'moderate'),
        finding('c1-scarab-phone', 'color-contrast', 'serious', { x: 39, y: 100, width: 195, height: 50 }),
        finding('c0-scarab-desktop', 'color-contrast', 'minor'),
        finding('c0-darkroom-desktop', 'region', 'minor', { x: 0, y: 0, width: 10, height: 10 }),
      ],
    });

  it('groups findings by rule, worst first, then by case', async () => {
    open('/projects/big-app/review?view=findings', body());
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Findings' })).toBeInTheDocument();
    expect(
      screen.getByText(
        '12 of 12 shots were scanned in this bundle: 4 findings under 2 rules, worst first; 2 outlined on the screenshot, 2 not measured.',
      ),
    ).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['color-contrast 2', 'region 2']);
    const rows = within(block(/color-contrast/)).getAllByRole('link');
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'c0 · Scarab · Desktop: Not measured on the screenshot, minor, color-contrast on c0-scarab-desktop #main',
      'c1 · Scarab · Phone: Outlined on the screenshot, serious, color-contrast on c1-scarab-phone #main',
    ]);
    expect(rows[1]).toHaveTextContent(
      'c1 · Scarab · Phone Outlined on the screenshot serious color-contrast on c1-scarab-phone #main',
    );
    const key = keyOf(body(), 1);
    expect(key).toMatch(/^[0-9a-z]{11}$/);
    expect(rows[1]).toHaveAttribute('href', `/projects/big-app/review?case=c1&shot=c1-scarab-phone&finding=${key}`);
  });

  it('opens a finding in Review with its box drawn on the screenshot', async () => {
    const router = open('/projects/big-app/review?view=findings', body());
    fireEvent.click(await screen.findByRole('link', { name: /^c1 · Scarab · Phone/ }));
    const box = await screen.findByRole('button', { name: /^Finding color-contrast, \w+: details$/ });
    const outline = box.previousElementSibling;
    expect(outline).toHaveClass('finding-box', 'is-current');
    expect(outline).toHaveStyle({ left: '10%', top: '10%', width: '50%', height: '5%' });
    expect(box).toHaveStyle({ left: '35%', top: '12.5%' });
    expect(screen.getByText('color-contrast')).toBeInTheDocument();
    expect(search(router).get('finding')).toBe(keyOf(body(), 1));
    // Moving to another case drops the highlight from the link.
    press('j');
    expect(search(router).get('finding')).toBeNull();
  });

  it('marks a linked finding that has no box', async () => {
    open(`/projects/big-app/review?case=c2&shot=c2-scarab-desktop&finding=${keyOf(body(), 0)}`, body());
    expect(await screen.findByText('region (no box)')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /^Finding/ })).toBeNull();
  });

  it('keeps a finding link working in a later revision that reorders and adds findings', async () => {
    const key = keyOf(body(), 1);
    const later = body();
    const found = later.manifest.findings;
    later.manifest.findings = [finding('c0-scarab-phone', 'region', 'minor'), ...found.reverse()];
    open(`/projects/big-app/review?case=c1&shot=c1-scarab-phone&finding=${key}`, later);
    const box = await screen.findByRole('button', { name: /^Finding color-contrast, \w+: details$/ });
    expect(box.previousElementSibling).toHaveClass('is-current');
  });

  it('opens the shot and says so when the linked finding is gone', async () => {
    const later = body();
    later.manifest.findings = later.manifest.findings.filter((f) => (f as { shot: string }).shot !== 'c1-scarab-phone');
    open(`/projects/big-app/review?case=c1&shot=c1-scarab-phone&finding=${keyOf(body(), 1)}`, later);
    expect(await screen.findByText('The linked finding is not in this revision')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Screenshot of/ })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /^Finding/ })).toBeNull();
  });

  /** One finding without a selector, keyed by its box, at `x`. */
  const boxedAt = (x: number) => {
    const b = body();
    const boxed: Record<string, unknown> = finding('c1-scarab-phone', 'region', 'minor', {
      x,
      y: 100,
      width: 195,
      height: 50,
    });
    delete boxed.selector;
    b.manifest.findings = [boxed];
    return b;
  };
  const boxLink = `/projects/big-app/review?case=c1&shot=c1-scarab-phone&finding=`;

  it('follows a box link whose box moved 2 px across a grid line', async () => {
    open(boxLink + keyOf(boxedAt(23), 0), boxedAt(25));
    const box = await screen.findByRole('button', { name: /^Finding region, \w+: details$/ });
    expect(box.previousElementSibling).toHaveClass('is-current');
  });

  it('says a box link is gone when the box moved more than 16 px', async () => {
    open(boxLink + keyOf(boxedAt(23), 0), boxedAt(60));
    expect(await screen.findByText('The linked finding is not in this revision')).toBeInTheDocument();
  });

  it('gives alike findings distinct keys, the same on every build', () => {
    const one = finding('s1', 'region', 'minor') as never;
    const two = finding('s1', 'region', 'serious') as never;
    const keys = [...findingKeys([one, two]).values()];
    expect(keys[1]).toBe(`${keys[0]}-2`);
    expect([...findingKeys([one]).values()]).toEqual([keys[0]]);
    // The selector names the finding; its box may move.
    const boxed = finding('s1', 'region', 'minor', { x: 1, y: 2, width: 3, height: 4 }) as never;
    expect(findingKeys([boxed]).get(boxed)).toBe(keys[0]);
  });

  it('never calls an unscanned revision clean', async () => {
    open('/projects/big-app/review?view=findings', revisionOf({ cases: 2 }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'No shot was scanned, so nothing was checked.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('8 shots were not scanned, so they may still have problems.')).toBeInTheDocument();
  });
});

describe('Partial scans', () => {
  it('says how many shots were scanned when none had findings, and opens the unscanned ones', async () => {
    const router = open(
      '/projects/big-app/review?view=findings',
      revisionOf({ cases: 2, scanned: (id) => id.startsWith('c0-') }),
    );
    expect(
      await screen.findByRole('heading', { level: 2, name: 'No findings in 4 scanned shots.' }),
    ).toBeInTheDocument();
    expect(screen.getByText('4 shots were not scanned, so they may still have problems.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'See unscanned shots' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Big app: Coverage' })).toBeInTheDocument();
    expect(search(router).get('view')).toBe('coverage');
  });

  it('says what missing means when a bundle has no case list: a shot another skin has', async () => {
    open('/projects/big-app/review?view=coverage', revisionOf({ cases: 1, statuses: { 0: 'unlisted' } }));
    await screen.findByRole('heading', { level: 1, name: 'Big app: Coverage' });
    expect(
      within(block(/Missing in one skin/)).getByText('Every skin has the shots the others have'),
    ).toBeInTheDocument();
    expect(within(block(/not in the case list/)).getByRole('link', { name: /^c0:/ })).toBeInTheDocument();
  });

  it('reads the manifest caseList field and shows the groups of a run, not of a case list', async () => {
    open('/projects/big-app/review?view=coverage', revisionOf({ cases: 1, caseList: false, boards: [0] }));
    await screen.findByRole('heading', { level: 1, name: 'Big app: Coverage' });
    const titles = [...document.querySelectorAll('.ls-col h2')].map((h) => h.textContent);
    expect(titles).toEqual([
      'Changed in this run 0',
      'Missing in one skin 0',
      'Not captured 0',
      'Not scanned 4 shots in 1 case',
    ]);
    expect(
      within(block(/Changed in this run/)).getByText('No screenshot comparison failed in the run'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /No board/ })).toBeNull();
  });

  it('trusts caseList true even when every case is unlisted', async () => {
    open(
      '/projects/big-app/review?view=coverage',
      revisionOf({ cases: 1, caseList: true, statuses: { 0: 'unlisted' } }),
    );
    expect(await screen.findByText('Every expected shot was captured')).toBeInTheDocument();
    expect(within(block(/No board/)).getByText('No listed cases')).toBeInTheDocument();
  });
});

describe('Long lists', () => {
  it('render a bounded window of a 20,000-shot revision and move focus past it', async () => {
    const body = revisionOf({
      cases: 5000,
      scanned: (id) => id === 'c0-scarab-desktop',
      findings: (ids) => ids.slice(0, 20_000).map((id, i) => finding(id, `rule-${i % 3}`, 'serious')),
    });
    expect(body.manifest.shots).toHaveLength(20_000);
    open('/projects/big-app/review?view=coverage', body);
    const unscanned = await screen.findByRole('region', { name: /Not scanned/ }, { timeout: 5000 });
    expect(within(unscanned).getByText('19,999 shots in 5,000 cases')).toBeInTheDocument();
    expect(document.querySelectorAll('li').length).toBeLessThan(200);
    const list = within(unscanned).getByRole('list');
    const first = within(list).getAllByRole('link')[0]!;
    expect(first).toHaveAttribute('tabindex', '0');
    expect(first.closest('li')).toHaveAttribute('aria-setsize', '5000');

    // End reaches the last case, though it was not rendered; one row stays the tab stop.
    press('End', first);
    expect(document.activeElement).toHaveAccessibleName('c4999: 4 unscanned shots');
    expect(document.activeElement?.closest('li')).toHaveAttribute('aria-posinset', '5000');
    expect(list.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    press('ArrowUp', document.activeElement!);
    expect(document.activeElement).toHaveAccessibleName('c4998: 4 unscanned shots');
    expect(list.querySelectorAll('li').length).toBeLessThan(40);

    press('4');
    await screen.findByRole('heading', { level: 1, name: 'Big app: Findings' });
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
    expect(document.querySelectorAll('li').length).toBeLessThan(200);
  });
});

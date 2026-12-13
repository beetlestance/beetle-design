// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { routes } from '../src/app/App.js';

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

beforeEach(() => localStorage.clear());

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
    expect(screen.getByText(/4 of 14 shots scanned/)).toBeInTheDocument();

    const missing = block(/Expected but not captured/);
    expect(within(missing).getByText('2 shots in 2 cases')).toBeInTheDocument();
    const lost = within(missing).getByRole('link', { name: 'Case 1: Darkroom · Phone' });
    expect(lost).toHaveAttribute('href', '/projects/big-app/review?revision=latest&case=c1');
    expect(within(block(/not in the case list/)).getByRole('link', { name: 'Case 3: 4 shots' })).toBeInTheDocument();
    expect(within(block(/Known issues/)).getByText('No known issues')).toBeInTheDocument();

    // Not scanned is counted per case, never as clean; the line opens the first unscanned shot.
    const unscanned = block(/Not scanned/);
    expect(within(unscanned).getByText('10 shots in 3 cases')).toBeInTheDocument();
    expect(within(unscanned).getByRole('link', { name: 'Case 2: 3 of 3 shots not scanned' })).toHaveAttribute(
      'href',
      '/projects/big-app/review?revision=latest&case=c2&shot=c2-scarab-phone',
    );
    expect(within(block(/No board/)).getByRole('link', { name: 'Case 3: No board named' })).toBeInTheDocument();
  });

  it('opens an entry in Review and switches screens with keys 1 to 4', async () => {
    const router = open('/projects/big-app/review?view=coverage', body());
    fireEvent.click(await screen.findByRole('link', { name: 'Case 1: Darkroom · Phone' }));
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
      'Every case has a board',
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
      screen.getByText('4 findings under 2 rules, worst first, in 12 scanned shots; 0 shots not scanned.'),
    ).toBeInTheDocument();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([
      'color-contrast serious · 2 findings in 2 cases',
      'region moderate · 2 findings in 2 cases',
    ]);
    const rows = within(block(/^color-contrast/)).getAllByRole('link');
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual([
      'Case 0 · Scarab · Desktop: color-contrast on c0-scarab-desktop, minor',
      'Case 1 · Scarab · Phone: color-contrast on c1-scarab-phone, serious',
    ]);
    expect(rows[1]).toHaveAttribute('href', '/projects/big-app/review?case=c1&shot=c1-scarab-phone&finding=1');
  });

  it('opens a finding in Review with its box drawn on the screenshot', async () => {
    const router = open('/projects/big-app/review?view=findings', body());
    fireEvent.click(await screen.findByRole('link', { name: /^Case 1 · Scarab · Phone/ }));
    const box = await screen.findByRole('img', { name: 'Finding color-contrast: color-contrast on c1-scarab-phone' });
    expect(box).toHaveClass('finding-box', 'is-current');
    expect(box).toHaveStyle({ left: '10%', top: '10%', width: '50%', height: '5%' });
    expect(screen.getByText('color-contrast · scanned')).toBeInTheDocument();
    expect(search(router).get('finding')).toBe('1');
    // Moving to another case drops the highlight from the link.
    press('j');
    expect(search(router).get('finding')).toBeNull();
  });

  it('marks a linked finding that has no box', async () => {
    open('/projects/big-app/review?case=c2&shot=c2-scarab-desktop&finding=0', body());
    expect(await screen.findByText('region (no box) · scanned')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /^Finding/ })).toBeNull();
  });

  it('never calls an unscanned revision clean', async () => {
    open('/projects/big-app/review?view=findings', revisionOf({ cases: 2 }));
    expect(
      await screen.findByText('No shot was scanned, so nothing was checked. Not scanned is not clean.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'No findings' })).toBeInTheDocument();
  });
});

describe('Partial scans', () => {
  it('says how many shots were scanned when none had findings', async () => {
    open('/projects/big-app/review?view=findings', revisionOf({ cases: 2, scanned: (id) => id.startsWith('c0-') }));
    expect(await screen.findByText('No findings in 4 scanned shots; 4 shots not scanned.')).toBeInTheDocument();
  });

  it('says when a bundle has no case list instead of claiming nothing is missing', async () => {
    open('/projects/big-app/review?view=coverage', revisionOf({ cases: 1, statuses: { 0: 'unlisted' } }));
    expect(await screen.findByText('No case list in this bundle')).toBeInTheDocument();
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
    expect(document.activeElement).toHaveAccessibleName('Case 4999: 4 of 4 shots not scanned');
    expect(document.activeElement?.closest('li')).toHaveAttribute('aria-posinset', '5000');
    expect(list.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    press('ArrowUp', document.activeElement!);
    expect(document.activeElement).toHaveAccessibleName('Case 4998: 4 of 4 shots not scanned');
    expect(list.querySelectorAll('li').length).toBeLessThan(40);

    press('4');
    await screen.findByRole('heading', { level: 1, name: 'Big app: Findings' });
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
    expect(document.querySelectorAll('li').length).toBeLessThan(200);
  });
});

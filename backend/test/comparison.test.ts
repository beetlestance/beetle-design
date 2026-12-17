import { compareManifests, type ComparableManifest, type ComparableShot } from '../src/domain/comparison.js';
import { compareRevisions, comparisons, type CompareDeps } from '../src/application/compare-revisions.js';
import { boundedCache } from '../src/application/bounded-cache.js';

const hash = (n: number) => n.toString(16).padStart(64, '0');

function shot(id: string, kase: string, viewport: string, sha: number, extra: Partial<ComparableShot> = {}) {
  return {
    id,
    case: kase,
    variant: '',
    skin: 'light',
    viewport,
    width: 1440,
    height: 900,
    sha256: hash(sha),
    ...extra,
  };
}

/** A metadata field the comparison must ignore rides along, as in a real manifest. */
const manifest = (cases: [string, string][], shots: ComparableShot[], findings: unknown[] = []) =>
  ({ cases: cases.map(([id, section]) => ({ id, section, title: id })), shots, findings }) as ComparableManifest;

const before = manifest(
  [
    ['home', 'Main'],
    ['settings', 'Main'],
    ['legacy', 'Old'],
    ['slots', 'Main'],
  ],
  [
    shot('h-d', 'home', 'desktop', 1),
    shot('h-p', 'home', 'phone', 2),
    shot('s-d', 'settings', 'desktop', 3),
    shot('l-d', 'legacy', 'desktop', 4),
    // An ambiguous slot: two captures before, two after, none sharing an id or a hash.
    shot('x1', 'slots', 'desktop', 10),
    shot('x2', 'slots', 'desktop', 11),
    // A slot resolved by an equal hash: one of two After candidates has Before's bytes.
    shot('y1', 'slots', 'phone', 20),
  ],
);

const after = manifest(
  [
    ['new', 'First'],
    ['home', 'Main'],
    ['settings', 'Main'],
    ['slots', 'Main'],
  ],
  [
    shot('n-d', 'new', 'desktop', 30),
    // Renamed screenshot id, same bytes: matched by slot, unchanged.
    shot('home-desktop', 'home', 'desktop', 1),
    // Changed bytes and dimensions.
    shot('h-p', 'home', 'phone', 5, { width: 390, height: 1200 }),
    shot('s-d', 'settings', 'desktop', 3),
    shot('x3', 'slots', 'desktop', 12),
    shot('x4', 'slots', 'desktop', 13),
    shot('y2', 'slots', 'phone', 21),
    shot('y3', 'slots', 'phone', 20),
  ],
  [{ shot: 's-d', rule: 'color-contrast' }],
);

describe('comparison index', () => {
  it('matches by slot and hash, counts each kind and orders by After, then Before-only cases', () => {
    const index = compareManifests(before, after);
    expect(index.counts).toEqual({ changed: 1, added: 2, removed: 1, ambiguous: 4, unchanged: 3 });
    const rows = index.entries.map((e) => [e.kind, e.case, e.viewport, e.before?.shot ?? null, e.after?.shot ?? null]);
    expect(rows).toEqual([
      ['added', 'new', 'desktop', null, 'n-d'],
      ['unchanged', 'home', 'desktop', 'h-d', 'home-desktop'],
      ['changed', 'home', 'phone', 'h-p', 'h-p'],
      // Only a finding changed: no screenshot change.
      ['unchanged', 'settings', 'desktop', 's-d', 's-d'],
      ['ambiguous', 'slots', 'desktop', null, 'x3'],
      ['ambiguous', 'slots', 'desktop', null, 'x4'],
      ['ambiguous', 'slots', 'desktop', 'x1', null],
      ['ambiguous', 'slots', 'desktop', 'x2', null],
      // The equal-hash candidate pairs; the other After capture is then an addition.
      ['added', 'slots', 'phone', null, 'y2'],
      ['unchanged', 'slots', 'phone', 'y1', 'y3'],
      ['removed', 'legacy', 'desktop', 'l-d', null],
    ]);
    const changed = index.entries[2];
    expect(changed?.before).toEqual({ shot: 'h-p', sha256: hash(2), width: 1440, height: 900 });
    expect(changed?.after).toEqual({ shot: 'h-p', sha256: hash(5), width: 390, height: 1200 });
    expect(compareManifests(before, after)).toEqual(index);
  });

  it('pairs equal screenshot ids first, then exactly one left on each side', () => {
    const was = manifest([['c', 'S']], [shot('a', 'c', 'd', 1), shot('b', 'c', 'd', 2)]);
    const now = manifest([['c', 'S']], [shot('b', 'c', 'd', 3), shot('z', 'c', 'd', 4)]);
    const rows = compareManifests(was, now).entries.map((e) => [e.kind, e.before?.shot, e.after?.shot]);
    expect(rows).toEqual([
      ['changed', 'b', 'b'],
      ['changed', 'a', 'z'],
    ]);
  });

  it('treats a renamed case, variant, skin or viewport as a removal and an addition', () => {
    const was = manifest([['c', 'S']], [shot('a', 'c', 'd', 1)]);
    for (const change of [{ case: 'c2' }, { variant: 'empty' }, { skin: 'dark' }, { viewport: 'phone' }]) {
      const now = manifest([['c', 'S']], [{ ...shot('a', 'c', 'd', 1), ...change }]);
      expect(compareManifests(was, now).counts).toMatchObject({ added: 1, removed: 1, unchanged: 0 });
    }
  });

  it('reverses added and removed when the pair is swapped', () => {
    const forward = compareManifests(before, after).counts;
    const back = compareManifests(after, before).counts;
    expect(back).toEqual({ ...forward, added: forward.removed, removed: forward.added });
  });
});

function synthetic(count: number, salt: number): ComparableManifest {
  const cases = Array.from({ length: count / 4 }, (_, i) => ({ id: `case-${i}`, section: `S${i % 40}`, title: 't' }));
  const shots: ComparableShot[] = [];
  for (let i = 0; i < count; i++) {
    const kase = `case-${Math.floor(i / 4) + (salt && i % 997 === 0 ? 1_000_000 : 0)}`;
    const sha = i % 10 === 0 ? i + salt : i;
    shots.push(
      shot(`s${i}`, kase, ['d', 'p'][i % 2] as string, sha, { skin: ['light', 'dark'][(i >> 1) % 2] as string }),
    );
  }
  return { cases, shots };
}

describe('comparison at 20,000 captures per side', () => {
  it('builds from the manifests alone, quickly, once per pair', async () => {
    const manifests = new Map([
      ['m1', synthetic(20_000, 0)],
      ['m2', synthetic(20_000, 7)],
    ]);
    const reads: string[] = [];
    const deps: CompareDeps = {
      projects: {
        project: async () => ({ id: 'p', name: 'P' }),
        revisionInfo: async (_p, id) => ({
          id: id === 'latest' ? 'b'.repeat(32) : id,
          label: id.slice(0, 7),
          createdAt: '2026-12-16T10:00:00.000Z',
          summary: {} as never,
          manifestSha256: id === 'latest' ? 'm2' : 'm1',
        }),
        revisionOwner: async () => undefined,
      },
      blobs: {
        read: async (sha) => {
          reads.push(sha);
          return new TextEncoder().encode(JSON.stringify(manifests.get(sha)));
        },
      },
      comparisons: comparisons(),
    };
    const heap = process.memoryUsage().heapUsed;
    const started = performance.now();
    const pair = { before: 'a'.repeat(32), after: 'latest' };
    const result = await compareRevisions(deps, 'p', { ...pair, unchanged: true });
    const elapsed = performance.now() - started;
    const grown = (process.memoryUsage().heapUsed - heap) / 2 ** 20;
    if (!result.ok) throw new Error(result.failure.message);
    const { counts, entries } = result.value;
    expect(entries.length).toBe(counts.changed + counts.added + counts.removed + counts.ambiguous + counts.unchanged);
    expect(counts).toMatchObject({ changed: 1997, added: 21, removed: 21, ambiguous: 0 });
    expect(reads).toEqual(['m1', 'm2']);
    const full = Buffer.byteLength(JSON.stringify(result.value));
    expect(elapsed).toBeLessThan(2000);
    expect(grown).toBeLessThan(200);
    const again = performance.now();
    const lean = await compareRevisions(deps, 'p', pair);
    expect(reads).toHaveLength(2);
    expect(performance.now() - again).toBeLessThan(50);
    if (!lean.ok) throw new Error(lean.failure.message);
    // By default unchanged entries are left out; the counts stay whole.
    expect(lean.value.counts).toEqual(counts);
    expect(lean.value.entries).toEqual(entries.filter((e) => e.kind !== 'unchanged'));
    const bytes = Buffer.byteLength(JSON.stringify(lean.value));
    console.log(
      `20,000 + 20,000 captures: ${elapsed.toFixed(0)} ms, heap +${grown.toFixed(0)} MiB, ` +
        `${bytes} bytes by default, ${full} bytes with unchanged`,
    );
    expect(bytes).toBeLessThan(full / 5);
  });
});

describe('bounded cache', () => {
  it('drops the least recently used entries past its weight, keeping the newest', () => {
    const cache = boundedCache<string, number>(10, (n) => n);
    cache.set('a', 4);
    cache.set('b', 4);
    expect(cache.get('a')).toBe(4);
    cache.set('c', 4);
    expect([cache.get('a'), cache.get('b'), cache.get('c')]).toEqual([4, undefined, 4]);
    cache.set('huge', 50);
    expect([cache.size, cache.get('huge')]).toEqual([1, 50]);
  });
});

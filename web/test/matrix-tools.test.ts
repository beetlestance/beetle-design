import type { ReviewFile } from '@beetle-design/contracts';
import { buildModel } from '../src/features/review/model.js';
import {
  activeCount,
  applyFilters,
  matchesSearch,
  NO_FILTERS,
  readFilters,
  toggleOn,
  writeFilters,
  type MatrixFilters,
} from '../src/features/review/matrix/filters.js';
import { buildLayout, remapCell } from '../src/features/review/matrix/layout.js';
import { imagePoint, loupeOffset, loupeSize, placeLoupe } from '../src/features/review/matrix/magnify.js';
import { fitTile, stepFrom, tileOf } from '../src/features/review/matrix/scale.js';
import { revisionOf } from './matrix-fixture.js';

const modelOf = (...args: Parameters<typeof revisionOf>) => {
  const revision = revisionOf(...args);
  return buildModel(revision as never, revision.manifest as never);
};
const model = modelOf(30);
const filters = (change: Partial<MatrixFilters>): MatrixFilters => ({ ...NO_FILTERS, ...change });
const ids = (f: MatrixFilters, file?: ReviewFile) => applyFilters(model, file, f).cases.map((c) => c.id);

describe('matrix filters in the link', () => {
  it('reads known values only and writes them back beside the other keys', () => {
    const params = new URLSearchParams(
      'view=matrix&case=c3&q=home&section=Section%201&section=Nope&problem=findings&problem=bogus&review=approved' +
        '&skin=darkroom&skin=nope&viewport=phone',
    );
    const f = readFilters(params, model);
    expect(f).toEqual({
      q: 'home',
      show: 'all',
      sections: ['Section 1'],
      problems: ['findings'],
      reviews: ['approved'],
      skins: ['darkroom'],
      viewports: ['phone'],
      changed: false,
    });
    expect(activeCount(f)).toBe(6);
    // Changed since is a filter like Problems only, kept as changed=1.
    const changed = readFilters(new URLSearchParams('changed=1'), model);
    expect(changed.changed).toBe(true);
    expect(activeCount(changed)).toBe(1);
    expect(writeFilters(new URLSearchParams('before=x'), changed).toString()).toBe('before=x&changed=1');
    const written = writeFilters(params, { ...f, q: '  ', viewports: ['phone', 'desktop'] });
    expect(written.get('view')).toBe('matrix');
    expect(written.get('case')).toBe('c3');
    expect(written.has('q')).toBe(false);
    expect(written.getAll('viewport')).toEqual(['phone', 'desktop']);
    expect(written.getAll('section')).toEqual(['Section 1']);
    expect(readFilters(new URLSearchParams(`q=${'x'.repeat(500)}`), model).q).toHaveLength(200);
    // Review is one choice: an older link with several keeps the first valid one.
    expect(readFilters(new URLSearchParams('review=bogus&review=open&review=approved'), model).reviews).toEqual([
      'open',
    ]);
  });

  it('keeps Problems only in the link, apart from the kinds of problem', () => {
    const f = readFilters(new URLSearchParams('show=problems&problem=known&problem=unlisted'), model);
    expect(f).toMatchObject({ show: 'problems', problems: ['known', 'unlisted'] });
    expect(readFilters(new URLSearchParams('show=bogus'), model).show).toBe('all');
    const written = writeFilters(new URLSearchParams('view=matrix'), { ...NO_FILTERS, show: 'problems' });
    expect(written.toString()).toBe('view=matrix&show=problems');
    expect(activeCount({ ...NO_FILTERS, show: 'problems' })).toBe(1);
    expect(writeFilters(written, NO_FILTERS).toString()).toBe('view=matrix');
  });

  it('turns skins and viewports off and on, all on being none chosen', () => {
    const all = ['a', 'b', 'c'];
    expect(toggleOn(all, [], 'b')).toEqual(['a', 'c']);
    expect(toggleOn(all, ['a', 'c'], 'b')).toEqual([]);
    expect(toggleOn(all, ['c'], 'a')).toEqual(['a', 'c']);
    // The last one on stays on.
    expect(toggleOn(all, ['c'], 'c')).toEqual(['c']);
  });

  it('searches every term in the id, title, note and board', () => {
    const item = { ...model.cases[0]!, note: 'Empty inbox state', board: 'boards/inbox.png' };
    expect(matchesSearch(item, '')).toBe(true);
    expect(matchesSearch(item, 'C0')).toBe(true);
    expect(matchesSearch(item, 'case empty')).toBe(true);
    expect(matchesSearch(item, 'boards/inbox')).toBe(true);
    expect(matchesSearch(item, 'case missing')).toBe(false);
  });
});

describe('matrix filters', () => {
  const file = {
    version: 2,
    product: 'Big app',
    cases: {
      c1: { decision: 'approved', comments: [] },
      c2: { decision: 'changes', comments: [] },
      c3: {
        comments: [
          {
            id: 'k1',
            shot: 'c3-scarab-desktop',
            sha256: 'a'.repeat(64),
            status: 'open',
            text: 'x',
            at: '',
            by: 'admin',
          },
        ],
      },
    },
  } as unknown as ReviewFile;

  it('narrows across groups and widens within one', () => {
    expect(ids(filters({}))).toHaveLength(30);
    expect(ids(filters({ problems: ['findings'] }))).toEqual(['c0']);
    expect(ids(filters({ problems: ['findings', 'missing'] }))).toEqual(['c0', 'c29']);
    expect(ids(filters({ problems: ['findings', 'missing'], sections: ['Section 9'] }))).toEqual(['c29']);
    expect(ids(filters({ reviews: ['approved', 'changes'] }), file)).toEqual(['c1', 'c2']);
    expect(ids(filters({ reviews: ['open'] }), file)).toEqual(['c3']);
    expect(ids(filters({ reviews: ['undecided'] }), file)).toHaveLength(28);
    expect(ids(filters({ q: 'c2', reviews: ['undecided'] }), file)).toEqual([
      'c20',
      'c21',
      'c22',
      'c23',
      'c24',
      'c25',
      'c26',
      'c27',
      'c28',
      'c29',
    ]);
  });

  it('shows problems only: any problem the case list names, or the kinds chosen', () => {
    const revision = revisionOf(30);
    const cases = revision.manifest.cases as { status: string }[];
    cases[5]!.status = 'known-issue';
    cases[6]!.status = 'unlisted';
    const marked = buildModel(revision as never, revision.manifest as never);
    const shown = (f: Partial<MatrixFilters>) => applyFilters(marked, undefined, filters(f)).cases.map((c) => c.id);
    // Findings on the first case, a missing shot on the last; not scanned is not a problem here.
    expect(shown({ show: 'problems' })).toEqual(['c0', 'c5', 'c6', 'c29']);
    expect(shown({ show: 'problems', problems: ['known'] })).toEqual(['c5']);
    expect(shown({ show: 'problems', problems: ['unlisted', 'missing'] })).toEqual(['c6', 'c29']);
    expect(shown({ show: 'problems', problems: ['unscanned'] })).toHaveLength(30);
    const { counts } = applyFilters(marked, undefined, filters({ show: 'problems' }));
    expect(counts.problems.get('known')).toBe(1);
    expect(counts.problems.get('unlisted')).toBe(1);
  });

  it('counts problems only in the chosen skins and viewports', () => {
    // The last case lacks only its Darkroom Phone shot; the first finding is on Scarab Desktop.
    expect(ids(filters({ problems: ['missing'], skins: ['scarab'] }))).toEqual([]);
    expect(ids(filters({ problems: ['missing'], viewports: ['phone'] }))).toEqual(['c29']);
    expect(ids(filters({ problems: ['findings'], skins: ['darkroom'] }))).toEqual([]);
    // Every shot but the first is unscanned, so Scarab Desktop alone leaves the first case out.
    expect(ids(filters({ problems: ['unscanned'], skins: ['scarab'], viewports: ['desktop'] }))).toHaveLength(29);
  });

  it('gives each choice the count it would show, ignoring its own group', () => {
    const { counts } = applyFilters(model, file, filters({ problems: ['findings'], reviews: ['undecided'] }));
    expect(counts.problems.get('findings')).toBe(1);
    expect(counts.problems.get('missing')).toBe(1);
    expect(counts.problems.get('unscanned')).toBe(28);
    expect(counts.reviews.get('approved')).toBeUndefined();
    expect(counts.reviews.get('undecided')).toBe(1);
    expect(counts.sections.get('Section 0')).toBe(1);
    expect(counts.sections.get('Section 1')).toBeUndefined();
    expect(counts.skins.get('scarab')).toBe(4);
    expect(counts.viewports.get('phone')).toBe(2);
  });
});

describe('matrix layout', () => {
  const all = { cases: model.cases, skins: [], viewports: [], unfolded: false };

  it('folds viewports shot for under 5% of the cases shown, unless all shown are rare', () => {
    const rare = modelOf(30, { viewport: 'watch', cases: 1 });
    const opts = { ...all, cases: rare.cases };
    const folded = buildLayout(rare, opts);
    expect(folded.columns).toHaveLength(8);
    expect(folded.folded.map((v) => v.id)).toEqual(['watch']);
    const open = buildLayout(rare, { ...opts, unfolded: true });
    expect(open.columns.slice(8).map((c) => `${c.skin.id} ${c.viewport.id}`)).toEqual([
      'scarab watch',
      'darkroom watch',
    ]);
    expect(open.unfolded).toBe(true);
    // Two cases of 30 is over 5 %: no fold.
    expect(buildLayout(modelOf(30, { viewport: 'watch', cases: 2 }), opts).folded).toEqual([]);
    // Among the viewports turned on, the rare one still folds; on its own it is shown.
    expect(buildLayout(rare, { ...opts, viewports: ['watch', 'phone'] }).folded.map((v) => v.id)).toEqual(['watch']);
    expect(buildLayout(rare, { ...opts, viewports: ['watch', 'phone'] }).columns).toHaveLength(2);
    expect(buildLayout(rare, { ...opts, viewports: ['watch'] }).folded).toEqual([]);
    expect(buildLayout(rare, { ...opts, viewports: ['watch'] }).columns).toHaveLength(2);
    // Only the first case shown: the watch is shot for all of them.
    expect(buildLayout(rare, { ...opts, cases: rare.cases.slice(0, 1) }).folded).toEqual([]);
    expect(buildLayout(rare, { ...opts, skins: ['darkroom'] }).columns.map((c) => c.skin.id)).toEqual(
      Array(4).fill('darkroom'),
    );
  });

  it('keeps focus on the same shot after a filter, or at the same place', () => {
    const from = buildLayout(model, all);
    const darkroom = buildLayout(model, { ...all, skins: ['darkroom'] });
    expect(remapCell(from, darkroom, { row: 5, col: 7 })).toEqual({ row: 5, col: 3 });
    expect(remapCell(from, darkroom, { row: 5, col: 1 })).toEqual({ row: 5, col: 1 });
    const later = buildLayout(model, { ...all, cases: model.cases.slice(20) });
    expect(remapCell(from, later, { row: 25, col: 2 })).toEqual({ row: 5, col: 2 });
    expect(remapCell(from, later, { row: 12, col: 2 })).toEqual({ row: 9, col: 2 });
  });
});

describe('matrix scale', () => {
  const layout = buildLayout(model, { cases: model.cases, skins: [], viewports: [], unfolded: false });

  it('fits the width, capped by a third of the height and the step range', () => {
    expect(fitTile(layout, 1024, 768)).toBe(81);
    expect(fitTile(layout, 3840, 900)).toBe(284);
    expect(fitTile(layout, 3840, 2160)).toBe(380);
    expect(fitTile(layout, 400, 900)).toBe(64);
    expect(tileOf('fit', 81)).toBe(81);
    expect(tileOf(150, 81)).toBe(150);
  });

  it('steps to the next size from the one on screen', () => {
    expect(stepFrom(81, 1)).toBe(96);
    expect(stepFrom(81, -1)).toBe(80);
    expect(stepFrom(96, 1)).toBe(120);
    expect(stepFrom(64, -1)).toBe(64);
    expect(stepFrom(380, 1)).toBe(380);
  });
});

describe('magnifier', () => {
  const image = { width: 1440, height: 3600 };

  it('finds the image pixel under the pointer for both framings', () => {
    // Crop: the 144-wide tile covers the image's width; 1 tile pixel is 10 image pixels.
    expect(imagePoint('crop', { width: 144, height: 90 }, image, { x: 72, y: 45 })).toEqual({ x: 720, y: 450 });
    // Whole: the page is fitted by height (scale 0.025) and centred across.
    expect(imagePoint('whole', { width: 144, height: 90 }, image, { x: 72, y: 45 })).toEqual({ x: 720, y: 1800 });
    expect(imagePoint('whole', { width: 144, height: 90 }, image, { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(imagePoint('crop', { width: 0, height: 0 }, image, { x: 0, y: 0 })).toEqual({ x: 720, y: 0 });
  });

  it('centres the loupe on that pixel without passing the image edges', () => {
    const box = { width: 400, height: 300 };
    expect(loupeOffset({ x: 720, y: 450 }, image, box)).toEqual({ x: -520, y: -300 });
    expect(loupeOffset({ x: 0, y: 0 }, image, box)).toEqual({ x: 0, y: 0 });
    expect(loupeOffset({ x: 1440, y: 3600 }, image, box)).toEqual({ x: -1040, y: -3300 });
    expect(loupeOffset({ x: 50, y: 50 }, { width: 200, height: 100 }, box)).toEqual({ x: 100, y: 100 });
  });

  it('sits beside the tile, inside the window', () => {
    const win = { width: 1440, height: 900 };
    const box = loupeSize(win);
    expect(box).toEqual({ width: 560, height: 420 });
    expect(placeLoupe({ x: 300, y: 100, width: 150, height: 90 }, box, win)).toEqual({ x: 466, y: 100 });
    expect(placeLoupe({ x: 1000, y: 800, width: 150, height: 90 }, box, win)).toEqual({ x: 424, y: 464 });
    expect(placeLoupe({ x: 100, y: 0, width: 1300, height: 90 }, box, win)).toEqual({ x: 16, y: 16 });
  });
});

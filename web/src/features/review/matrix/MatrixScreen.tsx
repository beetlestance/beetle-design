import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Banner } from '../../../components/Banner.js';
import { Guide, useScreenGuide } from '../Guide.js';
import { clearedOn } from '../revisions.js';
import type { ReviewModel } from '../model.js';
import { screenKeys, useScreen, type Screen } from '../ScreenTabs.js';
import { ScreenTop } from '../ScreenTop.js';
import { StageNote } from '../Stage.js';
import { caseReview, reviewMarks } from '../reviewState.js';
import { useReviewFile } from '../useReview.js';
import { nextOf, SURROUNDS, useViewPrefs, type ViewPrefs } from '../useViewPrefs.js';
import { FilterPanel } from './FilterPanel.js';
import { activeCount, applyFilters, matchesSearch, NO_FILTERS, type MatrixFilters } from './filters.js';
import { REMOVED_PARAM } from '../compare/link.js';
import { removedSection } from './changes.js';
import { ChangedSince } from './ChangedSince.js';
import { useMatrixCompare, type MatrixCompare } from './useMatrixCompare.js';
import type { Cell } from './gridKeys.js';
import {
  buildLayout,
  STACKED,
  type Beside,
  stackedMetrics,
  WIDE_METRICS,
  type CaseRow,
  type Column,
  type MatrixLayout,
} from './layout.js';
import { MatrixGrid, type GridProps } from './MatrixGrid.js';
import { MatrixTools } from './MatrixTools.js';
import { NoMatch } from './NoMatch.js';
import { movingCells } from '../../../components/boardMoves.js';
import { fitTile, stepFrom, tileOf } from './scale.js';
import { useMatrixPinch } from './useMatrixPinch.js';
import { useLoupe } from './useLoupe.js';
import { useFilters, useFold } from './useMatrixLink.js';
import { useSides, type Sides } from '../../sides/context.js';
import { WANTED_PARAM } from '../../sides/links.js';
import { absentCases, absentShown, withAbsent } from './absent.js';
import { Message } from '../../../components/Message.js';

/** The panel's width with its margins: the grid starts after it on a wide window. */
const PANEL_SPACE = 280;
/** Stacked: what the panel takes, the room right of the pictures, and Fit's thumbnail heights. */
const STACKED_PANEL_SPACE = 272;
const STACKED_GUTTER = 12;
const STACKED_TILE = 130;
/** As a design's Matrix: the thumbnail height at Fit, and the room right of its grid. */
const SHARED_TILE = 150;
const SHARED_GUTTER = 28;

/** The cell of the case and shot in the link (the one last reviewed), or the first cell. */
function startCell(model: ReviewModel, layout: MatrixLayout, caseId: string | null, shotId: string | null): Cell {
  const shot = caseId ? model.shotsOf(caseId).find((s) => s.id === shotId) : undefined;
  const row = layout.rows.find(
    (r) => r.kind === 'case' && r.item.id === caseId && (!shot || r.variant === shot.variant),
  );
  const col = shot ? layout.columns.findIndex((c) => c.skin.id === shot.skin && c.viewport.id === shot.viewport) : 0;
  return { row: row?.kind === 'case' ? row.nav : 0, col: Math.max(0, col) };
}

/** The same as a design's Matrix at the same place, so that switching sides moves nothing. */
function sharedSizing(scale: ViewPrefs['scale'], width: number) {
  const beside = width - PANEL_SPACE - SHARED_GUTTER;
  if (width <= STACKED) return { metrics: stackedMetrics(beside, STACKED_TILE), tile: tileOf(scale, STACKED_TILE) };
  const share = scale === 'fit' ? beside - WIDE_METRICS.headWidth : undefined;
  return { metrics: { ...WIDE_METRICS, share }, tile: tileOf(scale, SHARED_TILE) };
}

/** The grid's metrics and the thumbnail height on screen, for the window beside the filter panel. */
function sizing(
  layout: MatrixLayout,
  scale: ViewPrefs['scale'],
  win: { width: number; height: number },
  shared: boolean,
) {
  if (shared) return sharedSizing(scale, win.width);
  if (win.width > STACKED) {
    const width = win.width - PANEL_SPACE;
    return { metrics: WIDE_METRICS, tile: tileOf(scale, fitTile(layout, width, win.height, WIDE_METRICS)) };
  }
  const width = win.width - STACKED_PANEL_SPACE - STACKED_GUTTER;
  return { metrics: stackedMetrics(width, STACKED_TILE), tile: tileOf(scale, STACKED_TILE) };
}

/** The window's size, for Fit (the grid fills the window below the top layers). */
function useWindowSize() {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    const update = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return size;
}

/** Matrix's keys: screens, scale steps, surround, the filter panel and the guide. */
function useMatrixKeys(
  go: (screen: Screen) => void,
  tile: number,
  prefs: ViewPrefs,
  setPrefs: (change: Partial<ViewPrefs>) => void,
  showSearch: () => void,
) {
  const keys = useScreenGuide({
    ...screenKeys('matrix', go),
    '-': movingCells(() => setPrefs({ scale: stepFrom(tile, -1) })),
    '=': movingCells(() => setPrefs({ scale: stepFrom(tile, 1) })),
    g: () => setPrefs({ surround: nextOf(SURROUNDS, prefs.surround) }),
    '/': showSearch,
  });
  // A pinch over the grid steps like − and +.
  useMatrixPinch((by) => setPrefs({ scale: stepFrom(tile, by) }), keys.guide.step === undefined);
  return keys;
}

const screenClass = (changes: boolean) => `rv mx has-panel${changes ? ' has-changes' : ''}`;

/** The grid's element, for the magnifier. */
function useGridLink() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const onGrid = useCallback((el: HTMLDivElement | null) => setElement(el), []);
  return { element, onGrid };
}

/** The filters and fold from the link, the review file, the comparison, and the layout they give. */
function useMatrixView(model: ReviewModel, project: string) {
  const [filters, setFilters] = useFilters(model);
  const [unfolded, toggleFold] = useFold();
  const review = useReviewFile(project, model.revision.id).data?.value;
  const cmp = useMatrixCompare(model, project, filters, setFilters);
  const shown = useMemo(() => ({ ...filters, changed: cmp.on }), [filters, cmp.on]);
  const changed = cmp.on ? cmp.index?.changedCases : undefined;
  const result = useMemo(() => applyFilters(model, review, shown, changed), [model, review, shown, changed]);
  const removed = useMemo(
    () =>
      cmp.on && cmp.index
        ? removedSection(cmp.index, model, cmp.beforeModel, (item) => matchesSearch(item, filters.q))
        : undefined,
    [cmp.on, cmp.index, model, cmp.beforeModel, filters.q],
  );
  const { pairing, design } = useSides();
  const beside = useMemo(() => besideSizes(design, pairing), [design, pairing]);
  const absent = useMemo(() => absentCases(pairing), [pairing]);
  const all = useMemo(() => withAbsent(model, absent), [model, absent]);
  const layout = useMemo(
    () =>
      buildLayout(all, {
        cases: [...result.cases, ...absentShown(absent, shown)],
        skins: filters.skins,
        viewports: filters.viewports,
        unfolded,
        removed,
        beside,
      }),
    [all, absent, shown, result, filters.skins, filters.viewports, unfolded, removed, beside],
  );
  // An absent state opens in the skin and viewport of its cell, in the design's ids.
  const wantedOf = (row: CaseRow, col: Column) =>
    all.absent?.has(row.item.id)
      ? `${pairing?.skins.toDesign(col.skin.id) ?? ''},${pairing?.viewports.toDesign(col.viewport.id) ?? ''}`
      : undefined;
  return { filters, setFilters, toggleFold, review, result, layout, cmp, all, wantedOf, shared: beside !== undefined };
}

/** The design's sizes as this grid's columns; undefined in a project with screenshots alone. */
function besideSizes(design: Sides['design'], pairing: Sides['pairing']): Beside[] | undefined {
  if (!design || !pairing) return undefined;
  return design.file.viewports.map(({ id, label, width, height }) => ({
    viewport: { id: pairing.viewports.toImplementation(id) ?? `other:${id}`, label, width },
    aspect: width / height,
  }));
}

function emptyTitle(cmp: MatrixCompare, changes: boolean): string {
  if (changes && cmp.index?.changes === 0) return `Nothing changed since ${cmp.label ?? ''}`;
  return 'This revision has no cases';
}

/** Nothing changed since Before, or a revision with no cases: what can be turned off or cleared. */
function NothingToShow(props: { filters: MatrixFilters; cmp: MatrixCompare; changes: boolean; onClear: () => void }) {
  const { filters, cmp, changes } = props;
  if (changes && cmp.state === 'loading') return <Message role="status">Comparing with {cmp.label}</Message>;
  return (
    <Message
      art="empty"
      title={emptyTitle(cmp, changes)}
      actions={
        <>
          {changes && (
            <button type="button" className="btn" onClick={cmp.turnOff}>
              Show every state
            </button>
          )}
          {activeCount(filters) > (changes ? 1 : 0) && (
            <button type="button" className="btn ghost" onClick={props.onClear}>
              Clear filters
            </button>
          )}
        </>
      }
    />
  );
}

/** No case to show: the revision has none, none matches the filters (which can be cleared), or
    nothing changed since Before (Changed since can be turned off). */
/** A link that asks for Changed since where there is no other revision to compare with. */
const OnlyRevision = ({ surround }: { surround: string }) => (
  <div className="mx-empty">
    <StageNote surround={surround}>
      <Message art="empty" title="Changed since: only one revision">
        <p>This project has one revision: push another bundle to compare.</p>
      </Message>
    </StageNote>
  </div>
);

function EmptyMatrix(props: {
  model: ReviewModel;
  surround: string;
  filters: MatrixFilters;
  cmp: MatrixCompare;
  onClear: () => void;
}) {
  const { filters, cmp } = props;
  if (filters.changed && cmp.state === 'only') return <OnlyRevision surround={props.surround} />;
  const changes = filters.changed && cmp.on;
  const comparing = changes && (cmp.state === 'loading' || cmp.index?.changes === 0);
  if (props.model.cases.length > 0 && !comparing)
    return <NoMatch model={props.model} surround={props.surround} filters={filters} onClear={props.onClear} />;
  return (
    <div className="mx-empty">
      <StageNote surround={props.surround}>
        <NothingToShow {...props} changes={changes} />
      </StageNote>
    </div>
  );
}

const ClearedBanner = ({ at }: { at: string | undefined }) =>
  at ? <Banner tone="warn">This version’s pictures {clearedOn(at)}.</Banner> : null;

/** Matrix: every case at once, cases down and skin × viewport across (viewer plan, Matrix).
    A cell, or Enter on it, opens that case and shot in Review. */
export function MatrixScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [params] = useSearchParams();
  const [, go] = useScreen();
  const [prefs, setPrefs] = useViewPrefs();
  const view = useMatrixView(model, project);
  const { filters, setFilters, toggleFold, review, result, layout, cmp } = view;
  const win = useWindowSize();
  // `/` goes to the filter panel's search.
  const search = useRef<HTMLInputElement>(null);
  const showSearch = () => requestAnimationFrame(() => search.current?.focus());
  const link = useGridLink();
  const loupe = useLoupe(link.element);
  const { metrics, tile } = sizing(layout, prefs.scale, win, view.shared);
  const { guide, open } = useMatrixKeys(go, tile, prefs, setPrefs, showSearch);
  const guiding = guide.step !== undefined;
  const start = startCell(model, layout, params.get('case'), params.get('shot'));
  const openCell: GridProps['onOpen'] = (row, col, shot, removed) =>
    go('review', { case: row.item.id, shot, [REMOVED_PARAM]: removed, [WANTED_PARAM]: view.wantedOf(row, col) });
  return (
    <div className={screenClass(Boolean(cmp.view))} data-guide={guide.part}>
      <ScreenTop project={project} model={model} guiding={guiding} onGuide={open} />
      <main id="review-main" className="rv-main" aria-label="Matrix" inert={guiding}>
        <h1 className="sr-only">{`${model.project.name}: Matrix`}</h1>
        <FilterPanel
          model={model}
          filters={filters}
          counts={result.counts}
          onChange={setFilters}
          searchRef={search}
          revisions={<ChangedSince cmp={cmp} shots={model.revision.summary.shots} />}
        />
        <div className="mx-main">
          <MatrixTools
            {...{ model, prefs, tile }}
            onPrefs={setPrefs}
            magnifier={loupe.open !== null}
            onMagnifier={loupe.toggle}
            folded={layout.folded}
            unfolded={layout.unfolded}
            onFold={toggleFold}
            changes={cmp.view && cmp.index && cmp.index.changes > 0 ? cmp.index.counts : undefined}
          />
          {layout.caseRows.length > 0 && !(filters.changed && cmp.state === 'only') ? (
            <MatrixGrid
              key={model.revision.id}
              model={view.all}
              layout={layout}
              tile={tile}
              metrics={metrics}
              frame={prefs.frame}
              surround={prefs.surround}
              start={start}
              onOpen={openCell}
              marksOf={(id) => reviewMarks(caseReview(model, review, id))}
              loupe={loupe}
              onGrid={link.onGrid}
              changes={cmp.view}
            />
          ) : (
            <EmptyMatrix
              {...{ model, filters, cmp }}
              surround={prefs.surround}
              onClear={() => setFilters(NO_FILTERS)}
            />
          )}
        </div>
      </main>
      <ClearedBanner at={model.revision.cleared} />
      <Guide guide={guide} screen="matrix" />
    </div>
  );
}

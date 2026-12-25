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
import { FilterPanel, type SectionCount } from './FilterPanel.js';
import { activeCount, applyFilters, matchesSearch, NO_FILTERS, type MatrixFilters } from './filters.js';
import { REMOVED_PARAM } from '../compare/link.js';
import { removedSection } from './changes.js';
import { ChangedSince } from './ChangedSince.js';
import { useMatrixCompare, type MatrixCompare } from './useMatrixCompare.js';
import type { Cell } from './gridKeys.js';
import {
  buildLayout,
  STACKED,
  stackedMetrics,
  WIDE_METRICS,
  type CaseRow,
  type Column,
  type MatrixLayout,
} from './layout.js';
import { MatrixGrid, type GridProps } from './MatrixGrid.js';
import { MatrixTools } from './MatrixTools.js';
import { NoMatch } from './NoMatch.js';
import { fitTile, stepFrom, tileOf } from './scale.js';
import { useMatrixPinch } from './useMatrixPinch.js';
import { useLoupe } from './useLoupe.js';
import { useFilters, useFold } from './useMatrixLink.js';
import { useSides } from '../../sides/context.js';
import { WANTED_PARAM } from '../../sides/links.js';
import { absentCases, absentShown, withAbsent } from './absent.js';

/** At this width and under, the filter panel is an overlay that opens on demand. */
const NARROW = 760;
/** The panel's width with its margins: the grid starts after it on a wide window. */
const PANEL_SPACE = 280;
/** Stacked: what the panel takes, the room right of the pictures, and Fit's thumbnail heights. */
const STACKED_PANEL_SPACE = 272;
const STACKED_GUTTER = 12;
const STACKED_TILE = 130;
const PHONE_TILE = 96;

/** The cell of the case and shot in the link (the one last reviewed), or the first cell. */
function startCell(model: ReviewModel, layout: MatrixLayout, caseId: string | null, shotId: string | null): Cell {
  const shot = caseId ? model.shotsOf(caseId).find((s) => s.id === shotId) : undefined;
  const row = layout.rows.find(
    (r) => r.kind === 'case' && r.item.id === caseId && (!shot || r.variant === shot.variant),
  );
  const col = shot ? layout.columns.findIndex((c) => c.skin.id === shot.skin && c.viewport.id === shot.viewport) : 0;
  return { row: row?.kind === 'case' ? row.nav : 0, col: Math.max(0, col) };
}

/** The grid's metrics and the thumbnail height on screen, for the window and the panel. */
function sizing(
  layout: MatrixLayout,
  scale: ViewPrefs['scale'],
  win: { width: number; height: number },
  docked: boolean,
) {
  if (win.width > STACKED) {
    const width = win.width - (docked ? PANEL_SPACE : 0);
    return { metrics: WIDE_METRICS, tile: tileOf(scale, fitTile(layout, width, win.height, WIDE_METRICS)) };
  }
  const fit = win.width <= NARROW ? PHONE_TILE : STACKED_TILE;
  const width = win.width - (docked ? STACKED_PANEL_SPACE : 0) - STACKED_GUTTER;
  return { metrics: stackedMetrics(width, fit), tile: tileOf(scale, fit) };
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

/** The filter panel: always open on a wide window, where Escape in it returns focus to the
    grid; on a narrow one an overlay, closed until `/` or the Filters button, that Escape
    closes, returning focus to that button. */
function useFilterPanel(overlay: boolean) {
  const [shown, setShown] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const open = shown || !overlay;
  const close = () => {
    if (!overlay) return document.querySelector<HTMLElement>('.mx-grid [tabindex="0"]')?.focus();
    setShown(false);
    button.current?.focus();
  };
  const show = () => {
    setShown(true);
    requestAnimationFrame(() => search.current?.focus());
  };
  return { open, overlay, button, search, close, show, toggle: () => (open ? close() : show()) };
}

/** Matrix's keys: screens, scale steps, surround, the filter panel and the guide. Escape in
    the panel closes it; on a narrow window, where it covers the grid, Escape anywhere does. */
function useMatrixKeys(
  go: (screen: Screen) => void,
  tile: number,
  prefs: ViewPrefs,
  setPrefs: (change: Partial<ViewPrefs>) => void,
  panel: ReturnType<typeof useFilterPanel>,
) {
  const covering = panel.open && panel.overlay;
  const keys = useScreenGuide(
    {
      ...screenKeys('matrix', go),
      '-': () => setPrefs({ scale: stepFrom(tile, -1) }),
      '=': () => setPrefs({ scale: stepFrom(tile, 1) }),
      g: () => setPrefs({ surround: nextOf(SURROUNDS, prefs.surround) }),
      '/': panel.show,
      ...(covering ? { Escape: panel.close } : {}),
    },
    () => covering && panel.close(),
  );
  // A pinch over the grid steps like − and +.
  const pinchRef = useMatrixPinch((by) => setPrefs({ scale: stepFrom(tile, by) }), keys.guide.step === undefined);
  return { ...keys, pinchRef };
}

const screenClass = (docked: boolean, changes: boolean) =>
  `rv mx${docked ? ' has-panel' : ''}${changes ? ' has-changes' : ''}`;

/** The sections shown, in order, with their cases. */
const sectionsOf = (layout: MatrixLayout): SectionCount[] =>
  layout.rows.flatMap((r) => (r.kind === 'section' ? [{ section: r.section, count: r.count }] : []));

/** The grid's element, for the magnifier, and the section jump it provides. */
function useGridLink() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const jump = useRef<((section: string) => void) | null>(null);
  const onGrid = useCallback((el: HTMLDivElement | null) => setElement(el), []);
  return { element, onGrid, jump };
}

/** Jumps the grid to a section; the overlay panel closes first, as it covers the grid. */
function jumpTo(section: string, link: ReturnType<typeof useGridLink>, panel: { overlay: boolean; close: () => void }) {
  if (panel.overlay) panel.close();
  link.jump.current?.(section);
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
  const { pairing } = useSides();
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
      }),
    [all, absent, shown, result, filters.skins, filters.viewports, unfolded, removed],
  );
  // An absent state opens in the skin and viewport of its cell, in the design's ids.
  const wantedOf = (row: CaseRow, col: Column) =>
    all.absent?.has(row.item.id)
      ? `${pairing?.skins.toDesign(col.skin.id) ?? ''},${pairing?.viewports.toDesign(col.viewport.id) ?? ''}`
      : undefined;
  return { filters, setFilters, toggleFold, review, result, layout, cmp, all, wantedOf };
}

function EmptyTitle({ cmp, changes }: { cmp: MatrixCompare; changes: boolean }) {
  if (changes && cmp.state === 'loading') return <p role="status">Comparing with {cmp.label}</p>;
  if (changes && cmp.index?.changes === 0)
    return <p className="stage-title">{`Nothing changed since ${cmp.label ?? ''}`}</p>;
  return <p className="stage-title">This revision has no cases</p>;
}

/** No case to show: the revision has none, none matches the filters (which can be cleared), or
    nothing changed since Before (Changed since can be turned off). */
function EmptyMatrix(props: {
  model: ReviewModel;
  surround: string;
  filters: MatrixFilters;
  cmp: MatrixCompare;
  onClear: () => void;
}) {
  const { filters, cmp } = props;
  const changes = filters.changed && cmp.on;
  const comparing = changes && (cmp.state === 'loading' || cmp.index?.changes === 0);
  if (props.model.cases.length > 0 && !comparing)
    return <NoMatch model={props.model} filters={filters} onClear={props.onClear} />;
  return (
    <div className="mx-empty">
      <StageNote surround={props.surround}>
        <EmptyTitle cmp={cmp} changes={changes} />
        {changes && (
          <button type="button" className="dock-btn" onClick={cmp.turnOff}>
            Show every case
          </button>
        )}
        {activeCount(filters) > (changes ? 1 : 0) && (
          <button type="button" className="dock-btn" onClick={props.onClear}>
            Clear filters
          </button>
        )}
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
  const panel = useFilterPanel(win.width <= NARROW);
  const link = useGridLink();
  const loupe = useLoupe(link.element);
  const docked = panel.open && !panel.overlay;
  const { metrics, tile } = sizing(layout, prefs.scale, win, docked);
  const { guide, open, pinchRef } = useMatrixKeys(go, tile, prefs, setPrefs, panel);
  const guiding = guide.step !== undefined;
  const start = startCell(model, layout, params.get('case'), params.get('shot'));
  const openCell: GridProps['onOpen'] = (row, col, shot, removed) =>
    go('review', { case: row.item.id, shot, [REMOVED_PARAM]: removed, [WANTED_PARAM]: view.wantedOf(row, col) });
  return (
    <div ref={pinchRef} className={screenClass(docked, Boolean(cmp.view))} data-guide={guide.part}>
      <ScreenTop project={project} model={model} guiding={guiding} onGuide={open} />
      <main id="review-main" className="rv-main" aria-label="Matrix" inert={guiding}>
        <h1 className="sr-only">{`${model.project.name}: Matrix`}</h1>
        <FilterPanel
          model={model}
          open={panel.open}
          filters={filters}
          counts={result.counts}
          sections={sectionsOf(layout)}
          onChange={setFilters}
          onClose={panel.close}
          onJump={(section) => jumpTo(section, link, panel)}
          searchRef={panel.search}
          revisions={<ChangedSince cmp={cmp} />}
        />
        <div className="mx-main">
          <MatrixTools
            {...{ model, prefs, tile }}
            onPrefs={setPrefs}
            panelOpen={panel.open}
            onPanel={panel.toggle}
            panelButton={panel.button}
            magnifier={loupe.open !== null}
            onMagnifier={loupe.toggle}
            folded={layout.folded}
            unfolded={layout.unfolded}
            onFold={toggleFold}
            changes={cmp.view && cmp.index?.counts}
          />
          {layout.caseRows.length > 0 ? (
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
              jumpRef={link.jump}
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

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Guide, useScreenGuide } from '../Guide.js';
import type { ReviewModel } from '../model.js';
import { PathBar } from '../PathBar.js';
import { screenKeys, ScreenTabs, useScreen, type Screen } from '../ScreenTabs.js';
import { StageNote } from '../Stage.js';
import { caseReview, reviewMarks } from '../reviewState.js';
import { useReviewFile } from '../useReview.js';
import { nextOf, SURROUNDS, useViewPrefs, type ViewPrefs } from '../useViewPrefs.js';
import { FilterCard, useFilters } from './FilterCard.js';
import { activeCount, applyFilters, NO_FILTERS } from './filters.js';
import type { Cell } from './gridKeys.js';
import { buildLayout, type MatrixLayout } from './layout.js';
import { MatrixDock } from './MatrixDock.js';
import { MatrixGrid } from './MatrixGrid.js';
import { fitTile, stepFrom, tileOf } from './scale.js';

/** The cell of the case and shot in the link (the one last reviewed), or the first cell. */
function startCell(model: ReviewModel, layout: MatrixLayout, caseId: string | null, shotId: string | null): Cell {
  const shot = caseId ? model.shotsOf(caseId).find((s) => s.id === shotId) : undefined;
  const row = layout.rows.find(
    (r) => r.kind === 'case' && r.item.id === caseId && (!shot || r.variant === shot.variant),
  );
  const col = shot ? layout.columns.findIndex((c) => c.skin.id === shot.skin && c.viewport.id === shot.viewport) : 0;
  return { row: row?.kind === 'case' ? row.nav : 0, col: Math.max(0, col) };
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

/** The filter card's open state; closing returns focus to the dock's Filters button. */
function useFilterCard() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const show = () => {
    setOpen(true);
    requestAnimationFrame(() => search.current?.focus());
  };
  return { open, button, search, close, show, toggle: () => (open ? close() : show()) };
}

/** Matrix's keys: screens, scale steps, surround, the filter card and the guide. */
function useMatrixKeys(
  go: (screen: Screen) => void,
  tile: number,
  prefs: ViewPrefs,
  setPrefs: (change: Partial<ViewPrefs>) => void,
  card: ReturnType<typeof useFilterCard>,
) {
  return useScreenGuide(
    {
      ...screenKeys('matrix', go),
      '-': () => setPrefs({ scale: stepFrom(tile, -1) }),
      '=': () => setPrefs({ scale: stepFrom(tile, 1) }),
      g: () => setPrefs({ surround: nextOf(SURROUNDS, prefs.surround) }),
      '/': card.show,
      ...(card.open ? { Escape: card.close } : {}),
    },
    () => card.open && card.close(),
  );
}

/** Matrix: every case at once, cases down and skin × viewport across (viewer plan, Matrix).
    A cell, or Enter on it, opens that case and shot in Review. */
export function MatrixScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [params] = useSearchParams();
  const [, go] = useScreen();
  const [prefs, setPrefs] = useViewPrefs();
  const [filters, setFilters] = useFilters(model);
  const [unfolded, setUnfolded] = useState(false);
  const card = useFilterCard();
  const review = useReviewFile(project, model.revision.id).data?.value;
  const result = useMemo(() => applyFilters(model, review, filters), [model, review, filters]);
  const layout = useMemo(
    () => buildLayout(model, { cases: result.cases, skins: filters.skins, viewports: filters.viewports, unfolded }),
    [model, result, filters.skins, filters.viewports, unfolded],
  );
  const win = useWindowSize();
  const tile = tileOf(prefs.scale, fitTile(layout, win.width, win.height));
  const start = startCell(model, layout, params.get('case'), params.get('shot'));
  const { guide, open } = useMatrixKeys(go, tile, prefs, setPrefs, card);
  const guiding = guide.step !== undefined;
  return (
    <div className="rv mx" data-guide={guide.part}>
      <header className="rv-top" inert={guiding}>
        <PathBar project={project} model={model} detailsOpen={false} onDetails={() => undefined} />
        <ScreenTabs onGuide={open} />
      </header>
      <main id="review-main" className="rv-main" aria-label="Matrix" inert={guiding}>
        <h1 className="sr-only">{`${model.project.name}: Matrix`}</h1>
        {layout.caseRows.length > 0 ? (
          <MatrixGrid
            key={model.revision.id}
            model={model}
            layout={layout}
            tile={tile}
            frame={prefs.frame}
            surround={prefs.surround}
            start={start}
            onOpen={(row, shot) => go('review', { case: row.item.id, shot })}
            marksOf={(id) => reviewMarks(caseReview(model, review, id))}
            onFold={() => setUnfolded((u) => !u)}
          />
        ) : (
          <StageNote surround={prefs.surround}>
            <p className="stage-title">
              {model.cases.length > 0 ? 'No case matches the filters' : 'This revision has no cases'}
            </p>
            {activeCount(filters) > 0 && (
              <button type="button" className="dock-btn" onClick={() => setFilters(NO_FILTERS)}>
                Clear filters
              </button>
            )}
          </StageNote>
        )}
        {card.open && (
          <FilterCard
            model={model}
            filters={filters}
            counts={result.counts}
            onChange={setFilters}
            onClose={card.close}
            searchRef={card.search}
          />
        )}
        <MatrixDock
          prefs={prefs}
          onPrefs={setPrefs}
          tile={tile}
          filters={activeCount(filters)}
          filtersOpen={card.open}
          onFilters={card.toggle}
          filtersButton={card.button}
        />
      </main>
      <Guide guide={guide} onReview={false} />
    </div>
  );
}

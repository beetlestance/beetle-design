import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Segment, Sep, Surrounds } from '../Dock.js';
import type { ReviewModel } from '../model.js';
import { PathBar } from '../PathBar.js';
import { screenKeys, ScreenTabs, useScreen } from '../ScreenTabs.js';
import { StageNote } from '../Stage.js';
import { caseReview, reviewMarks } from '../reviewState.js';
import { useReviewFile } from '../useReview.js';
import { useReviewKeys } from '../useReviewKeys.js';
import { FRAMES, nextOf, SCALES, SURROUNDS, useViewPrefs, type Scale, type ViewPrefs } from '../useViewPrefs.js';
import type { Cell } from './gridKeys.js';
import { buildLayout, type MatrixLayout } from './layout.js';
import { MatrixGrid } from './MatrixGrid.js';

/** The cell of the case and shot in the link (the one last reviewed), or the first cell. */
function startCell(model: ReviewModel, layout: MatrixLayout, caseId: string | null, shotId: string | null): Cell {
  const shot = caseId ? model.shotsOf(caseId).find((s) => s.id === shotId) : undefined;
  const row = layout.rows.find(
    (r) => r.kind === 'case' && r.item.id === caseId && (!shot || r.variant === shot.variant),
  );
  const col = shot ? layout.columns.findIndex((c) => c.skin.id === shot.skin && c.viewport.id === shot.viewport) : 0;
  return { row: row?.kind === 'case' ? row.nav : 0, col: Math.max(0, col) };
}

const step = (scale: Scale, by: number) =>
  SCALES[Math.max(0, Math.min(SCALES.length - 1, SCALES.indexOf(scale) + by))] as Scale;

function MatrixDock({ prefs, onPrefs }: { prefs: ViewPrefs; onPrefs: (change: Partial<ViewPrefs>) => void }) {
  const titles = { small: 'Small thumbnails (-)', medium: 'Medium thumbnails', large: 'Large thumbnails (=)' };
  const frames = { crop: 'Crop: fill each tile from the top', whole: 'Whole: the whole page, letterboxed' };
  return (
    <div className="rv-dock" role="group" aria-label="View">
      <Segment
        label="Scale"
        choices={SCALES.map((key) => ({
          key,
          label: key[0]?.toUpperCase() + key.slice(1),
          title: titles[key],
          pressed: prefs.scale === key,
          onPick: () => onPrefs({ scale: key }),
        }))}
      />
      <Sep />
      <Segment
        label="Framing"
        choices={FRAMES.map((key) => ({
          key,
          label: key === 'crop' ? 'Crop' : 'Whole',
          title: frames[key],
          pressed: prefs.frame === key,
          onPick: () => onPrefs({ frame: key }),
        }))}
      />
      <Sep />
      <Surrounds value={prefs.surround} onPick={(surround) => onPrefs({ surround })} />
    </div>
  );
}

/** Matrix: every case at once, cases down and skin × viewport across (viewer plan, Matrix).
    A cell, or Enter on it, opens that case and shot in Review. */
export function MatrixScreen({ model, project }: { model: ReviewModel; project: string }) {
  const [params] = useSearchParams();
  const [, go] = useScreen();
  const [prefs, setPrefs] = useViewPrefs();
  const layout = useMemo(() => buildLayout(model), [model]);
  const start = startCell(model, layout, params.get('case'), params.get('shot'));
  const review = useReviewFile(project, model.revision.id).data?.value;
  useReviewKeys({
    ...screenKeys('matrix', go),
    '-': () => setPrefs({ scale: step(prefs.scale, -1) }),
    '=': () => setPrefs({ scale: step(prefs.scale, 1) }),
    g: () => setPrefs({ surround: nextOf(SURROUNDS, prefs.surround) }),
  });
  return (
    <div className="rv mx">
      <header className="rv-top">
        <PathBar project={project} model={model} detailsOpen={false} onDetails={() => undefined} />
        <ScreenTabs />
      </header>
      <main id="review-main" className="rv-main" aria-label="Matrix">
        <h1 className="sr-only">{`${model.project.name}: Matrix`}</h1>
        {layout.caseRows.length > 0 ? (
          <MatrixGrid
            key={model.revision.id}
            model={model}
            layout={layout}
            scale={prefs.scale}
            frame={prefs.frame}
            surround={prefs.surround}
            start={start}
            onOpen={(row, shot) => go('review', { case: row.item.id, shot })}
            marksOf={(id) => reviewMarks(caseReview(model, review, id))}
          />
        ) : (
          <StageNote surround={prefs.surround}>
            <p className="stage-title">This revision has no cases</p>
          </StageNote>
        )}
        <MatrixDock prefs={prefs} onPrefs={setPrefs} />
      </main>
    </div>
  );
}

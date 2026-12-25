/* Matrix, the design's entry: a section per screen with its state rows, skins × viewports across,
   for one content profile. Sizes, zoom and surround stand in the toolbar above the grid. */
import { useCallback, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { tip } from '../../components/HoverLabel.js';
import { Icon } from '../../components/Icon.js';
import { Segment } from '../../components/Segment.js';
import { useTheme } from '../../components/Theme.js';
import { LoupeIcon } from '../review/matrix/MatrixTools.js';
import { useLoupe } from '../review/matrix/useLoupe.js';
import { FRAMES, type Frame } from '../review/useViewPrefs.js';
import { DesignLoupe } from './DesignLoupe.js';
import { resultOf } from './checkStore.js';
import { DesignTop } from './DesignTop.js';
import { findingsOf, plural } from './findings.js';
import { useKept, type Kept } from './kept.js';
import { AbsentRows, AbsentScreens } from './NotInDesign.js';
import { CELL_HEIGHT, MatrixCell, cellWidth } from './MatrixCell.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import { MatrixFilters } from './MatrixFilters.js';
import { byWidth, columnsAt } from './matrixSize.js';
import { chosen, wantedOf, wantedScreens, type Choices } from './matrixFilter.js';
import { stateName, type Design, type ScreenDef, type StateDef } from './model.js';
import { useDesignReview } from './reviewData.js';
import { STANDING_WORDS, standingsOf, type Stood } from './standing.js';
import { useCheckPlan } from './useChecks.js';
import { comboKey } from './useCoverage.js';
import { useStageChrome, type StageChrome } from './useStageChrome.js';
import { Surrounds } from '../review/Dock.js';
import { carried, lookOf, screenPath, useQueryChange } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

interface Columns {
  skins: Design['file']['skins'];
  viewports: Design['file']['viewports'];
}

interface SectionProps {
  workspace: ReadyWorkspace;
  screen: ScreenDef;
  columns: Columns;
  profile: string;
  params: URLSearchParams;
  root: Element | null;
  kept: Kept;
  onLive: (by: number) => void;
  /** The height cells are drawn at, and the tallest viewport's height. */
  size: { height: number; reference: number };
  /** At Fit, how pages stand in their cells; undefined once zoomed. */
  frame: Frame | undefined;
  said: (screen: ScreenDef, state: StateDef) => RowSaid;
}

interface RowSaid extends Stood {
  fails: boolean;
  /** What the checks found; 0 unless this browser has a result for every size and skin of it. */
  findings: number;
}

/** Under a state's name: what was found, where it stands, its open comments, and whether it loads. */
function RowNote({ status, open, fails, findings }: RowSaid) {
  if (status === 'undecided' && !fails && findings === 0) return null;
  return (
    <p className="dz-mxnote">
      {findings > 0 && <span className="is-changes">{plural(findings, 'finding')}</span>}
      {status !== 'undecided' && <span className={`is-${status}`}>{STANDING_WORDS[status].toLowerCase()}</span>}
      {open > 0 && <span>{open} open</span>}
      {fails && <span className="is-changes">does not load</span>}
    </p>
  );
}

function Section(props: SectionProps) {
  const { workspace, screen, columns, profile, params, root, kept, onLive, size, frame } = props;
  const path = screenPath(workspace.project, screen.id);
  const count = `${screen.states.length} ${screen.states.length === 1 ? 'state' : 'states'}`;
  return (
    <section className="dz-mxscreen" aria-label={screen.title}>
      <h2>
        <Link className="dz-mxtitle" to={path + carried(params)}>
          {screen.title} <span>{count}</span>
        </Link>
      </h2>
      {screen.states.map((state) => (
        <div key={state.id} className="dz-mxrow">
          <div className="dz-mxstate">
            <h3 className="dz-mxlabel">{stateName(state.id)}</h3>
            <RowNote {...props.said(screen, state)} />
          </div>
          <div className="dz-mxcells">
            {columns.skins.flatMap((skin) =>
              columns.viewports.map((viewport) => (
                <MatrixCell
                  key={`${skin.id}/${viewport.id}`}
                  design={workspace.design}
                  {...{ screen, state, profile }}
                  skin={skin.id}
                  viewport={viewport}
                  to={path + carried(params, { state: state.id, skin: skin.id, vp: viewport.id })}
                  label={`${screen.title} · ${stateName(state.id)}, ${skin.label}, ${viewport.label}`}
                  root={root}
                  kept={kept}
                  onLive={onLive}
                  frame={frame}
                  cell={`${screen.id}/${state.id}/${skin.id}/${viewport.id}`}
                  {...size}
                />
              )),
            )}
          </div>
        </div>
      ))}
      <AbsentRows
        project={workspace.project}
        screen={screen.id}
        columns={columns}
        params={params}
        fitted={frame !== undefined}
      />
    </section>
  );
}

function Head({ columns, fitted, screens }: { columns: Columns; fitted: boolean; screens: ScreenDef[] }) {
  const states = screens.reduce((n, s) => n + s.states.length, 0);
  if (fitted)
    return (
      <div className="dz-mxhead" aria-hidden="true">
        <span>
          {states} {states === 1 ? 'state' : 'states'} · {screens.length} {screens.length === 1 ? 'screen' : 'screens'}
        </span>
        <div className="dz-mxcells">
          {columns.skins.flatMap((skin) =>
            columns.viewports.map((v) => (
              <span key={`${skin.id}/${v.id}`}>
                <b>{skin.label}</b> {v.label} {v.width}
              </span>
            )),
          )}
        </div>
      </div>
    );
  return (
    <div className="dz-mxhead" aria-hidden="true">
      {columns.skins.map((skin) => (
        <div key={skin.id}>
          <b>{skin.label}</b>
          <div className="dz-mxvps">
            {columns.viewports.map((v) => (
              <span key={v.id} style={{ width: cellWidth(v) }}>
                {v.label} {v.width}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Counts({ screens, live, columns }: { screens: ScreenDef[]; live: number; columns: Columns }) {
  const states = screens.reduce((n, s) => n + s.states.length, 0);
  const { skins, viewports } = columns;
  return (
    <p className="dz-counts" role="status">
      <span className="dz-livechip dz-wide">
        <span className="live-dot" aria-hidden="true" />
        Live cells
      </span>
      <span>
        <b>{screens.length}</b> {screens.length === 1 ? 'screen' : 'screens'} · <b>{states}</b>{' '}
        {states === 1 ? 'state' : 'states'}
      </span>
      <span className="dz-wide">
        <b>{skins.length}</b> {skins.length === 1 ? 'skin' : 'skins'} × <b>{viewports.length}</b>{' '}
        {viewports.length === 1 ? 'viewport' : 'viewports'}
      </span>
      <span className="dz-wide">
        <b>{live}</b> of {states * skins.length * viewports.length} cells rendered
      </span>
    </p>
  );
}

/** What the grid shows of the design, and what it says of each state. The Matrix checks nothing:
    findings are those this browser already has. */
function useShownRows(workspace: ReadyWorkspace, params: URLSearchParams, screens: ScreenDef[], profile: string) {
  const review = useDesignReview(workspace.project).data;
  const standings = standingsOf(workspace.design, review);
  const plan = useCheckPlan(workspace);
  const fails = (screen: ScreenDef, state: StateDef) =>
    workspace.coverage.results.get(comboKey(screen.id, state.id, profile))?.ok === false;
  const stoodAt = (screen: ScreenDef, state: StateDef) => standings.state(screen.id, state.id, fails(screen, state));
  const status = (screen: ScreenDef, state: StateDef) => stoodAt(screen, state).status;
  const findings = (screen: ScreenDef, state: StateDef) => {
    const jobs = plan.byCombo.get(comboKey(screen.id, state.id, profile)) ?? [];
    const complete = jobs.every((job) => resultOf(plan.results, job)?.reason === null);
    return complete ? findingsOf(jobs, plan.results).length : 0;
  };
  const said = (screen: ScreenDef, state: StateDef): RowSaid => ({
    ...stoodAt(screen, state),
    fails: fails(screen, state),
    findings: findings(screen, state),
  });
  return { rows: wantedScreens(screens, wantedOf(params), { status, fails }), said };
}

function useMatrixView(workspace: ReadyWorkspace) {
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const { design } = workspace;
  const choices: Choices = {
    screens: chosen(params, 'screens', design.screens),
    skins: chosen(params, 'skins', design.file.skins),
    vps: chosen(params, 'vps', design.file.viewports),
  };
  const columns: Columns = {
    skins: design.file.skins.filter((s) => choices.skins.includes(s.id)),
    viewports: byWidth(design.file.viewports).filter((v) => choices.vps.includes(v.id)),
  };
  const screens = design.screens.filter((s) => choices.screens.includes(s.id));
  return { params, change, columns, screens, profile: lookOf(design, params, theme).profile.id };
}

const MATRIX_BOARDS = { stage: '.dz-mx', boxes: '.dz-cell[data-w]' };

/** A zoom is a share of the tallest viewport's own pixels. */
function useMatrixZoom(design: Design) {
  const zoom = useBoardZoom('matrix', MATRIX_BOARDS);
  useReviewKeys(zoom.keys);
  const reference = Math.max(...design.file.viewports.map((v) => v.height));
  const fit = CELL_HEIGHT / reference;
  const height = zoom.scaleOf({ scale: fit, wide: fit }) * reference;
  const fitted = zoom.free === undefined && zoom.size === 'fit';
  // At Fit the stylesheet says how tall a cell is.
  const style = (fitted ? {} : { '--cell-h': `${height}px` }) as React.CSSProperties;
  return { zoom, fitted, size: { height, reference }, style };
}

/** Fit, and a step out or in. */
function MatrixSize({ zoom }: { zoom: BoardZoom }) {
  const atFit = zoom.free === undefined && zoom.size === 'fit';
  return (
    <Segment
      label="Size"
      tray
      choices={[
        { key: 'fit', label: 'Fit', title: 'Fit (0)', pressed: atFit, onPick: () => zoom.choose('fit') },
        { key: 'out', label: '−', title: 'Smaller (-)', pressed: false, onPick: () => zoom.step(-1) },
        { key: 'in', label: '+', title: 'Larger (+)', pressed: false, onPick: () => zoom.step(1) },
      ]}
    />
  );
}

const FRAME_WORDS: Record<Frame, [label: string, title: string]> = {
  crop: ['Crop', 'Crop: fill each cell from the top'],
  whole: ['Whole', 'Whole: the whole page, letterboxed'],
};

function Toolbar(props: {
  zoom: BoardZoom;
  chrome: StageChrome;
  loupe: ReturnType<typeof useLoupe>;
  onFilters: () => void;
  children: ReactNode;
}) {
  const { zoom, chrome, loupe, onFilters, children } = props;
  return (
    <div className="dz-mxbar" role="toolbar" aria-label="View">
      <button type="button" className="btn ghost dz-narrow" onClick={onFilters}>
        <Icon name="sidebar" />
        Filters
      </button>
      <MatrixSize zoom={zoom} />
      <Segment
        label="Framing"
        tray
        choices={FRAMES.map((key) => ({
          key,
          label: FRAME_WORDS[key][0],
          title: FRAME_WORDS[key][1],
          pressed: chrome.prefs.frame === key,
          onPick: () => chrome.setPrefs({ frame: key }),
        }))}
      />
      <button
        type="button"
        className="icon-btn"
        aria-label="Magnifier"
        aria-pressed={loupe.open !== null}
        {...tip('Magnifier (z): or hold ⌥ over a cell')}
        onClick={loupe.toggle}
      >
        <LoupeIcon />
      </button>
      <Surrounds value={chrome.prefs.surround} onPick={(surround) => chrome.setPrefs({ surround })} />
      {children}
    </div>
  );
}

export function DesignMatrix({ workspace }: { workspace: ReadyWorkspace }) {
  const view = useMatrixView(workspace);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const kept = useKept();
  const [live, setLive] = useState(0);
  const chrome = useStageChrome();
  const onLive = useCallback((by: number) => setLive((n) => n + by), []);
  const { params, columns, screens, profile } = view;
  const { rows, said } = useShownRows(workspace, params, screens, profile);
  const { zoom, fitted, size, style } = useMatrixZoom(workspace.design);
  const loupe = useLoupe(root);
  const frame = fitted ? chrome.prefs.frame : undefined;
  const grid = {
    '--vp': columnsAt(columns.viewports),
    '--skins': columns.skins.length,
  } as React.CSSProperties;
  const all = rows.length === workspace.design.screens.length && !params.get('find') && !params.get('stands');
  return (
    <>
      <DesignTop workspace={workspace} view="matrix" />
      <main
        id="design-main"
        className={`rv-main dz-mx surround-${chrome.prefs.surround}${fitted ? ' is-fit' : ''}`}
        style={{ ...style, ...grid }}
        ref={(element) => {
          setRoot(element);
          zoom.rootRef(element);
        }}
      >
        <h1 className="sr-only">{`${workspace.answer.project.name}: Matrix`}</h1>
        <Toolbar zoom={zoom} chrome={chrome} loupe={loupe} onFilters={chrome.togglePanel}>
          <Counts screens={rows} live={live} columns={columns} />
        </Toolbar>
        <Head columns={columns} fitted={fitted} screens={rows} />
        {rows.length === 0 && <p className="dz-mxnone">No state matches these filters.</p>}
        {rows.map((screen) => (
          <Section
            key={screen.id}
            {...{ workspace, screen, columns, profile, params, root, kept, onLive, size, frame, said }}
          />
        ))}
        {all && !params.get('only') && (
          <AbsentScreens project={workspace.project} columns={columns} params={params} fitted={fitted} />
        )}
      </main>
      <DesignLoupe design={workspace.design} profile={profile} frame={chrome.prefs.frame} root={root} loupe={loupe} />
      <MatrixFilters
        design={workspace.design}
        params={params}
        profile={profile}
        onChange={view.change}
        open={chrome.sheet}
        onClose={chrome.closeSheet}
      />
    </>
  );
}

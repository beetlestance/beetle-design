/* Matrix, the design's entry: a section per screen with its state rows, skins × viewports across,
   for one content profile. Sizes, zoom and surround stand in the toolbar above the grid. */
import { WindowRows } from '../../components/WindowRows.js';
import { movingCells } from '../../components/boardMoves.js';
import { useSides } from '../sides/context.js';
import { linesOf, type Line } from './matrixLines.js';
import { memo, useCallback, useMemo, useState, useLayoutEffect, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { MatrixBar, plural, type Count, type Scale } from '../sides/MatrixBar.js';
import { useTheme } from '../../components/Theme.js';
import { useLoupe } from '../review/matrix/useLoupe.js';
import type { Frame } from '../review/useViewPrefs.js';
import { DesignLoupe } from './DesignLoupe.js';
import { resultOf } from './checkStore.js';
import { DesignTop } from './DesignTop.js';
import { byPage, findingsOf, ofState, plural as counted } from './findings.js';
import { Absent } from './NotInDesign.js';
import { CELL_HEIGHT, MatrixCell, cellWidth } from './MatrixCell.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import { MatrixFilters } from './MatrixFilters.js';
import { MatrixGroupHead } from './MatrixGroupHead.js';
import { byWidth, columnsAt } from './matrixSize.js';
import { useMatrixImages, type MatrixImages } from './matrixImages.js';
import { chosen, wantedOf, wantedScreens, type Choices } from './matrixFilter.js';
import { stateName, type Design, type ScreenDef, type StateDef } from './model.js';
import { useDesignReview } from './reviewData.js';
import { STANDING_WORDS, standingsOf, type Stood } from './standing.js';
import { useMatrixChecks } from './useKeptForDesign.js';
import { comboKey, useFailures } from './useCoverage.js';
import { useStageChrome } from './useStageChrome.js';
import { carried, lookOf, screenPath, useQueryChange, type Change } from './view.js';
import type { ReadyWorkspace } from './workspace.js';
import { Message } from '../../components/Message.js';

interface Columns {
  skins: Design['file']['skins'];
  viewports: Design['file']['viewports'];
}

interface SectionProps {
  project: string;
  design: Design;
  screen: ScreenDef;
  columns: Columns;
  profile: string;
  params: URLSearchParams;
  images: MatrixImages;
  /** The tallest viewport's height. */
  reference: number;
  /** At Fit, how pages stand in their cells; undefined once zoomed. */
  frame: Frame | undefined;
  said: Said;
}

interface RowSaid extends Stood {
  fails: boolean;
  /** What the checks found; 0 unless this browser has a result for every size and skin of it. */
  findings: number;
  /** The same for each page alone, by `skin/viewport`. */
  pages: ReadonlyMap<string, number>;
}

/** What is said of each state, by `screen/state`. */
type Said = ReadonlyMap<string, RowSaid>;

const saidOf = (said: Said, screen: ScreenDef, state: StateDef) => said.get(`${screen.id}/${state.id}`) as RowSaid;

/** Under a state's name: what was found, where it stands, its open comments, and whether it loads. */
function RowNote({ status, open, fails, findings }: RowSaid) {
  if (status === 'undecided' && !fails && findings === 0) return null;
  return (
    <p className="dz-mxnote">
      {findings > 0 && <span className="is-changes">{counted(findings, 'finding')}</span>}
      {status !== 'undecided' && <span className={`is-${status}`}>{STANDING_WORDS[status].toLowerCase()}</span>}
      {open > 0 && <span>{open} open</span>}
      {fails && <span className="is-changes">does not load</span>}
    </p>
  );
}

type RowProps = Omit<SectionProps, 'project' | 'said'> & { state: StateDef; path: string } & RowSaid;

const MatrixRow = memo(function MatrixRow(props: RowProps) {
  const { design, screen, state, path, columns, profile, params, images, frame, reference } = props;
  return (
    <div className="dz-mxrow" role="group" aria-label={screen.title}>
      <div className="dz-mxstate">
        <h3 className="dz-mxlabel">{stateName(state.id)}</h3>
        <RowNote {...props} />
      </div>
      <div className="dz-mxcells">
        {columns.skins.flatMap((skin) =>
          columns.viewports.map((viewport) => (
            <MatrixCell
              key={`${skin.id}/${viewport.id}`}
              design={design}
              {...{ screen, state, profile }}
              skin={skin.id}
              viewport={viewport}
              to={path + carried(params, { state: state.id, skin: skin.id, vp: viewport.id })}
              label={`${screen.title} · ${stateName(state.id)}, ${skin.label}, ${viewport.label}`}
              images={images}
              frame={frame}
              cell={`${screen.id}/${state.id}/${skin.id}/${viewport.id}`}
              findings={props.pages.get(`${skin.id}/${viewport.id}`) ?? 0}
              reference={reference}
            />
          )),
        )}
      </div>
    </div>
  );
});

type GridProps = Omit<SectionProps, 'screen'> & {
  screens: ScreenDef[];
  includeExtra: boolean;
  root: HTMLElement | null;
  layout: string;
};

function GridRows(props: GridProps) {
  const { project, design, screens, includeExtra, columns, params, frame, profile, images, reference, root, layout } =
    props;
  const groups = useSides().pairing?.groups;
  const lines = useMemo(() => linesOf(screens, groups ?? [], includeExtra), [screens, groups, includeExtra]);
  function render(line: Line) {
    if (line.kind === 'group') return <MatrixGroupHead name={line.name} next={line.next} />;
    if (line.kind === 'absent')
      return (
        <Absent {...{ project, columns, params }} group={line.group} unit={line.unit} fitted={frame !== undefined} />
      );
    if (line.kind === 'extra')
      return (
        <div className="dz-mxscreen">
          <h2>
            <span className="dz-mxtitle">
              {line.group.title} <span>not in the design</span>
            </span>
          </h2>
        </div>
      );
    const { screen } = line;
    const path = screenPath(project, screen.id);
    if (line.kind === 'heading')
      return (
        <div className="dz-mxscreen">
          <h2>
            <Link className="dz-mxtitle" to={path + carried(params)}>
              {screen.title}{' '}
              <span>
                {screen.states.length} {screen.states.length === 1 ? 'state' : 'states'}
              </span>
            </Link>
          </h2>
        </div>
      );
    const { state } = line;
    return (
      <MatrixRow
        {...{ screen, columns, profile, params, images, frame, reference, design, state, path }}
        {...saidOf(props.said, screen, state)}
      />
    );
  }
  return <WindowRows rows={lines} root={root} layout={layout} render={render} />;
}

/** The column names, one per theme and size, as the implementation's Matrix writes them. */
function Head({ columns, fitted }: { columns: Columns; fitted: boolean }) {
  return (
    <div className="dz-mxhead" aria-hidden="true">
      <span className="dz-mxcorner">Screen and state</span>
      <div className="dz-mxcells">
        {columns.skins.flatMap((skin) =>
          columns.viewports.map((v) => (
            <span key={`${skin.id}/${v.id}`} style={fitted ? undefined : { width: cellWidth(v) }}>
              {skin.label} · {v.label}
            </span>
          )),
        )}
      </div>
    </div>
  );
}

/** What is in the grid, in the words the implementation's Matrix uses. */
function countsOf(screens: ScreenDef[], said: Said): Count[] {
  const states = screens.flatMap((screen) => screen.states.map((state) => saidOf(said, screen, state)));
  const findings = states.reduce((n, s) => n + s.findings, 0);
  return [
    { n: screens.length, words: plural(screens.length, 'screen') },
    { n: states.length, words: plural(states.length, 'state') },
    { n: findings, words: plural(findings, 'finding') },
    { n: states.filter((s) => s.fails).length, words: 'does not load' },
  ];
}

/** What the grid shows of the design, and what it says of each state. The Matrix checks nothing:
    findings are those this browser already has. */
function useShownRows(workspace: ReadyWorkspace, params: URLSearchParams, screens: ScreenDef[], profile: string) {
  const review = useDesignReview(workspace.project).data;
  const { design, coverage } = workspace;
  const failures = useFailures(coverage);
  const standings = standingsOf(design, review);
  const { byCombo, results } = useMatrixChecks(design);
  const said = useMemo(() => {
    const of = (screen: ScreenDef, state: StateDef): RowSaid => {
      const combo = comboKey(screen.id, state.id, profile);
      const fails = failures.get(combo)?.ok === false;
      const jobs = byCombo.get(combo) ?? [];
      const complete = jobs.every((job) => resultOf(results, job)?.reason === null);
      return {
        ...standings.state(screen.id, state.id, fails),
        fails,
        findings: complete ? ofState(findingsOf(jobs, results)).length : 0,
        pages: complete ? byPage(jobs, results) : new Map(),
      };
    };
    return new Map(design.screens.flatMap((s) => s.states.map((t) => [`${s.id}/${t.id}`, of(s, t)] as const)));
  }, [design, standings, failures, byCombo, results, profile]);
  const rows = useMemo(() => {
    const sorted = {
      status: (screen: ScreenDef, state: StateDef) => saidOf(said, screen, state).status,
      fails: (screen: ScreenDef, state: StateDef) => saidOf(said, screen, state).fails,
    };
    return wantedScreens(screens, wantedOf(params), sorted);
  }, [screens, params, said]);
  const counts = useMemo(() => countsOf(rows, said), [rows, said]);
  return { rows, said, counts };
}

/** The chosen filters in a few words, or what was searched for. */
function whyNone(design: Design, params: URLSearchParams): string {
  const states = design.screens.reduce((n, screen) => n + screen.states.length, 0);
  const among = `Nothing in ${states} ${states === 1 ? 'state' : 'states'}`;
  const { search, problems, review } = wantedOf(params);
  if (search.trim()) return `${among} contains “${search.trim()}”.`;
  const few = (key: 'screens' | 'skins' | 'vps', all: { id: string; label: string }[]) => {
    const now = chosen(params, key, all);
    return now.length === all.length ? [] : all.filter((x) => now.includes(x.id)).map((x) => x.label);
  };
  const words = [
    ...(problems ? ['Problems only'] : []),
    ...(review ? [STANDING_WORDS[review]] : []),
    ...few('skins', design.file.skins),
    ...few('vps', design.file.viewports),
    ...few(
      'screens',
      design.screens.map((s) => ({ id: s.id, label: s.title })),
    ),
  ];
  return words.length ? `${among} matches ${words.join(', ')}.` : '';
}

const NO_FILTER = {
  find: undefined,
  only: undefined,
  stands: undefined,
  screens: undefined,
  skins: undefined,
  vps: undefined,
};

/** No state matches the filters: why, and a way back to all of them. */
function NoState(props: { design: Design; params: URLSearchParams; onChange: (change: Change) => void }) {
  const why = whyNone(props.design, props.params);
  return (
    <div className="stage-note">
      <Message
        art="nomatch"
        title="No state matches these filters."
        actions={
          <button type="button" className="btn" onClick={() => props.onChange(NO_FILTER)}>
            Clear filters
          </button>
        }
      >
        {why && <p>{why}</p>}
      </Message>
    </div>
  );
}

function useMatrixView(workspace: ReadyWorkspace) {
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const { design } = workspace;
  const shown = useMemo(() => {
    const choices: Choices = {
      screens: chosen(params, 'screens', design.screens),
      skins: chosen(params, 'skins', design.file.skins),
      vps: chosen(params, 'vps', design.file.viewports),
    };
    const columns: Columns = {
      skins: design.file.skins.filter((s) => choices.skins.includes(s.id)),
      viewports: byWidth(design.file.viewports).filter((v) => choices.vps.includes(v.id)),
    };
    return { columns, screens: design.screens.filter((s) => choices.screens.includes(s.id)) };
  }, [design, params]);
  return { params, change, ...shown, profile: lookOf(design, params, theme).profile.id };
}

const MATRIX_BOARDS = { stage: '.dz-mx', boxes: '.dz-cell[data-w]', middle: false };

/** A zoom is a share of the tallest viewport's own pixels. */
function useMatrixZoom(design: Design) {
  const zoom = useBoardZoom('matrix', MATRIX_BOARDS);
  useReviewKeys(Object.fromEntries(Object.entries(zoom.keys).map(([key, act]) => [key, act && movingCells(act)])));
  const reference = Math.max(...design.file.viewports.map((v) => v.height));
  const fit = CELL_HEIGHT / reference;
  const height = zoom.scaleOf({ scale: fit, wide: fit }) * reference;
  const fitted = zoom.free === undefined && zoom.size === 'fit';
  // At Fit the stylesheet says how tall a cell is.
  const style = (fitted ? {} : { '--cell-h': `${height}px` }) as React.CSSProperties;
  return { zoom, fitted, reference, style };
}

const scaleOf = (zoom: BoardZoom): Scale => ({
  fitted: zoom.free === undefined && zoom.size === 'fit',
  onFit: movingCells(() => zoom.choose('fit')),
  onSmaller: movingCells(() => zoom.step(-1)),
  onLarger: movingCells(() => zoom.step(1)),
});

interface MatrixProps {
  workspace: ReadyWorkspace;
  position: RefObject<{ version: string; top: number; left: number }>;
}
export function DesignMatrix({ workspace, position }: MatrixProps) {
  const view = useMatrixView(workspace);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const chrome = useStageChrome();
  const { params, columns, screens, profile } = view;
  const { rows, said, counts } = useShownRows(workspace, params, screens, profile);
  const { zoom, fitted, reference, style } = useMatrixZoom(workspace.design);
  // The same function each time, or the grid is let go of and taken again at every draw.
  const gridRef = useCallback(
    (element: HTMLDivElement | null) => {
      setRoot(element);
      zoom.rootRef(element);
    },
    [zoom.rootRef],
  );
  const loupe = useLoupe(root);
  const frame = fitted ? chrome.prefs.frame : undefined;
  const version = workspace.design.versionId;
  useLayoutEffect(() => {
    if (!root) return;
    const last = position.current;
    if (last.version === version) root.scrollTo(last.left, last.top);
    return () => {
      position.current = { version, top: root.scrollTop, left: root.scrollLeft };
    };
  }, [position, root, version]);
  const images = useMatrixImages(root);
  const grid = {
    '--vp': columnsAt(columns.viewports),
    '--skins': columns.skins.length,
  } as React.CSSProperties;
  const all = rows.length === workspace.design.screens.length && !params.get('find') && !params.get('stands');
  return (
    // Takes no box of its own: it gives the Matrix's measures to the grid and the panel.
    <div className="mx mx-wrap">
      <DesignTop workspace={workspace} view="matrix" />
      <main id="design-main" className="rv-main mx-main">
        <h1 className="sr-only">{`${workspace.answer.project.name}: Matrix`}</h1>
        <MatrixBar
          scale={scaleOf(zoom)}
          frame={chrome.prefs.frame}
          onFrame={(next) => chrome.setPrefs({ frame: next })}
          magnifier={loupe.open !== null}
          onMagnifier={loupe.toggle}
          surround={chrome.prefs.surround}
          onSurround={(surround) => chrome.setPrefs({ surround })}
          counts={counts}
        />
        <div
          className={`mx-grid dz-mx surround-${chrome.prefs.surround}${fitted ? ' is-fit' : ''}`}
          style={{ ...style, ...grid }}
          ref={gridRef}
        >
          {rows.length > 0 && <Head columns={columns} fitted={fitted} />}
          {rows.length === 0 && <NoState design={workspace.design} params={params} onChange={view.change} />}
          <GridRows
            screens={rows}
            root={root}
            includeExtra={all && !params.get('only')}
            layout={JSON.stringify([style, grid, fitted])}
            {...{ columns, profile, params, images, frame, said, reference }}
            project={workspace.project}
            design={workspace.design}
          />
        </div>
      </main>
      <DesignLoupe design={workspace.design} profile={profile} frame={chrome.prefs.frame} root={root} loupe={loupe} />
      <MatrixFilters design={workspace.design} params={params} profile={profile} onChange={view.change} />
    </div>
  );
}

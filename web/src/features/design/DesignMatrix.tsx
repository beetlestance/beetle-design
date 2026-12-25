/* Matrix, the design's entry: a section per screen with its state rows, skins × viewports across,
   for one content profile. */
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icon.js';
import { Segment } from '../../components/Segment.js';
import { useTheme } from '../../components/Theme.js';
import { DesignDock } from './DesignDock.js';
import { DesignTop } from './DesignTop.js';
import { useKept, type Kept } from './kept.js';
import { AbsentRows, AbsentScreens } from './NotInDesign.js';
import { CELL_HEIGHT, MatrixCell, cellWidth } from './MatrixCell.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { useBoardZoom, type BoardZoom } from './useBoardZoom.js';
import { MatrixFilters, chosen, type Choices } from './MatrixFilters.js';
import { stateName, type Design, type ScreenDef } from './model.js';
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
}

function Section(props: SectionProps) {
  const { workspace, screen, columns, profile, params, root, kept, onLive, size } = props;
  const path = screenPath(workspace.project, screen.id);
  const count = `${screen.states.length} ${screen.states.length === 1 ? 'state' : 'states'}`;
  return (
    <section className="dz-mxscreen" aria-label={screen.title}>
      <h2>
        <Link className="dz-mxtitle" to={path + carried(params)}>
          {screen.title} <span>{count}</span>
          <Icon name="next" />
        </Link>
      </h2>
      {screen.states.map((state) => (
        <div key={state.id}>
          <h3 className="dz-mxlabel">{stateName(state.id)}</h3>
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
                  {...size}
                />
              )),
            )}
          </div>
        </div>
      ))}
      <AbsentRows project={workspace.project} screen={screen.id} columns={columns} params={params} />
    </section>
  );
}

function Head({ columns }: { columns: Columns }) {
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

function Counts(props: { screens: ScreenDef[]; columns: Columns; profile: string; live: number }) {
  const { screens, columns, profile, live } = props;
  const states = screens.reduce((n, s) => n + s.states.length, 0);
  const claimed = screens.filter((s) => s.profiles.includes(profile)).reduce((n, s) => n + s.states.length, 0);
  return (
    <p className="dz-counts">
      <span className="dz-badge">Live cells</span>
      <span>
        <b>{screens.length}</b> screens · <b>{states}</b> states
      </span>
      <span>
        <b>{columns.skins.length}</b> skins × <b>{columns.viewports.length}</b> viewports
      </span>
      <span>
        profile <b>{profile}</b>
      </span>
      <span>
        <b>{live}</b> of {claimed * columns.skins.length * columns.viewports.length} cells rendered
      </span>
    </p>
  );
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
    viewports: design.file.viewports.filter((v) => choices.vps.includes(v.id)),
  };
  const screens = design.screens.filter((s) => choices.screens.includes(s.id));
  return { params, change, choices, columns, screens, profile: lookOf(design, params, theme).profile.id };
}

const MATRIX_BOARDS = { stage: '.dz-mx', boxes: '.dz-cell[data-w]' };

/** Cells are 150 px tall at Fit; a zoom is a share of the tallest viewport's own pixels. */
function useMatrixZoom(design: Design) {
  const zoom = useBoardZoom('matrix', MATRIX_BOARDS);
  useReviewKeys(zoom.keys);
  const reference = Math.max(...design.file.viewports.map((v) => v.height));
  const fit = CELL_HEIGHT / reference;
  const height = zoom.scaleOf({ scale: fit, wide: fit }) * reference;
  const style = { '--cell-h': `${height}px` } as React.CSSProperties;
  return { zoom, size: { height, reference }, style };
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

export function DesignMatrix({ workspace }: { workspace: ReadyWorkspace }) {
  const view = useMatrixView(workspace);
  const [root, setRoot] = useState<Element | null>(null);
  const kept = useKept();
  const [live, setLive] = useState(0);
  const [sheet, setSheet] = useState(false);
  const onLive = useCallback((by: number) => setLive((n) => n + by), []);
  const { params, columns, screens, profile } = view;
  const { zoom, size, style } = useMatrixZoom(workspace.design);
  return (
    <>
      <DesignTop workspace={workspace} view="matrix" />
      <main
        id="design-main"
        className="rv-main dz-mx"
        style={style}
        ref={(element) => {
          setRoot(element);
          zoom.rootRef(element);
        }}
      >
        <h1 className="sr-only">{`${workspace.answer.project.name}: Matrix`}</h1>
        <Counts screens={screens} columns={columns} profile={profile} live={live} />
        <Head columns={columns} />
        {screens.map((screen) => (
          <Section
            key={screen.id}
            workspace={workspace}
            screen={screen}
            columns={columns}
            profile={profile}
            params={params}
            root={root}
            kept={kept}
            onLive={onLive}
            size={size}
          />
        ))}
        {screens.length === workspace.design.screens.length && (
          <AbsentScreens project={workspace.project} columns={columns} params={params} />
        )}
      </main>
      <MatrixFilters
        design={workspace.design}
        choices={view.choices}
        onChange={(key, ids) => view.change({ [key]: ids.join(',') })}
        open={sheet}
        onClose={() => setSheet(false)}
      />
      <DesignDock
        groups={{
          panel: (
            <button type="button" className="dock-btn dz-narrow" onClick={() => setSheet(!sheet)}>
              Filters
            </button>
          ),
          zoom: <MatrixSize zoom={zoom} />,
          look: (
            <Segment
              label="Content profile"
              tray
              choices={workspace.design.file.profiles.map((p) => ({
                key: p.id,
                label: p.label,
                title: `${p.label} content`,
                pressed: p.id === profile,
                onPick: () => view.change({ profile: p.id }),
              }))}
            />
          ),
        }}
      />
    </>
  );
}

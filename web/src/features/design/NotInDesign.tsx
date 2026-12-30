/* What the implementation has and the design does not: the frame Review shows for such a case, and
   its rows in Matrix. */
import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Message } from '../../components/Message.js';
import { useTheme } from '../../components/Theme.js';
import { useSides } from '../sides/context.js';
import { toImplementation } from '../sides/links.js';
import { TalkButtons } from '../sides/TalkButtons.js';
import { useReviewKeys } from '../review/useReviewKeys.js';
import { useViewPrefs } from '../review/useViewPrefs.js';
import { DesignComments } from './DesignComments.js';
import { DesignExport } from './DesignExport.js';
import type { Group, Unit } from '../sides/pairing.js';
import { DesignTop } from './DesignTop.js';
import { cellSize } from './MatrixCell.js';
import type { Design, ScreenDef } from './model.js';
import { isUnfixed } from './places.js';
import { defaultState } from './usePlay.js';
import { useReviewing } from './useReviewing.js';
import { DesignRail } from './DesignRail.js';
import { carried, lookOf, screenPath } from './view.js';
import { versionLabel } from './versions.js';
import type { ReadyWorkspace } from './workspace.js';

interface Props {
  workspace: ReadyWorkspace;
  unit: Unit;
}

type Look = ReturnType<typeof lookOf>;

interface Talk {
  buttons: ReactNode;
  panel: ReactNode;
}

const NO_TALK: Talk = { buttons: null, panel: false };

function Shown({ workspace, unit, look, talk = NO_TALK }: Props & { look: Look; talk?: Talk | undefined }) {
  const sides = useSides();
  const { screen: id = '' } = useParams();
  const [params] = useSearchParams();
  const [{ surround }] = useViewPrefs();
  const { answer, version } = workspace;
  const place = { key: unit.key, skin: look.skin.id, viewport: look.viewport.id };
  const label = versionLabel(answer.versions, version);
  const beside = sides.pairing?.groupOf(unit.key)?.id ?? id;
  return (
    <>
      <DesignTop workspace={workspace} view="review" screen={beside} at={place}>
        {talk.buttons}
      </DesignTop>
      <main id="design-main" className={`rv-main dz-stage surround-${surround}${talk.panel ? ' is-talk' : ''}`}>
        <h1 className="sr-only">{`${answer.project.name}: ${unit.name}`}</h1>
        <div className="stage-note">
          <Message
            art="empty"
            title="Not in the design"
            actions={
              <Link className="btn" to={toImplementation(sides, 'review', params, place)}>
                See the implementation
              </Link>
            }
          >
            <p>{`${unit.name} is implemented but not in ${label}.`}</p>
          </Message>
        </div>
      </main>
      <DesignRail workspace={workspace} screen={beside} current={unit.key} />
      {talk.panel}
    </>
  );
}

/** The screen the design does have keeps its comments beside a case it does not. */
function Commented(props: Props & { look: Look; screen: ScreenDef }) {
  const { workspace, screen, look } = props;
  const reviewing = useReviewing(workspace, { screen, state: defaultState(screen), stateless: true, run: true, look });
  useReviewKeys({ t: () => reviewing.toggle('comments') });
  const expanded = reviewing.panel === 'comments';
  const buttons = (
    <TalkButtons
      comments={{
        count: [...reviewing.mine, ...reviewing.earlier].filter((p) => isUnfixed(p.comment)).length,
        expanded,
        onToggle: () => reviewing.toggle('comments'),
      }}
      findings={{ expanded: false, why: 'this case is not in the design', onToggle: () => undefined }}
    />
  );
  const panel = expanded && <DesignComments {...{ workspace, reviewing }} component="absent" />;
  return (
    <>
      <Shown {...props} talk={{ buttons, panel }} />
      <DesignExport workspace={workspace} reviewing={reviewing} />
    </>
  );
}

export function NotInDesign({ workspace, unit }: Props) {
  const sides = useSides();
  const [params] = useSearchParams();
  const look = lookOf(workspace.design, params, useTheme());
  const group = sides.pairing?.groupOf(unit.key);
  const screen = workspace.design.screens.find((s) => s.id === group?.id);
  if (!screen) return <Shown {...{ workspace, unit, look }} />;
  return <Commented key={screen.id} {...{ workspace, unit, look, screen }} />;
}

/** A case's row in Matrix: the columns, with nothing to draw. */
export function Absent(props: RowProps & { group: Group; unit: Unit }) {
  const { project, group, unit, columns, params } = props;
  const path = screenPath(project, group.id);
  return (
    <div className="dz-mxrow">
      <div className="dz-mxstate">
        <h3 className="dz-mxlabel">{unit.title}</h3>
      </div>
      <div className="dz-mxcells">
        {columns.skins.flatMap((skin) =>
          columns.viewports.map((viewport) => (
            <div
              key={`${skin.id}/${viewport.id}`}
              className="dz-cell is-idle"
              style={props.fitted ? undefined : cellSize(viewport)}
            >
              <span className="dz-ph">Not in the design</span>
              <Link
                className="dz-open"
                to={path + carried(params, { case: unit.key, skin: skin.id, vp: viewport.id })}
                aria-label={`Open ${unit.name}, ${skin.label}, ${viewport.label}: not in the design`}
              />
            </div>
          )),
        )}
      </div>
    </div>
  );
}

interface Columns {
  skins: Design['file']['skins'];
  viewports: Design['file']['viewports'];
}

interface RowProps {
  project: string;
  columns: Columns;
  params: URLSearchParams;
  /** The cells are sized by the grid, not by their viewports. */
  fitted: boolean;
}

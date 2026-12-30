import { screenPreview } from './preview.js';
/* A design's problem looked at in one of its places: the picture, the part, and Review there. */
import type { BreakProblem } from './breakUi/breakProblems.js';
import { showBreak } from './breakUi/breakShot.js';
import { reviewAt, type At } from './problemAt.js';
import { NoPicture, type Shown } from '../checks/Detail.js';
import { PartName } from '../../components/PartName.js';
import type { Anchor } from '../../../frame/protocol.js';
import type { CheckProblem, Unloaded } from './checkProblems.js';
import { stageOf } from './componentBoard.js';
import type { ComponentProblem } from './componentProblems.js';
import type { Spot } from './componentFiles.js';
import type { StructureProblem } from './structure/problems.js';
import { resultOf } from './checkStore.js';
import { boardComponent, isBoard } from './boards.js';
import type { StyleProblem } from './stylesInUse/problems.js';
import { showStyle } from './stylesInUse/showStyle.js';
import type { Finding } from './findings.js';
import { LivePicture, SavedPicture } from './LivePicture.js';
import { contentOfAll } from './folders.js';
import { screenUnder, drawingOf, stateName, titleOf, type Design } from './model.js';
import { defaultState } from './usePlay.js';
import { onPart, partName } from './partName.js';
import { carried, screenPath } from './view.js';
import { written, type WayProblem } from './wayProblems.js';

export type DesignProblem = CheckProblem | BreakProblem | ComponentProblem | StyleProblem | WayProblem;
export type { At };

function showLoad(at: At, { screen, state, profile, reason }: Unloaded): Shown {
  return {
    at: `${screen.title} · ${stateName(state)}`,
    picture: <NoPicture>There is no picture: the page does not load. {reason}</NoPicture>,
    to: reviewAt(at, screen.id, { state, profile, panel: 'checks' }),
  };
}

interface PartProps {
  design: Design;
  anchor: Anchor | undefined;
  profile: string;
  screen: string;
}

function Part({ design, anchor, profile, screen }: PartProps) {
  if (!anchor) return <p className="ck-on">On the page</p>;
  return <PartName said={onPart(partName(design, anchor, profile, screen), anchor.id)} id={anchor.id} />;
}

/** A component's finding on its own page, and the way to the component in Review. */
function showBoard({ workspace, params, boards, results }: At, finding: Finding, place: string): Shown {
  const job = finding.seen.find((j) => j.key === place) ?? (finding.seen[0] as Finding['seen'][number]);
  const { screen, state, profile, skin, viewport } = job;
  const found = resultOf(results, job)?.findings.find(
    (f) => f.rule === finding.rule && f.message === finding.message,
  );
  const anchor = found?.anchor ?? finding.anchors[0];
  const component = boardComponent(screen.id);
  return {
    at: `${screen.title} · ${job.viewport.label}`,
    picture: (
      <LivePicture
        key={job.key}
        drawing={drawingOf(boards, { screen, state, profile, skin })}
        viewport={viewport}
        anchor={anchor ?? undefined}
        title={`${screen.title} component, with the part marked`}
      />
    ),
    to:
      screenPath(workspace.project, screenUnder(workspace.design).id) +
      carried(params, { list: 'components', component, skin }),
  };
}

function showCheck(at: At, finding: Finding, place: string): Shown {
  if (isBoard(finding.screen.id)) return showBoard(at, finding, place);
  const { design } = at.workspace;
  const job = finding.seen.find((j) => j.key === place) ?? (finding.seen[0] as Finding['seen'][number]);
  const { screen, state, profile, skin, viewport } = job;
  // The element this place has, where the finding is on more than one.
  const found = resultOf(at.results, job)?.findings.find(
    (f) => f.rule === finding.rule && f.message === finding.message,
  );
  const title = `${screen.title} · ${stateName(state.id)}`;
  return {
    at: title,
    picture: (
      <SavedPicture
        key={job.key}
        preview={screenPreview(design, job)}
        viewport={viewport}
        anchor={found?.anchor ?? finding.anchors[0]}
        title={`${title}, with the part marked`}
      />
    ),
    on: <Part design={design} anchor={found?.anchor ?? finding.anchors[0]} profile={profile} screen={screen.id} />,
    to: reviewAt(at, screen.id, {
      state: state.id,
      profile,
      skin,
      vp: viewport.id,
      panel: 'checks',
      finding: finding.key,
      // A Structure finding is listed for the screen alone.
      scope: finding.check === 'Structure' ? 'screen' : undefined,
    }),
  };
}

/** The component alone, and the way to it in Review. */
function showUnused({ workspace, params }: At, component: string): Shown {
  const { design, project } = workspace;
  const staged = stageOf(design, [{ name: component, uses: { total: 0, screens: [], kinds: [] } }], {});
  const profile = staged.screen.profiles[0] ?? design.file.profiles[0]?.id ?? '';
  const widest = [...design.file.viewports].sort((a, b) => b.width - a.width)[0] as Design['file']['viewports'][number];
  const drawing = drawingOf(staged.design, {
    screen: staged.screen,
    state: staged.state,
    profile,
    skin: design.file.skins[0]?.id ?? '',
    fixture: contentOfAll(design, profile),
  });
  // A board of the picture's own size, so the component shows at its real size.
  const board = { ...widest, width: 548, height: 342 };
  const title = titleOf(component);
  return {
    at: `${title} · on no screen`,
    picture: <LivePicture drawing={drawing} viewport={board} anchor={undefined} title={`${title} component`} />,
    to: screenPath(project, screenUnder(design).id) + carried(params, { list: 'components', component }),
  };
}

function showCopy(at: At, { at: screen, anchor }: Extract<ComponentProblem, { source: 'copy' }>): Shown {
  const { design } = at.workspace;
  const state = defaultState(screen);
  const profile = screen.profiles[0] ?? '';
  const widest = [...design.file.viewports].sort((a, b) => b.width - a.width)[0] as Design['file']['viewports'][number];
  const title = `${screen.title} · ${stateName(state.id)}`;
  return {
    at: title,
    picture: (
      <SavedPicture
        preview={screenPreview(design, {
          screen,
          state,
          profile,
          viewport: widest,
          skin: design.file.skins[0]?.id ?? '',
        })}
        viewport={widest}
        anchor={anchor}
        title={`${title}, with the copy marked`}
      />
    ),
    on: <Part design={design} anchor={anchor} profile={profile} screen={screen.id} />,
    to: reviewAt(at, screen.id, { state: state.id, profile }),
  };
}

/** Names the page a part is drawn alone on, and its one use; no screen can have the name. */
const PART_PAGE = 'bd part';
const PART_USE = 'part';

/** An element of a part or a component, on a page that holds nothing but that one. */
function showInPart({ workspace, params }: At, name: string, spot: Spot): Shown {
  const { design, project } = workspace;
  const profile = design.file.profiles[0]?.id ?? '';
  const state = { id: spot.states?.[0] ?? 'default', open: null };
  const screen = { id: PART_PAGE, title: titleOf(name), profiles: [profile], states: [state] };
  const markup = `<ui-${name} data-id="${PART_USE}"></ui-${name}>`;
  const alone = { ...design, html: { ...design.html, [PART_PAGE]: markup } };
  const widest = [...design.file.viewports].sort((a, b) => b.width - a.width)[0] as Design['file']['viewports'][number];
  const title = titleOf(name);
  return {
    at: `${title} · ${spot.label}`,
    picture: (
      <LivePicture
        key={spot.id}
        drawing={drawingOf(alone, {
          ...{ screen, state, profile, skin: design.file.skins[0]?.id ?? '' },
          fixture: contentOfAll(design, profile),
        })}
        viewport={widest}
        anchor={{ file: `screens/${PART_PAGE}.html`, id: `${PART_USE}/${spot.id}` }}
        title={`${title} alone, with the part marked`}
      />
    ),
    to: screenPath(project, screenUnder(design).id) + carried(params, { list: 'components', component: name }),
  };
}

/** An element on its screen, in a state that shows it. */
function showSpot(at: At, spot: Spot): Shown {
  const { design } = at.workspace;
  if ('component' in spot.file) return showInPart(at, spot.file.component, spot);
  const id = spot.file.screen;
  const screen = design.screens.find((s) => s.id === id) as Design['screens'][number];
  const shows = screen.states.find((s) => spot.states?.includes(s.id) ?? s === defaultState(screen));
  const state = shows ?? defaultState(screen);
  const profile = screen.profiles[0] ?? '';
  const widest = [...design.file.viewports].sort((a, b) => b.width - a.width)[0] as Design['file']['viewports'][number];
  const title = `${screen.title} · ${stateName(state.id)}`;
  const anchor = { file: `screens/${id}.html`, id: spot.id };
  return {
    at: title,
    picture: (
      <SavedPicture
        key={spot.id}
        preview={screenPreview(design, {
          screen,
          state,
          profile,
          viewport: widest,
          skin: design.file.skins[0]?.id ?? '',
        })}
        viewport={widest}
        anchor={anchor}
        title={`${title}, with the part marked`}
      />
    ),
    on: <Part design={design} anchor={anchor} profile={profile} screen={id} />,
    to: reviewAt(at, id, { state: state.id, profile }),
  };
}

/** The element on its screen, else the line as it is written. */
function showStructure(at: At, problem: StructureProblem, place: string): Shown {
  const written = problem.at[Number(place)];
  if (!written)
    return { at: problem.where, picture: <NoPicture>Fix some of those listed to see the others.</NoPicture> };
  const { path, line, text, spot } = written;
  const { name, href } = problem.advice;
  const more = (
    <p className="ck-more">
      Advice from{' '}
      <a href={href} target="_blank" rel="noreferrer">
        {name}
      </a>
    </p>
  );
  if (spot) return { ...showSpot(at, spot), at: `${path}, line ${line}`, more };
  return {
    more,
    at: `${path}, line ${line}`,
    picture: (
      <NoPicture>
        <code>{text}</code>
      </NoPicture>
    ),
  };
}

/** The state the finding is about, and where it is written. */
function showWay(at: At, finding: WayProblem['finding']): Shown {
  const { design } = at.workspace;
  const screen = design.screens.find((s) => s.id === finding.screen);
  const state = screen?.states.find((s) => s.id === finding.states?.[0]) ?? (screen && defaultState(screen));
  const more = (
    <p className="ck-more">
      <code>{written(finding)}</code>
    </p>
  );
  if (!screen || !state)
    return { at: written(finding), picture: <NoPicture>It is on no screen.</NoPicture>, more: undefined };
  const profile = screen.profiles[0] ?? '';
  const widest = [...design.file.viewports].sort((a, b) => b.width - a.width)[0] as Design['file']['viewports'][number];
  const title = `${screen.title} · ${stateName(state.id)}`;
  const skin = design.file.skins[0]?.id ?? '';
  return {
    at: title,
    picture: (
      <SavedPicture
        key={`${screen.id}/${state.id}`}
        preview={screenPreview(design, { screen, state, profile, viewport: widest, skin })}
        viewport={widest}
        anchor={undefined}
        title={title}
      />
    ),
    more,
    to: reviewAt(at, screen.id, { state: state.id, profile }),
  };
}

export function showProblem(at: At, problem: DesignProblem, place: string): Shown {
  if (problem.source === 'way') return showWay(at, problem.finding);
  if (problem.source === 'unused') return showUnused(at, problem.component);
  if (problem.source === 'structure') return showStructure(at, problem, place);
  if (problem.source === 'copy') return showCopy(at, problem);
  if (problem.source === 'style') return showStyle(at, problem, place);
  if (problem.source === 'load') return showLoad(at, problem.load);
  if (problem.source === 'check') return showCheck(at, problem.finding, place);
  return showBreak(at, problem, place);
}

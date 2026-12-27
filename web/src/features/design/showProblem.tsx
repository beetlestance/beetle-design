import { screenPreview } from './preview.js';
/* A design's problem looked at in one of its places: the picture, the part, and Review there. */
import { partsOfPlace } from './breaking/findings.js';
import { pageOf } from './breaking/store.js';
import { profileOf } from './breaking/screen.js';
import { ALL_SIZES, type BreakProblem } from './breakUi/breakProblems.js';
import { drawnAt, findingLink } from './breakUi/link.js';
import { NoPicture, type Shown } from '../checks/Detail.js';
import { PartName } from '../../components/PartName.js';
import type { Anchor } from '../../../frame/protocol.js';
import type { CheckProblem, Unloaded } from './checkProblems.js';
import { stageOf } from './componentBoard.js';
import type { ComponentProblem } from './componentProblems.js';
import type { WrittenProblem } from './componentWritten.js';
import type { Spot } from './componentFiles.js';
import { resultOf, type Results } from './checkStore.js';
import type { StyleProblem } from './stylesInUse/problems.js';
import { showStyle } from './stylesInUse/showStyle.js';
import type { Finding } from './findings.js';
import { LivePicture, SavedPicture } from './LivePicture.js';
import { drawingOf, stateName, titleOf, type Design } from './model.js';
import { defaultState } from './usePlay.js';
import { onPart, partName } from './partName.js';
import { carried, screenPath } from './view.js';
import type { ReadyWorkspace } from './workspace.js';

export type DesignProblem = CheckProblem | BreakProblem | ComponentProblem | StyleProblem;

export interface At {
  workspace: ReadyWorkspace;
  params: URLSearchParams;
  results: Results;
}

const reviewAt = ({ workspace, params }: At, screen: string, change: Record<string, string | undefined>) =>
  screenPath(workspace.project, screen) + carried(params, change);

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

function showCheck(at: At, finding: Finding, place: string): Shown {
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
    }),
  };
}

/** A finding of Break UI at a size or condition: its page there, with what breaks it. */
function breakPage(design: Design, { at: screen, finding }: BreakProblem, place: string) {
  const state = screen.states.find((s) => s.id === finding.state) ?? (screen.states[0] as (typeof screen.states)[0]);
  const page = pageOf(design, screen, finding, place);
  const widest = [...design.file.viewports].sort((a, b) => b.width - a.width)[0] as Design['file']['viewports'][number];
  const { condition, viewport } = partsOfPlace(place);
  const under = condition ? [condition] : [];
  const picked = design.file.viewports.find((v) => v.id === viewport) ?? widest;
  const drawn = drawnAt(design, picked, under);
  const drawing = drawingOf(design, {
    screen,
    state,
    profile: profileOf(screen),
    skin: design.file.skins[0]?.id ?? '',
    fixture: 'fixture' in page ? page.fixture : undefined,
    conditions: drawn.conditions,
  });
  return { state, page, drawing, viewport: drawn.viewport, under, picked };
}

function showBreak(at: At, problem: BreakProblem, asked: string): Shown {
  const { design } = at.workspace;
  const { finding, at: screen } = problem;
  const place = asked === ALL_SIZES ? (finding.places[0] ?? '') : asked;
  const { state, page, drawing, viewport, under, picked } = breakPage(design, problem, place);
  const change = findingLink(design, finding, page, at.params);
  return {
    at: `${screen.title} · ${stateName(state.id)}`,
    picture: (
      <LivePicture
        key={place}
        drawing={drawing}
        viewport={viewport}
        anchor={finding.anchors[0]}
        row={finding.row}
        title={`${screen.title} with the content that breaks it`}
      />
    ),
    on: finding.anchors[0] && (
      <Part design={design} anchor={finding.anchors[0]} profile={profileOf(screen)} screen={screen.id} />
    ),
    more: <p className="ck-more">{finding.happens}</p>,
    to: reviewAt(at, screen.id, {
      ...change,
      profile: profileOf(screen),
      // The size or condition chosen here, not the one Review would pick.
      vp: picked.id,
      at: under.join(',') || undefined,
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
    fixture: design.fixtures[profile],
  });
  const title = titleOf(component);
  return {
    at: `${title} · on no screen`,
    picture: <LivePicture drawing={drawing} viewport={widest} anchor={undefined} title={`${title} component`} />,
    to: screenPath(project, design.file.entry) + carried(params, { list: 'components', component }),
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
  const markup = `<bd-use data-id="${PART_USE}" name="${name}"></bd-use>`;
  const alone = { ...design, html: { ...design.html, [PART_PAGE]: markup } };
  const widest = [...design.file.viewports].sort((a, b) => b.width - a.width)[0] as Design['file']['viewports'][number];
  const title = titleOf(name);
  return {
    at: `${title} · ${spot.label}`,
    picture: (
      <LivePicture
        key={spot.id}
        drawing={drawingOf(alone, { screen, state, profile, skin: design.file.skins[0]?.id ?? '' })}
        viewport={widest}
        anchor={{ file: `screens/${PART_PAGE}.html`, id: `${PART_USE}/${spot.id}` }}
        title={`${title} alone, with the part marked`}
      />
    ),
    to: screenPath(project, design.file.entry) + carried(params, { list: 'components', component: name }),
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

/** A line that only counts what is not listed has no place. */
function showWritten(at: At, problem: WrittenProblem, place: string): Shown {
  const spot = problem.spots[Number(place)];
  if (spot) return showSpot(at, spot);
  return { at: 'Components', picture: <NoPicture>Fix some of those listed to see the next ones.</NoPicture> };
}

export function showProblem(at: At, problem: DesignProblem, place: string): Shown {
  if (problem.source === 'unused') return showUnused(at, problem.component);
  if (problem.source === 'written') return showWritten(at, problem, place);
  if (problem.source === 'copy') return showCopy(at, problem);
  if (problem.source === 'style') return showStyle(at, problem, place);
  if (problem.source === 'load') return showLoad(at, problem.load);
  if (problem.source === 'check') return showCheck(at, problem.finding, place);
  return showBreak(at, problem, place);
}

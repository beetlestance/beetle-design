/* The Flows section of a design's Review panel: the design's flows, under the running one its
   steps, each marked as its interaction is, and the way through the flows. Choosing one starts Play
   on it. */
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { interactionAt, walk, type Step as Written } from '@beetle-design/contracts/interactions';
import { Icon } from '../../components/Icon.js';
import { Message } from '../../components/Message.js';
import {
  filtered,
  rolledUp,
  type Choice,
  type TreeMark,
  type TreeScreen,
  type TreeState,
} from '../../components/screenRows.js';
import type { RailSection } from '../../components/RailSections.js';
import { Mark, Name } from '../../components/ScreenTree.js';
import type { Steps } from '../../components/StateSteps.js';
import { viewing } from './actors.js';
import { titleOf, type Design, type Flow } from './model.js';
import type { Spot } from './moves.js';
import { stepOf } from './steps.js';
import { placeOf } from './places-named.js';
import type { Play } from './usePlay.js';
import { carried, screenPath } from './view.js';
import { NO_WAY } from './ways.js';
import type { ReadyWorkspace } from './workspace.js';

/** The flow being played, as far as it has come; none outside Play. */
export interface Running {
  id: string;
  /** The places it goes through; none where it has no steps. */
  places: readonly Spot[] | undefined;
  /** The steps made. */
  made: number;
}

export const runningOf = (play: Play | undefined): Running | undefined =>
  play?.flow && { id: play.flow.id, places: play.guide.steps, made: play.guide.reached };

/** "3 of 3", or done after the last. */
const reached = (flow: Flow, { places, made }: Running) => {
  const of = flow.steps?.length ?? 0;
  if (!places || of === 0) return undefined;
  return made >= of ? 'done' : `${made + 1} of ${of}`;
};

/** What the list has of a flow's states. */
interface Said {
  /** The state's row under Screens; undefined where that list has none. */
  stateOf: (spot: Spot) => TreeState | undefined;
  /** The same, where the filter in force lists it. */
  listedOf: (spot: Spot) => TreeState | undefined;
}

interface StepProps {
  step: Written;
  row: string;
  /** Its interaction's mark; none where it has none. */
  mark: TreeMark | undefined;
  now: boolean;
  /** What is said at its right. */
  note: string | undefined;
}

/** Named by what is done in it. */
function Step({ step, row, mark, now, note }: StepProps) {
  const { do: press, result } = stepOf(step);
  return (
    <li>
      <div className="dz-st st-row st-step" aria-current={now ? 'step' : undefined} data-row={row}>
        {mark ? <Mark mark={mark} /> : <span className="crumb-mark" aria-hidden="true" />}
        <Name>{result === undefined ? titleOf(press) : `${titleOf(press)}, ${result.replaceAll('-', ' ')}`}</Name>
        {note && <span className="dz-fails">{note}</span>}
      </div>
    </li>
  );
}

/** A step's note: no way there, else why a filter lists it, else that it changed or was made. */
function noted(at: { stuck: boolean; why: string | undefined; mark: TreeMark | undefined; made: boolean }) {
  if (at.stuck) return NO_WAY;
  if (at.why) return at.why;
  if (at.mark === 'changed') return 'changed';
  return at.made && at.mark !== 'approved' ? 'tried' : undefined;
}

interface StepsProps {
  design: Design;
  flow: Flow;
  running: Running;
  /** The step it stops at, where it cannot be walked. */
  stuck: number | undefined;
  said: Said;
  marks: Marks;
}

/** By interaction, its mark. */
export type Marks = ReadonlyMap<string, TreeMark>;

function FlowSteps({ design, flow, running, stuck, said, marks }: StepsProps) {
  const { places, made } = running;
  const steps = flow.steps ?? [];
  const { model } = viewing(design, null);
  const why = (spot: Spot | undefined) => spot && said.listedOf(spot)?.note;
  return (
    <ul className="st-states">
      {steps.map((step, i) => {
        const at = places?.[i];
        const name = at && interactionAt(model, at, stepOf(step).do);
        const mark = name === undefined ? undefined : marks.get(name);
        const note = noted({ stuck: i === stuck, why: why(at) ?? why(places?.[i + 1]), mark, made: i < made });
        const now = i === Math.min(made, steps.length - 1);
        return <Step key={i} row={`${flow.id}/${i}`} {...{ step, mark, now, note }} />;
      })}
    </ul>
  );
}

interface RowProps {
  design: Design;
  flow: Flow;
  running: Running | undefined;
  /** The step it stops at, where it cannot be walked to its end. */
  stuck: number | undefined;
  said: Said;
  marks: Marks;
  onPick: (id: string) => void;
}

/** A press starts it; on the running one it folds its steps. */
function FlowRow({ design, flow, running, stuck, said, marks, onPick }: RowProps) {
  const [folded, setFolded] = useState(false);
  const open = running !== undefined && !folded;
  const broken = stuck !== undefined;
  // Running, its step says where there is no way.
  const note = running ? reached(flow, running) : broken ? NO_WAY : undefined;
  const mark = markOf(design, flow, said, broken);
  return (
    <li>
      <button
        type="button"
        className="st-screen st-row"
        aria-expanded={open}
        onClick={() => (running ? setFolded(!folded) : onPick(flow.id))}
      >
        <span className="st-chev">
          <Icon name="next" />
        </span>
        <Name>{flow.name}</Name>
        {note && <span className="dz-fails">{note}</span>}
        <Mark mark={mark} />
      </button>
      {open && <FlowSteps {...{ design, flow, running, stuck, said, marks }} />}
    </li>
  );
}

/** Previous and next through the flows; with none running only how many there are is said. */
function stepsOf(flows: Flow[], running: Running | undefined, onPick: (id: string) => void): Steps {
  const at = flows.findIndex((f) => f.id === running?.id);
  const previous = at < 0 ? flows.at(-1) : flows[at - 1];
  const next = flows[at + 1];
  return {
    noun: 'flow',
    at,
    total: flows.length,
    previous: previous?.name,
    next: next?.name,
    onStep: (by) => {
      const to = by > 0 ? next : previous;
      if (to) onPick(to.id);
    },
  };
}

const walked = new WeakMap<Design, Map<Flow, ReturnType<typeof walk>>>();

/** A flow's places, walked once for a version. */
function walkOf(design: Design, flow: Flow) {
  const mine = walked.get(design) ?? new Map<Flow, ReturnType<typeof walk>>();
  walked.set(design, mine);
  let found = mine.get(flow);
  if (!found) {
    const view = viewing(design, flow.actor ?? null);
    mine.set(flow, (found = walk(view.model, flow, view.actor)));
  }
  return found;
}

/** A flow's mark, from its states' as a screen's is from its own. It is not approved while it
    cannot be walked; none where the list has no states. */
function markOf(design: Design, flow: Flow, { stateOf }: Said, broken: boolean) {
  const { places, arrived, stopped } = walkOf(design, flow);
  const states = places.map(stateOf);
  if (states.every((s) => s === undefined)) return undefined;
  const mark = rolledUp(states.map((s) => s?.mark));
  return mark === 'approved' && (broken || stopped !== undefined || !arrived) ? undefined : mark;
}

const byPlace = (screens: TreeScreen[]) => {
  const rows = new Map(screens.flatMap(({ id, states }) => states.map((s) => [`${id}.${s.key}`, s])));
  return ({ screen, state }: Spot) => rows.get(`${screen}.${state}`);
};

/** The states' rows, and those of them a filter lists: under All none is picked out. */
const saidOf = (screens: TreeScreen[], choice: Choice): Said => ({
  stateOf: byPlace(screens),
  listedOf: byPlace(choice === 'all' ? [] : filtered(screens, choice)),
});

/** The flows that start at or go through a state the choice lists. */
const chosenFlows = (design: Design, flows: Flow[], choice: Choice, { listedOf }: Said) =>
  choice === 'all' ? flows : flows.filter((f) => walkOf(design, f).places.some((p) => listedOf(p) !== undefined));

interface Listing {
  /** The screens' rows, which say what the choice lists. */
  screens: TreeScreen[];
  choice: Choice;
  query: string;
  running: Running | undefined;
  /** The flows that cannot be walked, each with the step it stops at. */
  broken: ReadonlyMap<string, number>;
  marks: Marks;
  onPick: (id: string) => void;
}

/** The section and the way through it; none for a design without flows. */
export function flowSection(design: Design, { query, running, broken, marks, onPick, screens, choice }: Listing) {
  const all = design.flows.filter((f) => placeOf(design, f.start));
  if (all.length === 0) return undefined;
  const said = saidOf(screens, choice);
  const flows = chosenFlows(design, all, choice, said);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = flows.filter((f) => words.every((w) => f.name.toLowerCase().includes(w)));
  const section: RailSection = {
    id: 'flows',
    name: 'Flows',
    count: found.length,
    children: (
      <>
        <ul className="st-list">
          {found.map((flow) => (
            <FlowRow
              key={flow.id}
              {...{ design, flow, said, marks, onPick }}
              running={running?.id === flow.id ? running : undefined}
              stuck={broken.get(flow.id)}
            />
          ))}
        </ul>
        {found.length === 0 && (
          <Message small>
            <p>{flows.length === 0 ? 'No flow goes through a listed state.' : `No flow is named “${query.trim()}”.`}</p>
          </Message>
        )}
      </>
    ),
  };
  const first = found[0];
  return { section, steps: stepsOf(found, running, onPick), first: first && (() => onPick(first.id)) };
}

/** Starts Play on a flow: in Play by the play itself, else by going to its start. */
export function useFlowPick({ design, project }: ReadyWorkspace, play: Play | undefined) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  return (id: string) => {
    if (play) return play.pick(id);
    const flow = design.flows.find((f) => f.id === id);
    const as = flow?.actor ?? params.get('as') ?? undefined;
    const place = flow && viewing(design, as ?? null).leadsTo(flow.start);
    if (!place) return;
    const at = {
      state: place.state.id,
      run: '1',
      flow: id,
      as,
      list: 'flows',
      panel: params.get('panel') ?? undefined,
    };
    const start = { screen: place.screen.id, state: place.state.id };
    const state = { played: 0, start, begun: Date.now() };
    void navigate(screenPath(project, place.screen.id) + carried(params, at), { state });
  };
}

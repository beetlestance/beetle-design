import '../../app/workbenchStyles.js';
import '../../styles/prototype.css';
import { flowPath } from './path.js';
/* The address of a flow, `…/design/flows/<id>`: a tablet or computer opens its start in Play; a
   window too small for the app shows the prototype alone, filling it. Signing in and who may see
   the project are as everywhere. */
import { useState, useSyncExternalStore } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { signInCode } from '../../app/account.js';
import { Message } from '../../components/Message.js';
import { SignIn } from '../../components/SignIn.js';
import { useTheme } from '../../components/Theme.js';
import { useTooSmall } from '../../components/TooSmall.js';
import { viewing } from '../design/actors.js';
import { useDesign, useDesignFiles } from '../design/data.js';
import { useLaid } from '../design/laid.js';
import { LiveFrame, type FrameResult } from '../design/LiveFrame.js';
import { drawingOf, type Design, type Flow, type ParsedDesign } from '../design/model.js';
import { PlayRings } from '../design/PlayRings.js';
import { defaultState, placeOf, usePlay, type Place } from '../design/usePlay.js';
import { carried, lookOf, screenPath, useQueryChange } from '../design/view.js';
import { askedId } from '../design/versions.js';

const subscribe = (changed: () => void) => {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
};
const useWidth = () => useSyncExternalStore(subscribe, () => window.innerWidth);
const useHeight = () => useSyncExternalStore(subscribe, () => window.innerHeight);

/** Why there is nothing to play. */
function Nothing({ title, said }: { title: string; said?: string | undefined }) {
  return (
    <main id="design-main" className="too-small">
      <Message art="quiet" level={1} title={title}>
        {said !== undefined && <p>{said}</p>}
      </Message>
    </main>
  );
}

interface PlayingProps {
  project: string;
  design: Design;
  flow: Flow;
  place: Place;
}

/** The prototype and nothing else. */
function Playing({ project, design, flow, place }: PlayingProps) {
  const [params, change] = useQueryChange();
  const theme = useTheme();
  const [width, height] = [useWidth(), useHeight()];
  const [result, setResult] = useState<FrameResult>();
  const { screen, state } = place;
  const look = lookOf(design, params, theme);
  const over = useLaid(true, screen.id, state.id);
  const play = usePlay({
    design,
    here: { screen: screen.id, state: state.id, over },
    run: true,
    flow: flow.id,
    path: (to, named) => {
      const at = { screen: to.screen.id, state: to.state.id, as: named?.as ?? params.get('as') ?? undefined };
      return flowPath(project, flow.id) + carried(params, at);
    },
  });
  // A press opened or closed something: the address says the state whose start that is.
  const opened = (id: string | null) => {
    const match = id === null ? defaultState(screen) : screen.states.find((s) => s.open === id);
    if (match) change({ screen: screen.id, state: match.id });
  };
  const drawing = drawingOf(design, { screen, state, profile: look.profile.id, skin: look.skin.id, run: true, over });
  const failed = drawing.ok ? (result?.ok === false ? result.reason : undefined) : drawing.reason;
  return (
    <main id="design-main" className="proto">
      <h1 className="sr-only">{`${flow.name}: ${screen.title}`}</h1>
      {drawing.ok && (
        <LiveFrame
          payload={drawing.payload}
          width={width}
          height={height}
          scale={1}
          title={`${screen.title}, prototype`}
          onResult={setResult}
          onOpened={opened}
          // Escape with nothing open goes back to the screen's own state.
          onEscape={() => opened(null)}
          play={play}
          guide={play.guide.frame}
        />
      )}
      <PlayRings rings={play.guide.rings} scale={1} />
      {failed !== undefined && <Nothing title="This screen does not load" said={failed ?? undefined} />}
    </main>
  );
}

/** The flow and the place the address names in this design; where it names none, the flow's start,
    as the actor it names has it. */
function namedIn(design: Design, id: string, params: URLSearchParams) {
  const flow = design.flows.find((f) => f.id === id);
  const screen = params.get('screen');
  const place =
    screen === null
      ? flow && viewing(design, params.get('as') ?? flow.actor ?? null).leadsTo(flow.start)
      : placeOf(design, [screen, params.get('state')].filter(Boolean).join('.'));
  return flow && place && { flow, place };
}

function Loaded({ project, id, design }: { project: string; id: string; design: Design }) {
  const [params] = useQueryChange();
  const small = useTooSmall();
  const named = namedIn(design, id, params);
  if (!named) return <Nothing title="No such flow" said={`This design has no flow “${id}”, or not that screen.`} />;
  const { flow, place } = named;
  if (small) return <Playing {...{ project, design, flow, place }} />;
  const kept = { run: '1', state: place.state.id, flow: flow.id, list: 'flows', as: params.get('as') ?? undefined };
  return <Navigate replace to={screenPath(project, place.screen.id) + carried(params, kept)} />;
}

const drawnOf = (parsed: ParsedDesign | undefined) => (parsed?.ok ? parsed.design : undefined);

/** The version the link asks for, else the newest named one, as far as it has arrived. */
function useFlowDesign(project: string) {
  const [params] = useQueryChange();
  const { data, error: unread } = useDesign(project);
  const files = useDesignFiles(project, askedId(data, params.get('version')));
  const parsed = files.data?.parsed;
  const error = unread ?? files.error;
  // No head is a project without a design.
  const none = [data?.head === null, parsed?.ok === false, Boolean(error)];
  return { design: drawnOf(parsed), failed: none.includes(true), error };
}

function Flowing({ project, id }: { project: string; id: string }) {
  const { design, failed, error } = useFlowDesign(project);
  const signIn = signInCode(error);
  if (signIn)
    return (
      <main className="page">
        <SignIn link ended={signIn === 'session_ended'} />
      </main>
    );
  if (design) return <Loaded {...{ project, id, design }} />;
  return <Nothing title={failed ? 'This prototype could not be opened' : 'Opening the prototype'} />;
}

export function FlowScreen() {
  const { project = '', flow = '' } = useParams();
  return <Flowing key={`${project}/${flow}`} project={project} id={flow} />;
}

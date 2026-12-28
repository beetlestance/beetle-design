/* A design's page, live, in an `<iframe sandbox="allow-scripts">`: opaque origin, no cookies, the
   runtime its only script (frame/). The viewer posts what to draw once the runtime says it is
   ready, and again when that changes. Only messages from this frame, well formed and answering
   the latest load, are heard. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { onceCaptured } from '../../components/motionHold.js';
import {
  anchorKey,
  parseFromFrame,
  type Anchor,
  type FromFrame,
  type Hit,
  type LoadPayload,
  type Measured,
  type Rect,
  type Revealed,
  type ToFrame,
} from '../../../frame/protocol.js';
import type { PartDetail, PartRef, PartsFromFrame, Pointed } from '../../../frame/parts-protocol.js';
import type { PlayToFrame } from '../../../frame/play-protocol.js';
import { FRAMES } from './frames.js';
import { fitted } from './fitted.js';
import type { Replay } from './moves.js';
import { acted } from './quiet.js';
import type { FrameGuide } from './usePlayGuide.js';
import { sameDrawing, sharing } from './sharing.js';
import { relayPinch } from '../review/usePinch.js';

/** A frame that has not answered by now is said not to; that answer's `ms` is this. */
export const ANSWER_MS = 5000;

export interface FrameResult {
  ok: boolean;
  reason: string | null;
  ms: number;
}

export interface LiveFrameProps {
  payload: Omit<LoadPayload, 'key'>;
  width: number;
  height: number;
  scale: number;
  title: string;
  /** Changes when the frame must answer anew for a page it may already show. */
  turn?: number | undefined;
  /** Out of the tab order and deaf to the pointer: a thumbnail. */
  inert?: boolean;
  /** Drawn with nothing moving, for one too small to be read. */
  still?: boolean;
  onResult?: ((result: FrameResult) => void) | undefined;
  /** Run mode opened this data-id, or closed everything. */
  onOpened?: ((id: string | null) => void) | undefined;
  /** Run mode: a link was pressed, and `takeMove` answers, once, what the next page arrives with. */
  play?:
    { go: (to: string, move: string | null) => void; takeMove: () => string | undefined; pace: number } | undefined;
  /** Play through a flow's steps: asks what can be pressed, for the rings. */
  guide?: FrameGuide | undefined;
  /** A move to show again: the page it came from, then this one with its motion. */
  replay?: Replay | undefined;
  /** Elements to report the places of, again after each draw, scroll and resize. */
  anchors?: Anchor[] | undefined;
  /** The part under Inspect's pointer: asked for with them, and alone when only it changes. */
  hovered?: Anchor | undefined;
  /** Scrolled to once drawn, and when it changes. */
  reveal?: Revealed | undefined;
  onRects?: ((rects: Record<string, Rect[]>) => void) | undefined;
  onElements?: ((anchors: Anchor[]) => void) | undefined;
  onPick?: ((hit: Hit | null) => void) | undefined;
  /** How every element is drawn, after each draw, at each width and when `look` changes. */
  onMeasured?: ((elements: Measured[], look: string) => void) | undefined;
  /** Names what is on view, and comes back with what was measured of it. */
  look?: string | undefined;
  /** Inspect: the part under the pointer, or pressed. */
  onPointed?: ((part: Pointed | null, press: boolean) => void) | undefined;
  onEscape?: (() => void) | undefined;
  /** The parts there are, asked for again after each draw. */
  onParts?: ((parts: PartRef[]) => void) | undefined;
  /** The part to say how it is drawn, and where that is said. */
  detailed?: PartRef | undefined;
  onDetail?: ((detail: PartDetail | null) => void) | undefined;
}

const silent: FrameResult = {
  ok: false,
  reason: `The runtime did not answer within ${ANSWER_MS / 1000} s`,
  ms: ANSWER_MS,
};

interface LinkState {
  ready: boolean;
  key: number;
  /** What the frame was last asked to draw. */
  drawn: Omit<LoadPayload, 'key'> | undefined;
  turn: number | undefined;
  open: string | null;
}

interface Links {
  state: LinkState;
  to: { readonly current: LiveFrameProps };
  timer: { readonly current: ReturnType<typeof setTimeout> | undefined };
  post: Post['current'];
  ask: () => void;
  /** The page asked for has been answered. */
  drawn: () => void;
  reveal: () => void;
  measure: () => void;
}

/** `checked`, `looked` and `explained` are the check page's answers and `seen` the comparer's
    (changed/eyes.ts); a pinch answers nothing. */
type OfChecks = 'checked' | 'looked' | 'explained' | 'seen' | 'focused';
type ByHand = Extract<FromFrame, { type: 'acted' | 'wheel' | 'gesture' | 'pressed' }>;
type Answer = Exclude<FromFrame, ByHand | { type: 'ready' | 'unshared' | OfChecks }>;
type Pass = Exclude<Extract<Answer, { type: 'rects' | 'elements' | 'picked' | 'measured' | 'moved' }>, PartsFromFrame>;

/** What Inspect is told. */
function inspected(message: PartsFromFrame, props: LiveFrameProps) {
  if (message.type === 'pointed') props.onPointed?.(message.part, message.press);
  else if (message.type === 'escaped') props.onEscape?.();
  else if (message.type === 'parts') props.onParts?.(message.parts);
  else props.onDetail?.(message.detail);
}

const OF_INSPECT: readonly string[] = ['pointed', 'escaped', 'parts', 'detailed'] satisfies PartsFromFrame['type'][];
const isInspected = (message: Answer): message is Extract<Answer, PartsFromFrame> => OF_INSPECT.includes(message.type);

/** Answers about places: passed on, or asked again after the page moved. */
function placed(message: Pass, { to, ask }: Links) {
  const props = to.current;
  if (message.type === 'rects') props.onRects?.(message.rects);
  else if (message.type === 'elements') props.onElements?.(message.anchors);
  else if (message.type === 'picked') props.onPick?.(message.hit);
  else if (message.type === 'measured') props.onMeasured?.(message.elements, message.look);
  else ask();
}

/** What the frame tells a flow's steps; a control to ring that is out of view is scrolled to. */
function guided(message: Extract<Answer, { type: 'nowhere' | 'presses' }>, { state, to, post }: Links) {
  const { guide } = to.current;
  if (message.type === 'nowhere') return guide?.onNowhere();
  const index = guide?.onPresses(message.presses);
  if (index !== undefined) post({ bd: 1, type: 'bring', key: state.key, index });
}

/** What an answer to the latest load does. */
function answered(message: Answer, links: Links) {
  const { state, to, timer, ask, reveal, measure } = links;
  if (message.type === 'result') {
    clearTimeout(timer.current);
    links.drawn();
    to.current.onResult?.(message);
    reveal();
    measure();
  } else if (message.type === 'opened') {
    state.open = message.id;
    to.current.onOpened?.(message.id);
  } else if (message.type === 'went') return to.current.play?.go(message.to, message.move);
  else if (message.type === 'nowhere' || message.type === 'presses') return guided(message, links);
  else return isInspected(message) ? inspected(message, to.current) : placed(message, links);
  ask();
}

const OF_CHECKS: readonly string[] = ['checked', 'looked', 'explained', 'seen', 'focused'] satisfies OfChecks[];
const isAnswer = (message: FromFrame & { key: number }): message is Answer => !OF_CHECKS.includes(message.type);

interface Heard {
  frame: HTMLIFrameElement;
  loads: ReturnType<typeof sharing>;
  send: () => void;
}

const BY_HAND: readonly string[] = ['acted', 'wheel', 'gesture', 'pressed'] satisfies ByHand['type'][];
const isByHand = (message: FromFrame): message is ByHand => BY_HAND.includes(message.type);

/** What the reader's hand did in the page. */
function handled(message: ByHand, { state, to }: Links, frame: HTMLIFrameElement) {
  const { inert, play } = to.current;
  if (message.type === 'acted') {
    // A thumbnail takes no pointer and no key, so it has nothing to say.
    if (!inert) acted();
  } else if (message.type !== 'pressed') relayPinch(frame, message);
  else if (play && !inert && message.key === state.key) {
    // As if pressed here: whoever has the shortcut takes it, by the reader's own settings.
    const init = { key: message.press, bubbles: true, cancelable: true };
    frame.dispatchEvent(new KeyboardEvent('keydown', init));
  }
}

/** A message from the frame: it is ready, it lacks something, the reader's hand, or an answer. */
function heard(message: FromFrame, links: Links, { frame, loads, send }: Heard) {
  const { state } = links;
  if (message.type === 'ready') {
    Object.assign(state, { ready: true, drawn: undefined });
    loads.forget();
    send();
  } else if (isByHand(message)) handled(message, links, frame);
  else if (message.type === 'unshared') loads.again(message.key);
  else if (isAnswer(message) && message.key === state.key) answered(message, links);
}

/** Posts to the frame, and keeps what it has been sent (sharing.ts). */
function useSender(frame: RefObject<HTMLIFrameElement | null>) {
  const post = useRef((message: ToFrame | PlayToFrame) => frame.current?.contentWindow?.postMessage(message, '*'));
  const [loads] = useState(() => sharing((message) => post.current(message)));
  return { post, loads };
}

type Post = ReturnType<typeof useSender>['post'];

/** Asks where the elements are drawn, the one under Inspect's pointer among them. */
function locate(post: Post['current'], key: number, { anchors, hovered }: LiveFrameProps) {
  if (anchors) post({ bd: 1, type: 'rects', key, anchors: hovered ? [...anchors, hovered] : anchors });
}

/** Asks again for the places alone when only the part under the pointer changes. */
function useHovered(props: LiveFrameProps, link: { readonly current: LinkState }, post: Post) {
  const under = props.hovered && anchorKey(props.hovered);
  useEffect(() => {
    const { ready, key } = link.current;
    if (ready && key > 0) locate(post.current, key, props);
  }, [under]);
}

/** What one drawing sends: the page, arriving by the move pressed; for a replay, the page the move
    came from first. */
function postPage(payload: LiveFrameProps['payload'], sent: Sent) {
  const { state, props, loads, still } = sent;
  const load = (page: LiveFrameProps['payload'], move?: string) => {
    state.key += 1;
    const moved = move === undefined ? {} : { move, pace: props.play?.pace ?? 1 };
    loads.load({ ...page, still, key: state.key, ...moved });
  };
  const move = props.play?.takeMove();
  const again = props.replay;
  if (!again) return load(payload, move);
  load(props.inert ? fitted(again.before) : again.before);
  load(payload, again.motion);
  again.done();
}

interface Sent {
  state: LinkState;
  props: LiveFrameProps;
  loads: ReturnType<typeof sharing>;
  still: boolean;
}

/** Play passed the keys on; with it over, the page would keep them, so the focus comes back. */
function useFocusBack(frame: RefObject<HTMLIFrameElement | null>, running: boolean) {
  useEffect(() => {
    if (!running && document.activeElement === frame.current) frame.current?.blur();
  }, [frame, running]);
}

/** Says on the frame that what it was asked to draw is not there yet: a move waits for it
    (motion.ts). A thumbnail is not waited for. */
const waited = (frame: RefObject<HTMLIFrameElement | null>, waits: boolean) =>
  frame.current?.toggleAttribute('data-pending', waits);

/** Draws what is asked for with the render that asks, so that a move sees at once that it waits. */
function useDraws(
  props: LiveFrameProps,
  frame: RefObject<HTMLIFrameElement | null>,
  send: { readonly current: () => void },
) {
  useLayoutEffect(() => void (props.inert || waited(frame, true)), []);
  useLayoutEffect(() => {
    // A page already on screen waits for a move to capture it (motionHold.ts).
    if (frame.current?.hasAttribute('data-pending')) send.current();
    else onceCaptured(() => send.current());
  }, [props.payload, props.turn, props.replay !== undefined]);
}

function useFrameLink(props: LiveFrameProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef(props);
  const link = useRef<LinkState>({ ready: false, key: 0, drawn: undefined, turn: undefined, open: null });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useLayoutEffect(() => {
    latest.current = props;
  });
  const { post, loads } = useSender(frame);

  const ask = useRef(() => {
    const { onElements, onParts, detailed } = latest.current;
    const { ready, key } = link.current;
    if (!ready || key === 0) return;
    locate(post.current, key, latest.current);
    if (latest.current.guide?.ring) post.current({ bd: 1, type: 'presses', key });
    if (onElements) post.current({ bd: 1, type: 'elements', key });
    if (onParts) post.current({ bd: 1, type: 'parts', key });
    if (detailed) post.current({ bd: 1, type: 'details', key, part: detailed });
  });

  const reveal = useRef(() => {
    const { ready, key } = link.current;
    const anchor = latest.current.reveal;
    if (ready && key > 0 && anchor) post.current({ bd: 1, type: 'reveal', key, anchor });
  });

  const measure = useRef(() => {
    const { ready, key } = link.current;
    const { onMeasured, width, look = '' } = latest.current;
    if (ready && key > 0 && onMeasured) post.current({ bd: 1, type: 'measure', key, width, look });
  });

  const send = useRef(() => {
    const { payload: whole, inert, still = false, turn } = latest.current;
    const state = link.current;
    if (!state.ready) return;
    // Thumbnails are many, and each frame keeps a copy of what it is sent.
    const payload = inert ? fitted(whole) : whole;
    // A state Run mode reached by itself is already on screen: redrawing would lose what was typed.
    const before = state.turn === turn && payload.open === state.open ? state.drawn : undefined;
    const same = before && sameDrawing(before, payload);
    Object.assign(state, { drawn: payload, turn });
    if (same && !latest.current.replay) return;
    state.open = payload.open;
    if (!inert) waited(frame, true);
    postPage(payload, { state, props: latest.current, loads, still });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current.onResult?.(silent), ANSWER_MS);
  });

  useLayoutEffect(() => {
    const state = link.current;
    const does = { post: post.current, ask: ask.current, reveal: reveal.current, measure: measure.current };
    const links: Links = { state, to: latest, timer, drawn: () => waited(frame, false), ...does };
    const onMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const message = parseFromFrame(event.data);
      if (message) heard(message, links, { frame: frame.current, loads, send: send.current });
    };
    window.addEventListener('message', onMessage);
    // A runtime that never starts (blocked or missing) is said, not left blank.
    if (!state.ready) timer.current = setTimeout(() => latest.current.onResult?.(silent), ANSWER_MS);
    return () => {
      window.removeEventListener('message', onMessage);
      clearTimeout(timer.current);
    };
  }, [loads]);

  useDraws(props, frame, send);
  const asked = JSON.stringify([props.anchors, props.onElements !== undefined, props.detailed, props.guide?.ring]);
  useEffect(() => ask.current(), [asked]);
  useHovered(props, link, post);
  const shown = props.reveal && `${anchorKey(props.reveal)} ${props.reveal.row ?? ''}`;
  useEffect(() => reveal.current(), [shown]);
  useFocusBack(frame, props.payload.run);
  useEffect(() => measure.current(), [props.width, props.look, props.onMeasured !== undefined]);
  return { frame, link };
}

function Frame(props: LiveFrameProps & { onLeft: () => void }) {
  const { width, height, scale, title, inert = false, onLeft } = props;
  const { frame } = useFrameLink(props);
  const loads = useRef(0);
  const style: CSSProperties = { width, height, transform: `scale(${scale})` };
  return (
    <iframe
      ref={frame}
      className={inert ? 'dz-iframe is-inert' : 'dz-iframe'}
      sandbox="allow-scripts"
      src={FRAMES.live}
      title={title}
      style={style}
      tabIndex={inert ? -1 : 0}
      // A second load is the page having navigated away from the runtime: start it again.
      onLoad={() => {
        loads.current += 1;
        if (loads.current > 1) onLeft();
      }}
    />
  );
}

export function LiveFrame(props: LiveFrameProps) {
  const [life, setLife] = useState(0);
  // Three restarts, then the frame is left as it is: a design cannot make the viewer loop.
  return <Frame key={life} {...props} onLeft={() => setLife((n) => Math.min(n + 1, 3))} />;
}

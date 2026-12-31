/* preview.html: every screen of one handed off version, live, in one file that asks for nothing. The
   web build makes the page and the backend writes a version's data into it (docs/system/designs.md). */
import { isChange, modelOf, resolve } from '@beetle-design/contracts/interactions';
import type { PreviewData } from '@beetle-design/contracts/preview';
import { addressOf, payloadOf, readAddress, stateAddress } from './address.js';
import { drawBare, startBare } from './bare.js';
import { byId, drawControls } from './controls.js';
import { parseFromFrame } from './messages.js';

const held = (id: string): unknown => JSON.parse(byId(id).textContent ?? '');
/** What a history entry keeps of the play: the places behind it, and what presses laid over its state. */
interface Entry {
  played?: number;
  over?: { at: string; states: readonly string[] };
}
const entry = () => (window.history.state ?? {}) as Entry;

const data = held('data') as PreviewData;
const here = () => readAddress(data, window.location.hash);

const narrow = window.matchMedia('(max-width: 760px)');
const frame = document.createElement('iframe');
let ready = false;
let key = 0;

/** The states laid over the one on view. */
function over(): readonly string[] {
  const { screen, state } = here();
  const laid = entry().over;
  return laid?.at === `${screen.id}.${state.id}` ? laid.states : [];
}

/** The page at its viewport's size, made smaller to fit; on a phone it fills the height instead. */
function fit() {
  const { width, height } = here().vp;
  const stage = byId('stage');
  const across = stage.clientWidth / width;
  const scale = Math.min(1, across, narrow.matches ? 1 : stage.clientHeight / height);
  const tall = narrow.matches ? Math.max(height, stage.clientHeight / scale) : height;
  frame.style.cssText = `width:${width}px;height:${tall}px;transform:scale(${scale})`;
  byId('sheet').style.cssText = `width:${width * scale}px;height:${tall * scale}px`;
  byId('cap').style.width = `${width * scale}px`;
  byId('fit').textContent = `${width} px${scale < 1 ? ` · fit ${Math.round(scale * 100)} %` : ''}`;
}

function say(id: string, text: string) {
  byId(id).hidden = text === '';
  byId(id).textContent = text;
}

/** The motion the next drawing arrives with, once. */
let arriving: string | undefined;

function draw() {
  const shown = here();
  const { screen, unknown } = shown;
  drawControls(data, shown);
  say('note', screen.note);
  say('unknown', unknown.length > 0 ? `Not in this handoff: ${unknown.join(', ')}. Showing ${screen.title}.` : '');
  fit();
  key += 1;
  if (!ready) return;
  const move = arriving;
  arriving = undefined;
  frame.contentWindow?.postMessage(
    { ...payloadOf(data, shown, key, over()), ...(move !== undefined && { move }) },
    '*',
  );
}

/** The state that opens nothing. */
function close() {
  const shown = here();
  const next = shown.screen.states.find((s) => s.open === null);
  if (next && next !== shown.state) window.location.hash = addressOf(shown, { state: next.id });
}

/** How many places lie behind this entry, which "back" goes to. */
const played = () => entry().played ?? 0;

const model = modelOf(data.interactions, data.screens);

/** A press: where the interactions say it leads, `back` to the last place. */
function go(press: string) {
  const behind = played();
  const { screen, state } = here();
  const found = resolve(model, { screen: screen.id, state: state.id, over: over(), press });
  if (!found.ok) return;
  const place = data.screens.find((s) => s.id === found.to.screen);
  if (!place) return;
  arriving = found.rule.move ?? (isChange(found.rule) ? undefined : data.move);
  if (found.back && behind > 0) return window.history.back();
  const laid = { at: `${place.id}.${found.to.state}`, states: found.to.over ?? [] };
  const next: Entry = { played: behind + 1, over: laid };
  window.history.pushState(next, '', stateAddress(here(), place, found.to.state));
  draw();
}

type Said = NonNullable<ReturnType<typeof parseFromFrame>>;

function drawn({ key: of, problem }: Extract<Said, { type: 'drawn' }>) {
  if (of === key) say('problem', problem === null ? '' : `This state does not load: ${problem}`);
}

function heard(event: MessageEvent) {
  const message = event.source === frame.contentWindow ? parseFromFrame(event.data) : undefined;
  if (message?.type === 'ready') {
    ready = true;
    draw();
  } else if (message?.type === 'drawn') drawn(message);
  else if (message?.type === 'close') close();
  else if (message?.type === 'press') go(message.press);
}

function start() {
  frame.title = 'Design';
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.srcdoc = held('frame') as string;
  window.addEventListener('message', heard);
  window.addEventListener('resize', fit);
  byId('pick').addEventListener('change', (event) => {
    window.location.hash = (event.target as HTMLSelectElement).value;
  });
  byId('sheet').append(frame);
  draw();
}

const { bare } = here();
// Also where only what is laid over the state differs, which is no change of the address.
window.addEventListener('popstate', () => {
  const shown = here();
  if (shown.bare !== bare) window.location.reload();
  else if (bare) drawBare(data, shown);
  else draw();
});
if (bare) {
  startBare();
  drawBare(data, here());
} else start();

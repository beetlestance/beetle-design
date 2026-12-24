/* preview.html: every screen of one handed off version, live, in one file that asks for nothing. The
   web build makes the page and the backend writes a version's data into it (docs/system/designs.md). */
import type { PreviewData } from '@beetle-design/contracts/preview';
import { addressOf, payloadOf, readAddress } from './address.js';
import { drawBare, startBare } from './bare.js';
import { byId, drawControls } from './controls.js';
import { parseFromFrame } from './messages.js';

const held = (id: string): unknown => JSON.parse(byId(id).textContent ?? '');
const data = held('data') as PreviewData;
const here = () => readAddress(data, window.location.hash);

const narrow = window.matchMedia('(max-width: 760px)');
const frame = document.createElement('iframe');
let ready = false;
let key = 0;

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

function draw() {
  const shown = here();
  const { screen, unknown } = shown;
  drawControls(data, shown);
  say('note', screen.note);
  say('unknown', unknown.length > 0 ? `Not in this handoff: ${unknown.join(', ')}. Showing ${screen.title}.` : '');
  fit();
  key += 1;
  if (ready) frame.contentWindow?.postMessage(payloadOf(data, shown, key), '*');
}

/** The state that opens this element, or the one that opens nothing. */
function follow(id: string | null) {
  const shown = here();
  const next = shown.screen.states.find((s) => s.open === id);
  if (next && next !== shown.state) window.location.hash = addressOf(shown, { state: next.id });
}

function heard(event: MessageEvent) {
  if (event.source !== frame.contentWindow) return;
  const message = parseFromFrame(event.data);
  if (message?.type === 'ready') {
    ready = true;
    draw();
  } else if (message?.type === 'drawn' && message.key === key)
    say('problem', message.problem === null ? '' : `This state does not load: ${message.problem}`);
  else if (message?.type === 'open') follow(message.id);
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
window.addEventListener('hashchange', () => {
  const shown = here();
  if (shown.bare !== bare) window.location.reload();
  else if (bare) drawBare(data, shown);
  else draw();
});
if (bare) {
  startBare();
  drawBare(data, here());
} else start();

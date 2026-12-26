/* The page alone, for a screenshot. Once it is drawn, `data-ready` on <html> holds the address it shows;
   `data-problem` says why it could not be drawn. */
import type { PreviewData } from '@beetle-design/contracts/preview';
import { render } from '../frame/render.js';
import { still } from '../frame/still.js';
import { payloadOf, type Shown } from './address.js';

let key = 0;

function draw(data: PreviewData, shown: Shown): string | null {
  if (shown.unknown.length === 0) {
    // A picture is taken of the end state.
    const motion = still(true);
    const problem = render(payloadOf(data, shown, key));
    motion.held();
    return problem;
  }
  const problem = `Not in this handoff: ${shown.unknown.join(', ')}`;
  document.body.textContent = problem;
  return problem;
}

export function drawBare(data: PreviewData, shown: Shown): void {
  const root = document.documentElement;
  const mine = (key += 1);
  const address = window.location.hash.slice(1);
  root.removeAttribute('data-ready');
  root.removeAttribute('data-problem');
  const problem = draw(data, shown);
  window.scrollTo(0, 0);
  if (problem !== null) root.setAttribute('data-problem', problem);
  void document.fonts.ready.then(() => {
    if (mine === key) root.setAttribute('data-ready', address);
  });
}

/** Leaves only the design on the page, and keeps its links and forms from leaving it. */
export function startBare(): void {
  for (const id of ['ui', 'chrome']) document.getElementById(id)?.remove();
  for (const type of ['click', 'auxclick', 'submit'])
    document.addEventListener(type, (event) => event.preventDefault());
}

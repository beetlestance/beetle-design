/** Makes a press on what is drawn at a point, as the browser would: it takes the focus, then the click. */
export function pressAt(clientX: number, clientY: number, before?: (under: Element) => void) {
  const under = document.elementFromPoint(clientX, clientY);
  if (!(under instanceof HTMLElement || under instanceof SVGElement)) return;
  before?.(under);
  under.closest<HTMLElement>('a, button, input, select, textarea, [tabindex]')?.focus();
  under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY, view: window }));
}

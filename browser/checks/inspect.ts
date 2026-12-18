/* In-page inspection for the verification checks (verify-*.spec.ts). The functions below run inside
   the page: `installInspector` adds them as one script before the page's own, and `inspect` calls
   one by name. Each returns plain lines describing what is wrong, so a failure says what to fix. */
import type { Page } from '@playwright/test';

type Rgba = [number, number, number, number];

const CONTROLS =
  'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="slider"], [role="switch"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="gridcell"][tabindex], [role="application"], [tabindex="0"]';

/** Visible, operable controls: not inert, not hidden from everyone, not zero-sized or invisible. */
function controlsOf(root: ParentNode = document): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(CONTROLS)].filter((el) => {
    if (el.closest('[inert], [aria-hidden="true"]') || (el as HTMLButtonElement).disabled) return false;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return false;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.clipPath === 'inset(50%)') return false;
    for (let at: Element | null = el; at; at = at.parentElement)
      if (Number(getComputedStyle(at).opacity) === 0) return false;
    return true;
  });
}

/** A short name for a line: the label, else the text, else the tag. */
function nameOf(el: Element): string {
  const label = el.getAttribute('aria-label');
  const text = (label ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
  return (text || el.tagName.toLowerCase()).slice(0, 48);
}

/** Text a person or a screen reader gets from an element, leaving out what is aria-hidden. */
function textOf(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  const labelled = (el.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => (id ? (document.getElementById(id)?.textContent ?? '') : ''))
    .join(' ');
  const parts = [el.getAttribute('aria-label'), labelled, copy.textContent, el.getAttribute('title')];
  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

function rgbaOf(css: string): Rgba | undefined {
  const match = /rgba?\(([^)]+)\)/.exec(css);
  if (!match?.[1]) return undefined;
  const [r = 0, g = 0, b = 0, a = 1] = match[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number);
  return [r, g, b, a];
}

/** The colour behind an element: its own and its ancestors' backgrounds, composited. */
function backgroundOf(el: Element | null): Rgba {
  const layers: Rgba[] = [];
  for (let at = el; at; at = at.parentElement) {
    const colour = rgbaOf(getComputedStyle(at).backgroundColor);
    if (colour && colour[3] > 0) layers.push(colour);
    if (colour && colour[3] >= 1) break;
  }
  let base: Rgba = [255, 255, 255, 1];
  for (const [r, g, b, a] of layers.reverse())
    base = [r * a + base[0] * (1 - a), g * a + base[1] * (1 - a), b * a + base[2] * (1 - a), 1];
  return base;
}

function contrastOf(a: Rgba, b: Rgba): number {
  const lum = ([r, g, bl]: Rgba) => {
    const ch = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(bl);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** A colour with alpha laid over its background, as the eye sees it. */
function over(colour: Rgba, behind: Rgba): Rgba {
  const a = colour[3];
  return [0, 1, 2].map((i) => (colour[i] as number) * a + (behind[i] as number) * (1 - a)).concat(1) as Rgba;
}

/** Targets WCAG 2.5.8 excepts: a link inside a sentence (inline), and the keyboard pin point,
    whose place the screenshot itself takes by pointer (the equivalent exception). */
function excepted(el: HTMLElement): boolean {
  if (el.matches('.pin-cross')) return true;
  const own = (el.textContent ?? '').trim().length;
  const around = (el.parentElement?.textContent ?? '').trim().length;
  return getComputedStyle(el).display === 'inline' && el.matches('a') && around > own;
}

/** WCAG 2.5.8: every target 24 × 24 CSS px, or (the spacing exception) a 24 px circle on its
    centre that meets no other target and no other small target's circle. */
function smallTargets(): string[] {
  const all = controlsOf().map((el) => ({ el, box: el.getBoundingClientRect() }));
  const small = all.filter(({ el, box }) => (box.width < 24 || box.height < 24) && !excepted(el));
  const centre = (b: DOMRect) => [b.left + b.width / 2, b.top + b.height / 2] as const;
  const meets = (c: readonly [number, number], b: DOMRect) => {
    const dx = Math.max(b.left - c[0], 0, c[0] - b.right);
    const dy = Math.max(b.top - c[1], 0, c[1] - b.bottom);
    return Math.hypot(dx, dy) < 12;
  };
  return small.flatMap(({ el, box }) => {
    const c = centre(box);
    const clash = all.find((o) => {
      if (o.el === el || o.el.contains(el) || el.contains(o.el)) return false;
      const oc = centre(o.box);
      const otherSmall = o.box.width < 24 || o.box.height < 24;
      return meets(c, o.box) || (otherSmall && Math.hypot(oc[0] - c[0], oc[1] - c[1]) < 24);
    });
    const size = `${Math.round(box.width)}×${Math.round(box.height)}`;
    return clash ? [`${nameOf(el)} is ${size} and too close to ${nameOf(clash.el)}`] : [];
  });
}

/** WCAG 1.4.10 and 1.4.4: no sideways scrolling of the page, and every control inside the window
    and not covered at its centre by something else. */
function unreachable(): string[] {
  const page = document.scrollingElement ?? document.documentElement;
  const lines = page.scrollWidth > page.clientWidth + 1 ? [`page scrolls sideways: ${page.scrollWidth} px`] : [];
  for (const el of controlsOf()) {
    const problem = cutOrCovered(el);
    if (problem) lines.push(`${nameOf(el)} ${problem}`);
  }
  return lines;
}

/** Whether a control is cut off at the window's side, or covered at its centre by another element. */
function cutOrCovered(el: HTMLElement): string | undefined {
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const box = el.getBoundingClientRect();
  if (box.right > width + 1 || box.left < -1) return 'is cut off at the side';
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  if (x < 0 || y < 0 || x > width || y > height) return undefined;
  const hit = document.elementFromPoint(x, y);
  return hit && !el.contains(hit) && !hit.contains(el) ? `is covered by ${nameOf(hit)}` : undefined;
}

/** The colours of a focus indicator: the first outline on the element, its ::after or a child
    (a slider's knob), and the box shadows of the element and its ::after (a Matrix cell's ring). */
function ringsOf(el: HTMLElement): Rgba[] {
  const styles = [getComputedStyle(el), getComputedStyle(el, '::after')];
  el.querySelectorAll('*').forEach((child) => styles.push(getComputedStyle(child)));
  const outlined = styles.find((s) => s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1);
  const shadows = styles
    .slice(0, 2)
    .flatMap((s) => (s.boxShadow === 'none' ? [] : [...s.boxShadow.matchAll(/rgba?\([^)]+\)/g)]))
    .map((m) => rgbaOf(m[0]));
  return [outlined && rgbaOf(outlined.outlineColor), ...shadows].filter((c): c is Rgba => c !== undefined);
}

/** Whether the focused element's indicator stands out: 3:1 against what is behind it, or a
    light ring beside a dark one (seen on any picture, WCAG technique C40). */
function ringProblem(el: HTMLElement): string | undefined {
  const rings = ringsOf(el).filter((c) => c[3] > 0);
  if (!rings.length) return 'has no focus indicator';
  const behind = backgroundOf(el.parentElement);
  const best = Math.max(...rings.map((c) => contrastOf(over(c, behind), behind)));
  const twoTone = rings.some((a) => rings.some((b) => a[3] >= 1 && b[3] >= 1 && contrastOf(a, b) >= 9));
  return best >= 3 || twoTone ? undefined : `focus indicator ${best.toFixed(2)}:1`;
}

/** WCAG 2.4.7, 2.4.11 and 1.4.11: the focused element shows an indicator that stands out, and is
    not entirely covered by anything else. */
function focusProblem(): string | undefined {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || el === document.body) return undefined;
  const ring = ringProblem(el);
  if (ring) return `${nameOf(el)} ${ring}`;
  const box = el.getBoundingClientRect();
  const points = [
    [box.left + box.width / 2, box.top + box.height / 2],
    [box.left + 2, box.top + 2],
    [box.right - 2, box.bottom - 2],
  ];
  const seen = points.some(([x, y]) => {
    const hit = document.elementFromPoint(x as number, y as number);
    return hit !== null && (el.contains(hit) || hit.contains(el));
  });
  return seen ? undefined : `${nameOf(el)} is focused but covered`;
}

const STATUS_WORDS =
  /approved|changes|not reviewed|reviewed|open|fixed|resolved|reopened|missing|captured|expected|scanned|finding|problem|issue|critical|serious|moderate|minor|changed|added|removed|new|warning|fail|error|refused|sealed|ready|done|copied|saved|not in/i;

/** WCAG 1.4.1: anything drawn in a status colour (fail, warn, ok) has a word for its status, in
    its own text or in the text of the control or item it belongs to. */
function colourOnly(): string[] {
  const root = getComputedStyle(document.documentElement);
  const tones = ['--fail', '--warn', '--ok'].map((t) => {
    const probe = document.createElement('i');
    probe.style.color = root.getPropertyValue(t);
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });
  const lines = new Set<string>();
  for (const el of document.querySelectorAll<HTMLElement>('body *')) {
    if (el.closest('[inert], .shot-box, .stage-canvas, svg') || el.getClientRects().length === 0) continue;
    const style = getComputedStyle(el);
    if (![style.color, style.backgroundColor, style.borderTopColor].some((c) => tones.includes(c))) continue;
    const owner = el.closest('button, a, li, [role="gridcell"], [role="row"], [role="status"], [role="alert"], p, td');
    if (
      !STATUS_WORDS.test(
        `${textOf(el)} ${el.parentElement ? textOf(el.parentElement) : ''} ${owner ? textOf(owner) : ''}`,
      )
    )
      lines.add(`${nameOf(owner ?? el)}: status shown in colour only`);
  }
  return [...lines];
}

/** prefers-reduced-motion: nothing animates or transitions for longer than a frame. */
function moving(): string[] {
  const lines = document.getAnimations().map((a) => `animation on ${nameOf((a.effect as KeyframeEffect).target!)}`);
  for (const el of document.querySelectorAll<HTMLElement>('body *')) {
    const style = getComputedStyle(el);
    const longest = (list: string) => Math.max(...list.split(',').map((t) => parseFloat(t) || 0));
    if (longest(style.transitionDuration) > 0.02 || longest(style.animationDuration) > 0.02)
      lines.push(`${nameOf(el)} moves (${style.transitionDuration} ${style.animationDuration})`);
  }
  return lines;
}

/** WCAG 1.4.11: a text field's boundary (border, else its fill) at 3:1 against what is around it. */
function faintFields(): string[] {
  return controlsOf()
    .filter((el) => el.matches('input, textarea, select'))
    .flatMap((el) => {
      const style = getComputedStyle(el);
      const around = backgroundOf(el.parentElement);
      const border = rgbaOf(style.borderTopColor);
      const fill = rgbaOf(style.backgroundColor) ?? [0, 0, 0, 0];
      const edge = parseFloat(style.borderTopWidth) > 0 && border ? contrastOf(over(border, around), around) : 0;
      const shade = contrastOf(over(fill, around), around);
      return Math.max(edge, shade) >= 3 ? [] : [`${nameOf(el)}: boundary ${Math.max(edge, shade).toFixed(2)}:1`];
    });
}

const FUNCTIONS = [
  controlsOf,
  nameOf,
  textOf,
  rgbaOf,
  backgroundOf,
  contrastOf,
  over,
  excepted,
  smallTargets,
  unreachable,
  cutOrCovered,
  ringsOf,
  ringProblem,
  focusProblem,
  colourOnly,
  moving,
  faintFields,
];

export type Inspection = 'smallTargets' | 'unreachable' | 'focusProblem' | 'colourOnly' | 'moving' | 'faintFields';

/** Adds the inspection functions to every page this test opens, before the page's own scripts. */
export async function installInspector(page: Page): Promise<void> {
  const names = ['smallTargets', 'unreachable', 'focusProblem', 'colourOnly', 'moving', 'faintFields'];
  const content = [
    `const CONTROLS = ${JSON.stringify(CONTROLS)};`,
    `const STATUS_WORDS = ${STATUS_WORDS.toString()};`,
    ...FUNCTIONS.map(String),
    `window.__inspect = { ${names.join(', ')} };`,
  ].join('\n');
  await page.addInitScript({ content: `(() => {\n${content}\n})();` });
}

/** Runs one inspection in the page. */
export function inspect(page: Page, what: 'focusProblem'): Promise<string | undefined>;
export function inspect(page: Page, what: Exclude<Inspection, 'focusProblem'>): Promise<string[]>;
export function inspect(page: Page, what: Inspection): Promise<string[] | string | undefined> {
  return page.evaluate(
    (name) =>
      (window as unknown as { __inspect: Record<string, () => string[] | string | undefined> }).__inspect[name]!(),
    what,
  );
}

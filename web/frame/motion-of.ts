/* Inspect: what one part does on hover, press and entering, and the moves into the page, read from
   the design's own style; each with the way to play it, which changes nothing that stays. */
import { appliesIn, atRest, elementOf, pageRules } from './inspect.js';
import type { MotionKind, MotionPart, MotionToFrame } from './motion-protocol.js';
import { easingValue, timeValue, timingTokens, type Tokens } from './motion-values.js';
import { writtenOn } from './motion-written.js';
import type { LoadPayload } from './protocol.js';

/** The rows, and by each row's id what plays it. */
export interface Recipes {
  parts: MotionPart[];
  play: Map<string, () => Animation[]>;
}

interface Timing {
  duration: number;
  delay: number;
  easing: string;
}

const listed = (value: string) => value.split(/,(?![^(]*\))/).map((v) => v.trim());
const ms = (time: string) => (time.endsWith('ms') ? Number.parseFloat(time) : Number.parseFloat(time) * 1000) || 0;
const camel = (property: string) => property.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** The nth of a computed list, which is read round again when short. */
const nth = (value: string, i: number) => {
  const all = listed(value);
  return all[i % all.length] ?? '';
};

/** How the element's transitions take a change of a property; undefined where they do not. */
function transitionOf(s: CSSStyleDeclaration, property: string): Timing | undefined {
  const at = listed(s.transitionProperty).findIndex(
    (p) => p === 'all' || p === property || p.startsWith(`${property}-`) || property.startsWith(`${p}-`),
  );
  const duration = at < 0 ? 0 : ms(nth(s.transitionDuration, at));
  if (duration <= 0) return undefined;
  return { duration, delay: ms(nth(s.transitionDelay, at)), easing: nth(s.transitionTimingFunction, at) };
}

/** What the design's rules for a state set, the last one winning. */
function declaredIn(el: Element, rules: CSSStyleRule[], pseudo: RegExp): Map<string, string> {
  const declared = new Map<string, string>();
  for (const rule of rules) {
    if (!appliesIn(el, rule.selectorText, pseudo)) continue;
    for (const property of rule.style)
      if (!property.startsWith('--') && !property.startsWith('transition'))
        declared.set(property, rule.style.getPropertyValue(property));
  }
  return declared;
}

interface Row {
  kind: MotionKind;
  properties: string[];
  timing: Timing | undefined;
  frames: () => Keyframe[];
}

interface Of {
  el: Element;
  style: CSSStyleDeclaration;
  rules: CSSStyleRule[];
}

/** What changes in a state and is taken by a transition, from how the element is at rest. */
function stateRow({ el, style, rules }: Of, kind: 'hover' | 'press', pseudo: RegExp): Row | undefined {
  const declared = [...declaredIn(el, rules, pseudo)];
  const moving = declared.flatMap(([property, value]) => {
    const timing = transitionOf(style, property);
    return timing && value ? [{ property, value, timing }] : [];
  });
  const [first] = moving;
  if (!first) return undefined;
  const frames = () => {
    const rest = atRest(el, (s) => moving.map((m) => [camel(m.property), s.getPropertyValue(m.property)]));
    return [Object.fromEntries(rest), Object.fromEntries(moving.map((m) => [camel(m.property), m.value]))];
  };
  return { kind, properties: moving.map((m) => m.property), timing: first.timing, frames };
}

/** A design's `@keyframes`, the last by that name, as the Web Animations API takes them. */
function keyframesOf(name: string): Keyframe[] {
  const found = [...document.styleSheets, ...document.adoptedStyleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .findLast((rule): rule is CSSKeyframesRule => rule instanceof CSSKeyframesRule && rule.name === name);
  const frames = [...((found?.cssRules ?? []) as Iterable<CSSKeyframeRule>)].flatMap((rule) => {
    const style = Object.fromEntries(
      [...rule.style].map((p) => {
        const to = p === 'animation-timing-function' ? 'easing' : camel(p);
        return [to, rule.style.getPropertyValue(p)];
      }),
    );
    return rule.keyText.split(',').map((key) => ({ ...style, offset: Number.parseFloat(key) / 100 }));
  });
  return frames.sort((a, b) => a.offset - b.offset);
}

const propertiesOf = (frames: Keyframe[]) =>
  [...new Set(frames.flatMap((f) => Object.keys(f)))]
    .filter((k) => k !== 'offset' && k !== 'easing')
    .map((k) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));

function enterRow({ style }: Of): Row | undefined {
  const name = nth(style.animationName, 0);
  if (name === 'none') return undefined;
  const frames = keyframesOf(name);
  const timing = {
    duration: ms(nth(style.animationDuration, 0)),
    delay: ms(nth(style.animationDelay, 0)),
    easing: nth(style.animationTimingFunction, 0),
  };
  if (frames.length === 0 || timing.duration <= 0) return undefined;
  return { kind: 'enter', properties: propertiesOf(frames), timing, frames: () => frames };
}

/** A transition with nothing in the style to set it off: something in the product does. */
function changeRow({ style }: Of): Row | undefined {
  const property = nth(style.transitionProperty, 0);
  const timing = transitionOf(style, property);
  return timing && { kind: 'change', properties: [property], timing, frames: () => [] };
}

/** A press that no rule styles may still open or go somewhere: not seen until it is played. */
function rowsFor(of: Of): Row[] {
  const hover = stateRow(of, 'hover', /:hover/g);
  const pressed = stateRow(of, 'press', /:active/g);
  const unseen: Row = { kind: 'press', properties: [], timing: undefined, frames: () => [] };
  const press = pressed ?? (of.el.closest('button, a, [data-go], [data-opens]') ? unseen : undefined);
  const enter = enterRow(of);
  const rows = [hover, press, enter].filter((row) => row !== undefined);
  const still = !hover && !pressed && !enter;
  const change = still ? changeRow(of) : undefined;
  return change ? [...rows, change] : rows;
}

function factsOf(
  row: Row,
  part: MotionPart['part'],
  id: string,
  tokens: Tokens,
  named: ReadonlySet<string>,
): MotionPart {
  const { timing } = row;
  return {
    id,
    kind: row.kind,
    part,
    name: '',
    property: row.properties.join(', ').slice(0, 200),
    change: '',
    duration: timing?.duration ?? 0,
    delay: Math.max(0, timing?.delay ?? 0),
    values: timing
      ? {
          duration: timeValue(timing.duration, tokens, named),
          delay: timeValue(timing.delay, tokens, named),
          easing: easingValue(timing.easing, tokens, named),
        }
      : null,
  };
}

/** Plays one row on its element, held at both ends until it is taken off. */
const playing = (el: Element, row: Row) => () => {
  const frames = row.frames();
  return frames.length > 0 && row.timing ? [el.animate(frames, { ...row.timing, fill: 'both' })] : [];
};

function ofPart(payload: LoadPayload, part: NonNullable<MotionPart['part']>): Recipes {
  const el = elementOf(payload.screenPath, part);
  if (!el) return { parts: [], play: new Map() };
  const rules = pageRules();
  const tokens = timingTokens(payload);
  const named = writtenOn(el, rules);
  const rows = atRest(el, (style) => rowsFor({ el, style, rules }));
  const parts = rows.map((row) => factsOf(row, part, row.kind, tokens, named));
  return { parts, play: new Map(rows.map((row) => [row.kind, playing(el, row)])) };
}

/** The design's time and easing for a move between screens, as computed here. */
function movingBy(): Timing {
  const probe = document.createElement('span');
  probe.style.transition = 'opacity var(--motion-move, 240ms) var(--motion-ease, ease)';
  document.body.append(probe);
  const s = getComputedStyle(probe);
  const timing = { duration: ms(s.transitionDuration), delay: 0, easing: s.transitionTimingFunction };
  probe.remove();
  return timing;
}

/** The page arriving by each motion that leads to it: the new page alone, without the one before. */
function ofPage(payload: LoadPayload, moves: { id: string; motion: string }[]): Recipes {
  const tokens = timingTokens(payload);
  const timing = movingBy();
  const named = new Set(['motion-move', 'motion-ease']);
  const rows = moves.flatMap(({ id, motion }) => {
    const frames = keyframesOf(motion);
    const row: Row = { kind: 'from', properties: propertiesOf(frames), timing, frames: () => frames };
    return frames.length > 0 ? [{ id, row }] : [];
  });
  return {
    parts: rows.map(({ id, row }) => factsOf(row, null, id, tokens, named)),
    play: new Map(rows.map(({ id, row }) => [id, playing(document.body, row)])),
  };
}

export const motionOf = (payload: LoadPayload, asked: Extract<MotionToFrame, { type: 'motion-of' }>): Recipes =>
  asked.part ? ofPart(payload, asked.part) : ofPage(payload, asked.moves);

/* Computed styles against the active skin's tokens: colours, sizes, motion speeds and easings no
   token gives, and status marks that do not use their tone. Tokens are compared as the browser
   computes them, so any notation a token uses (hex, oklch, rem) counts. */
import { tokenCssValue } from '@beetle-design/contracts/tokens-css';
import type { LoadPayload } from '../protocol.js';
import { kept, styleOf } from './measures.js';
import { addTiming, motionDrift, noTimings, type Timings } from './motion.js';
import { shownElements, type Problem } from './problem.js';

interface Tokens {
  /** Computed colour → the first token that gives it. */
  colours: Map<string, string>;
  lengths: Set<string>;
  timings: Timings;
  /** Token name → computed colour. */
  named: Map<string, string>;
}

const CLEAR = 'rgba(0, 0, 0, 0)';

/** A token that names another, `{color.accent}` or `var(--color-accent)`, with that one's value. */
export function resolved(tokens: Record<string, string>): [string, string][] {
  const written = Object.entries(tokens).map(([name, v]) => [name, tokenCssValue(v)] as const);
  const byVariable = new Map(written.map(([name, v]) => [`--${name.replaceAll('.', '-')}`, v]));
  const follow = (value: string, depth: number): string =>
    depth === 0
      ? value
      : value.replace(/var\(\s*(--[\w-]+)\s*\)/g, (all, name: string) => {
          const named = byVariable.get(name);
          return named === undefined ? all : follow(named, depth - 1);
        });
  return written.map(([name, value]) => [name, follow(value, 8)]);
}

/** Every token of the skin as a colour, a length, a time or an easing, through an element that takes it as a style. */
export function computedTokens({ tokens, skin }: LoadPayload): Tokens {
  const out: Tokens = {
    colours: new Map([[CLEAR, 'transparent']]),
    lengths: new Set(['0px', 'normal']),
    named: new Map(),
    timings: noTimings(),
  };
  const probe = document.createElement('span');
  document.body.append(probe);
  for (const [name, value] of resolved({ ...tokens.all, ...tokens.skins[skin] })) {
    if (value.includes('var(')) continue;
    probe.style.cssText = '';
    if (CSS.supports('color', value)) {
      probe.style.color = value;
      const colour = getComputedStyle(probe).color;
      out.named.set(name, colour);
      if (!out.colours.has(colour)) out.colours.set(colour, name);
    } else if (CSS.supports('padding-top', value)) {
      probe.style.paddingTop = value;
      out.lengths.add(getComputedStyle(probe).paddingTop);
    } else addTiming(probe, value, out.timings);
  }
  probe.remove();
  return out;
}

const hex = (colour: string) => {
  const parts = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(colour)?.slice(1);
  return parts ? `#${parts.map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : colour;
};

const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;

/** Every colour a style paints with, as computed. */
function painted(s: CSSStyleDeclaration): string {
  const borders = SIDES.filter((side) => s[`border${side}Width`] !== '0px').map((side) => s[`border${side}Color`]);
  const outline = s.outlineStyle === 'none' ? '' : s.outlineColor;
  return [s.color, s.backgroundColor, s.backgroundImage, s.boxShadow, s.fill, s.stroke, outline, ...borders].join(' ');
}

/** The tone may be on the element itself, or on a dot or an icon in it. */
const paintedIn = (element: Element) =>
  [element, ...element.querySelectorAll('*')]
    .flatMap((el) =>
      [undefined, '::before', '::after'].map((part) =>
        kept('paint' + part, el, () => painted(part ? getComputedStyle(el, part) : styleOf(el))),
      ),
    )
    .join(' ');

export function statusTones({ colours, named }: Tokens): Problem[] {
  return shownElements().flatMap((element): Problem[] => {
    const tone = element.getAttribute('data-tone');
    if (!tone) return [];
    const own = [...named].filter(([name]) => name === `color.${tone}` || name.startsWith(`color.${tone}-`));
    const problem = (rule: string, message: string, found: string): Problem[] => [
      { check: 'Status tones', rule, severity: 'warning', element, message, found },
    ];
    if (own.length === 0)
      return problem('tone-unknown', `Marked “${tone}”, but there is no token color.${tone}.`, `data-tone="${tone}"`);
    const s = styleOf(element);
    const used = paintedIn(element);
    if (own.some(([, colour]) => used.includes(colour))) return [];
    const instead = colours.get(s.color) ?? hex(s.color);
    return problem(
      'tone-mismatch',
      `Marked “${tone}”, but it uses none of that tone's colours.`,
      `text ${instead}; expected color.${tone}`,
    );
  });
}

/** Colours are judged where they are set, not on everything that inherits them. */
function colourDrift(el: Element, { colours }: Tokens): [string, string][] {
  const s = styleOf(el);
  const inherited = el.parentElement && styleOf(el.parentElement).color === s.color;
  const used: [string, string][] = [
    ['text colour', inherited ? CLEAR : s.color],
    ['background', s.backgroundColor],
    ['border colour', s.borderTopWidth === '0px' ? CLEAR : s.borderTopColor],
  ];
  return used.filter(([, colour]) => !colours.has(colour)).map(([what, colour]) => [what, hex(colour)]);
}

function sizeDrift(el: Element, { lengths }: Tokens): [string, string][] {
  const s = styleOf(el);
  const inherited = el.parentElement && styleOf(el.parentElement).fontSize === s.fontSize;
  const ok = (value: string) => value.endsWith('%') || value.split(' ').every((v) => lengths.has(v));
  const spacing = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft, s.rowGap, s.columnGap].find(
    (v) => !ok(v),
  );
  const used: [string, string | undefined][] = [
    ['font size', inherited || ok(s.fontSize) ? undefined : s.fontSize],
    ['radius', ok(s.borderTopLeftRadius) ? undefined : s.borderTopLeftRadius],
    ['spacing', spacing],
  ];
  return used.flatMap(([what, value]) => (value === undefined ? [] : [[what, value]]));
}

export function tokenDrift(colourOnly: boolean, tokens: Tokens): Problem[] {
  return shownElements().flatMap((element) =>
    [
      ...colourDrift(element, tokens),
      ...(colourOnly ? [] : [...sizeDrift(element, tokens), ...motionDrift(element, tokens.timings)]),
    ].map(([what, value]) => ({
      check: 'Token drift' as const,
      rule: `no-token-${what.replace(' ', '-')}`,
      severity: 'notice' as const,
      element,
      message: `The ${what} ${value} is not a token.`,
      found: value,
    })),
  );
}

/* What still moves for a reader who asks for less motion. A page cannot turn that setting on, so the
   design's own `prefers-reduced-motion` queries are answered as if it were on while the styles are
   read, and put back after. Fades and colours are not motion: only what slides, scales, turns or
   scrolls is said. */
import { once, styleOf } from './measures.js';
import { hold } from '../still.js';
import { isShown, type Problem } from './problem.js';

const QUERY = /prefers-reduced-motion/i;
const ALWAYS = '(min-width: 0px)';
const NEVER = '(max-width: 0px)';

/** A query as it reads with the setting on. */
const asked = (query: string) =>
  query
    .replace(/\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/gi, NEVER)
    .replace(/\(\s*prefers-reduced-motion\s*(:\s*reduce\s*)?\)/gi, ALWAYS);

/** Properties that move or resize what they are on. */
const MOVES =
  /^(transform|translate|scale|rotate|offset|perspective|inset|top$|right$|bottom$|left$|margin|(min-|max-)?(width|height|inline-size|block-size)$|background-position|background-size|mask-position|object-position|stroke-dashoffset$|clip-path$|grid-template|flex-basis$|(row-|column-)?gap$|padding|font-size$|letter-spacing$|word-spacing$|line-height$)/;

/** A time this short is how many designs write "none". */
const NONE_MS = 10;

export const sheets = () => [...document.styleSheets, ...document.adoptedStyleSheets];

/** Every rule under these, the ones in groups too. */
export function* rulesOf(rules: CSSRuleList): Generator<CSSRule> {
  for (const rule of rules) {
    yield rule;
    if ('cssRules' in rule && !(rule instanceof CSSKeyframesRule)) yield* rulesOf(rule.cssRules as CSSRuleList);
  }
}

/** Answers the setting's queries as on, and gives back how to undo it. */
function ask(): () => void {
  const medias = sheets().flatMap((sheet) => [
    sheet.media,
    ...[...rulesOf(sheet.cssRules)].flatMap((rule) => (rule instanceof CSSMediaRule ? [rule.media] : [])),
  ]);
  const undo = medias
    .filter((media) => QUERY.test(media.mediaText))
    .map((media) => {
      const was = media.mediaText;
      media.mediaText = asked(was);
      return () => (media.mediaText = was);
    });
  return () => undo.forEach((back) => back());
}

/** The keyframes in force, by name; a later one of the same name wins. */
function keyframes(): Map<string, CSSKeyframesRule> {
  const out = new Map<string, CSSKeyframesRule>();
  const walk = (rules: CSSRuleList) => {
    for (const rule of rules)
      if (rule instanceof CSSKeyframesRule) out.set(rule.name, rule);
      else if (rule instanceof CSSMediaRule && !matchMedia(rule.media.mediaText).matches) continue;
      else if ('cssRules' in rule) walk(rule.cssRules as CSSRuleList);
  };
  for (const sheet of sheets()) if (matchMedia(sheet.media.mediaText || 'all').matches) walk(sheet.cssRules);
  return out;
}

/** The moving properties of a motion. One with the same value from start to end stands still. */
function movedBy(rule: CSSKeyframesRule | undefined): string[] {
  const values = new Map<string, Map<string, string>>();
  for (const frame of (rule?.cssRules ?? []) as Iterable<CSSKeyframeRule>)
    for (const name of frame.style) {
      if (!MOVES.test(name)) continue;
      const at = values.get(name) ?? new Map<string, string>();
      for (const key of frame.keyText.split(',')) at.set(key.trim(), frame.style.getPropertyValue(name));
      values.set(name, at);
    }
  const still = (at: Map<string, string>) => at.has('0%') && at.has('100%') && new Set(at.values()).size === 1;
  return [...values].filter(([, at]) => !still(at)).map(([name]) => name);
}

/** A computed list's values; a function's commas are its own. */
const listed = (value: string) => value.split(/,(?![^(]*\))/).map((v) => v.trim());

const ms = (time: string) => parseFloat(time) * (time.endsWith('ms') ? 1 : 1000);

/** The nth of a list that starts again when it is shorter. */
const nth = (list: string[], i: number) => list[i % list.length] ?? '';

type Said = Pick<Problem, 'rule' | 'message' | 'found'>;

function animations(s: CSSStyleDeclaration, frames: Map<string, CSSKeyframesRule>): Said[] {
  const [times, states] = [listed(s.animationDuration), listed(s.animationPlayState)];
  return listed(s.animationName).flatMap((name, i): Said[] => {
    if (name === 'none' || ms(nth(times, i)) <= NONE_MS || nth(states, i) === 'paused') return [];
    const moved = movedBy(frames.get(name));
    if (moved.length === 0) return [];
    return [
      {
        rule: 'reduced-motion-animation',
        message: `The motion “${name}” still plays for a reader who asks for less motion.`,
        found: `${name} moves ${moved.join(', ')}`,
      },
    ];
  });
}

/** `all` is not said: which of its properties ever change cannot be seen here. */
function transitions(s: CSSStyleDeclaration): Said[] {
  const times = listed(s.transitionDuration);
  const moved = listed(s.transitionProperty).filter((name, i) => MOVES.test(name) && ms(nth(times, i)) > NONE_MS);
  if (moved.length === 0) return [];
  return [
    {
      rule: 'reduced-motion-transition',
      message: `A transition of ${moved.join(', ')} still plays for a reader who asks for less motion.`,
      found: `transition of ${moved.join(', ')}`,
    },
  ];
}

const scrolls = (s: CSSStyleDeclaration): Said[] =>
  s.scrollBehavior === 'smooth'
    ? [
        {
          rule: 'reduced-motion-scroll',
          message: 'Scrolling still glides for a reader who asks for less motion.',
          found: 'scroll-behavior: smooth',
        },
      ]
    : [];

/** An element with its `::before` and `::after`, where it has them. */
function stylesOf(el: Element): CSSStyleDeclaration[] {
  const parts = ['::before', '::after'].map((part) => getComputedStyle(el, part));
  return [styleOf(el), ...parts.filter((s) => !/^(none|normal)$/.test(s.content))];
}

/** Each motion the design leaves on with the setting on. The page is as it was, and held, after. */
export function stillMoving(): Problem[] {
  const undo = ask();
  try {
    const frames = keyframes();
    const elements = [document.documentElement, document.body, ...document.body.querySelectorAll('*')];
    return once(() =>
      elements.filter(isShown).flatMap((element) =>
        stylesOf(element)
          .flatMap((s) => [...animations(s, frames), ...transitions(s), ...scrolls(s)])
          .map((said) => ({ check: 'Reduced motion' as const, severity: 'warning' as const, element, ...said })),
      ),
    );
  } finally {
    undo();
    hold();
  }
}

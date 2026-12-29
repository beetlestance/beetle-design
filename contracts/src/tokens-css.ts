/* A design's tokens as CSS custom properties: `color.bg` is `--color-bg`. `tokensCss` is one block for
   every skin and one for each, under `data-skin`: the live frame draws with it and a handoff carries it,
   so both hold the same values. `appTokensCss` is the file an app takes with `beetle-design sync`. */

export interface TokenSets {
  all: Readonly<Record<string, string>>;
  skins: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

type Set = Readonly<Record<string, string>>;

/* A token may be another's, `{radius.control}`, as the Design Tokens format writes it. In CSS it is
   `var(--radius-control)`. */
const ALIAS = /^\{([a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)*)\}$/;

/** The token a value points at; undefined for a value of its own. */
export const aliasOf = (value: string): string | undefined => ALIAS.exec(value)?.[1];

export const tokenCssValue = (value: string): string => {
  const name = aliasOf(value);
  return name === undefined ? value : `var(--${name.replaceAll('.', '-')})`;
};

/** The value a name of one skin's set ends in; undefined for an unknown name or a circle. */
export function tokenValue(set: Set, name: string): string | undefined {
  const seen: string[] = [];
  for (let at = name; !seen.includes(at);) {
    seen.push(at);
    const value = set[at];
    const next = value === undefined ? undefined : aliasOf(value);
    if (next === undefined) return value;
    at = next;
  }
  return undefined;
}

/** Why pointers cannot be followed: each names a token that every skin has a value for, and none
    comes round to itself. */
export function aliasProblems({ all, skins }: TokenSets): string[] {
  const sets = Object.entries(skins);
  return (sets.length ? sets : [['', {}] as const]).flatMap(([skin, own]) => {
    const set = { ...all, ...own };
    return Object.entries(set)
      .filter(([name]) => tokenValue(set, name) === undefined)
      .map(([name, value]) => `${name} is ${value}, which ends in no value${skin && ` in skin ${skin}`}`);
  });
}

/** A custom property is worked out where it is declared, so what points at another token is said
    again wherever a skin is set, to follow that skin. */
const pointers = (set: Set): Set => Object.fromEntries(Object.entries(set).filter(([, v]) => aliasOf(v) !== undefined));

const block = (selector: string, set: Set) => {
  const lines = Object.entries(set).map(
    ([name, value]) => `  --${name.replaceAll('.', '-')}: ${tokenCssValue(value)};\n`,
  );
  return `${selector} {\n${lines.join('')}}\n`;
};

export function tokensCss({ all, skins }: TokenSets): string {
  return (
    block(':root', all) +
    Object.entries(skins)
      .map(([skin, set]) => block(`[data-skin='${skin}']`, { ...pointers(all), ...set }))
      .join('')
  );
}

const closers: Readonly<Record<string, string>> = { '(': ')', '[': ']', '"': '"', "'": "'" };

/** What a character outside a string and an escape does to what is open: why it would not stay inside
    its declaration, else undefined. */
function bare(value: string, at: number, open: string[]): string | undefined {
  const char = value[at] as string;
  if (value.startsWith('/*', at)) return 'starts a comment';
  if (';{}'.includes(char)) return `holds ${char} outside a string`;
  const closer = closers[char];
  if (closer) open.push(closer);
  else if (char === ')' || char === ']') return open.pop() === char ? undefined : 'closes a bracket it did not open';
  return undefined;
}

/** Why a token value could reach past its own declaration; undefined when it cannot, as a pointer
    cannot. */
export const tokenValueProblem = (value: string): string | undefined =>
  aliasOf(value) === undefined ? textProblem(value) : undefined;

function textProblem(value: string): string | undefined {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f<>]/.test(value)) return 'holds a line break, a control character, < or >';
  const open: string[] = [];
  for (let at = 0; at < value.length; at++) {
    const quoted = open.at(-1) === '"' || open.at(-1) === "'";
    if (value[at] === '\\') {
      if (++at === value.length) return 'ends with a backslash';
    } else if (quoted) {
      if (value[at] === open.at(-1)) open.pop();
    } else {
      const problem = bare(value, at, open);
      if (problem) return problem;
    }
  }
  return open.length ? 'leaves a string or a bracket open' : undefined;
}

/** Format 1 of an app's tokens.css. The first of `skins` is the default, on :root with the values for
    every skin; every skin is under `[data-theme='<id>']`; `light` and `dark`, when not the default, also
    follow the system while the root has no `data-theme`.

    These bytes are what a repository's copy is checked against: never change them. A change is a new
    format, beside this one (docs/system/designs.md#the-files-an-app-takes). */
export function appTokensCss({ all, skins }: TokenSets, order: readonly string[]): string {
  const [first = '', ...others] = order.filter((skin) => skins[skin]);
  const themed = (skin: string): Set => ({ ...pointers(all), ...skins[skin] });
  const system = others
    .filter((skin) => skin === 'light' || skin === 'dark')
    .map((skin) => {
      const lines = block(':root:not([data-theme])', themed(skin)).trimEnd();
      return `@media (prefers-color-scheme: ${skin}) {\n  ${lines.replaceAll('\n', '\n  ')}\n}\n`;
    });
  const themes = [first, ...others]
    .filter((skin) => skins[skin])
    .map((skin) => block(`[data-theme='${skin}']`, themed(skin)));
  return [
    '/* Design tokens from Beetle Design, format 1. Written by `beetle-design sync`: do not edit. */\n',
    block(':root', { ...all, ...skins[first] }),
    ...system,
    ...themes,
  ].join('');
}

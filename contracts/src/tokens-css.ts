/* A design's tokens as CSS custom properties: `color.bg` is `--color-bg`. `tokensCss` is one block for
   every skin and one for each, under `data-skin`: the live frame draws with it and a handoff carries it,
   so both hold the same values. `appTokensCss` is the file an app takes with `beetle-design sync`. */

export interface TokenSets {
  all: Readonly<Record<string, string>>;
  skins: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

type Set = Readonly<Record<string, string>>;

const block = (selector: string, set: Set) => {
  const lines = Object.entries(set).map(([name, value]) => `  --${name.replaceAll('.', '-')}: ${value};\n`);
  return `${selector} {\n${lines.join('')}}\n`;
};

export function tokensCss({ all, skins }: TokenSets): string {
  return (
    block(':root', all) +
    Object.entries(skins)
      .map(([skin, set]) => block(`[data-skin='${skin}']`, set))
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

/** Why a token value could reach past its own declaration; undefined when it cannot. */
export function tokenValueProblem(value: string): string | undefined {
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
  const system = others
    .filter((skin) => skin === 'light' || skin === 'dark')
    .map((skin) => {
      const lines = block(':root:not([data-theme])', skins[skin] as Set).trimEnd();
      return `@media (prefers-color-scheme: ${skin}) {\n  ${lines.replaceAll('\n', '\n  ')}\n}\n`;
    });
  const themes = [first, ...others]
    .filter((skin) => skins[skin])
    .map((skin) => block(`[data-theme='${skin}']`, skins[skin] as Set));
  return [
    '/* Design tokens from Beetle Design, format 1. Written by `beetle-design sync`: do not edit. */\n',
    block(':root', { ...all, ...skins[first] }),
    ...system,
    ...themes,
  ].join('');
}

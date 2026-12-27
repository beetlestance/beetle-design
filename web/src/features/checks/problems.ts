/* One problem of Checks, said the same way on both sides, and how problems and screens are put in
   order. A problem is listed once however many states, themes and sizes it is in. */

export const SEVERITIES = ['broken', 'error', 'warning'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const SEVERITY_NAMES: Record<Severity, string> = { broken: 'Broken', error: 'Error', warning: 'Warning' };

/** Somewhere a problem happens, to look at it there. */
export interface Place {
  key: string;
  label: string;
}

export interface Problem {
  /** Names it in the link. */
  key: string;
  /** Its screen's id. */
  screen: string;
  severity: Severity;
  /** What found it: "Accessibility", "Break UI". */
  kind: string;
  title: string;
  /** The line under it in the list: its screen, state and how many places. */
  where: string;
  places: Place[];
  /** Problems that share a picture have one; the view of it stays between them. */
  together?: string | undefined;
}

export interface ScreenRef {
  id: string;
  title: string;
  /** Said instead of a count where nothing is known to be wrong or right: "not scanned". */
  note?: string | undefined;
}

export interface RankedScreen extends ScreenRef {
  count: number;
  worst: Severity | undefined;
}

const rank = (severity: Severity) => SEVERITIES.indexOf(severity);

/** Worst first; else as found. */
export const worstProblems = <P extends Problem>(problems: readonly P[]): P[] =>
  [...problems].sort((a, b) => rank(a.severity) - rank(b.severity));

/** The screens with something to say, worst first and then by how much, and the clean ones. */
export function rankScreens(screens: readonly ScreenRef[], problems: readonly Problem[]) {
  const all = screens.map((screen): RankedScreen => {
    const own = worstProblems(problems.filter((p) => p.screen === screen.id));
    return { ...screen, count: own.length, worst: own[0]?.severity };
  });
  const order = (s: RankedScreen) => (s.worst ? rank(s.worst) : SEVERITIES.length);
  return {
    ranked: all.filter((s) => s.count > 0 || s.note).sort((a, b) => order(a) - order(b) || b.count - a.count),
    clean: all.filter((s) => s.count === 0 && !s.note),
  };
}

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export const counted = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** One state's name, else how many. */
export const statesSaid = (names: readonly string[]) => {
  const own = [...new Set(names)];
  return own.length === 1 ? (own[0] as string) : counted(own.length, 'state');
};

/** The themes or sizes a problem was seen in, of all there are. */
export interface Seen {
  seen: ReadonlySet<string>;
  all: readonly { id: string; label: string }[];
}

/** "in 2 places: Light, Desktop and Tablet"; a theme or size is named only where not all of them. */
export function placesSaid(n: number, axes: readonly Seen[]): string {
  const names = axes.flatMap(({ seen, all }) =>
    seen.size === 0 || all.every((x) => seen.has(x.id)) ? [] : all.filter((x) => seen.has(x.id)).map((x) => x.label),
  );
  const said = `in ${counted(n, 'place')}`;
  return names.length > 0 ? `${said}: ${list.format(names)}` : said;
}

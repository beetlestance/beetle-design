/* The files of a screen kept as a folder: its states.json, the parts each state shows and the markup
   they make together. Problems are the checks' to say (backend/src/domain/folder-checks.ts); what
   cannot be read is left out here. */

export type Files = ReadonlyMap<string, string>;

/** A component that only one screen places: the screen, then its name. */
export const OWN_COMPONENT = /^screens\/([a-z0-9-]+)\/components\/([a-z0-9-]+)\.html$/;

export interface FolderState {
  id: string;
  open: string | null;
  /** By place, the file that fills it (`views/board`), the screen's own choice included. */
  show: Record<string, string | null>;
  /** The data files read over `data/default.json`, in order. */
  data: string[];
  /** What the state itself says of both, over the screen's: what it lays over another state. */
  own: Pick<FolderState, 'show' | 'data'>;
}

/** Where a line was written. */
export interface Line {
  path: string;
  line: number;
}

type Json = Record<string, unknown>;

export function readJson(text: string | undefined): Json | undefined {
  if (text === undefined) return undefined;
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === 'object' && value !== null ? (value as Json) : undefined;
  } catch {
    return undefined;
  }
}

/** The screens with a folder, by name. */
export const screenFolders = (files: Files): string[] =>
  [...new Set([...files.keys()].flatMap((path) => /^screens\/([a-z0-9-]+)\//.exec(path)?.[1] ?? []))].sort();

const names = (v: unknown): string[] =>
  (Array.isArray(v) ? v : v === undefined ? [] : [v]).filter((name): name is string => typeof name === 'string');

export function statesOf(files: Files, screen: string): FolderState[] {
  const said = readJson(files.get(`screens/${screen}/states.json`));
  const base = (said?.show ?? {}) as FolderState['show'];
  return (Array.isArray(said?.states) ? (said.states as Json[]) : []).map((state) => {
    const own = { show: (state.show ?? {}) as FolderState['show'], data: names(state.data) };
    return {
      id: String(state.id),
      open: typeof state.open === 'string' ? state.open : null,
      show: { ...base, ...own.show },
      data: [...names(said?.data), ...own.data],
      own,
    };
  });
}

/** One state with others of its screen laid over it, the later over the earlier: each adds what it
    says itself, not what the screen says for all. */
export const laidOver = (under: FolderState, over: readonly FolderState[]): FolderState =>
  over.reduce(
    (at, { open, own }) => ({
      ...at,
      open: open ?? at.open,
      show: { ...at.show, ...own.show },
      data: [...at.data, ...own.data],
    }),
    under,
  );

/** Whether the state says nothing of its own, so that laying another over it gives that other. */
export const saysNothing = ({ open, own }: FolderState) =>
  open === null && own.data.length === 0 && Object.keys(own.show).length === 0;

const inQuotes = `(?:"[^"]*"|'[^']*'|[^'">])*`;
const PART = new RegExp(`<slot\\b(${inQuotes})>\\s*</slot\\s*>`, 'g');
export const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag)?.slice(1).find(Boolean);

/** What stands around a part that goes into a slot of the use around it: a slot without a name,
    which the runtime takes away. */
const wrapper = (tag: string): [open: string, close: string] => {
  const slot = attribute(tag, 'slot');
  return slot ? [`<slot slot="${slot}">`, '</slot>'] : ['', ''];
};

/** The places a file offers, with the line each is on. */
export const placesIn = (text: string): { name: string; line: number }[] =>
  [...text.matchAll(PART)].map((found) => ({
    name: attribute(found[1] ?? '', 'name') ?? '',
    line: text.slice(0, found.index).split('\n').length,
  }));

export const partPath = (screen: string, part: string) => `screens/${screen}/${part}.html`;

/** How deep parts may be inside parts. */
export const deepestPart = 3;

/** The markup of the screen's index with each place filled by what `show` names. */
export function partsIn(files: Files, screen: string, show: FolderState['show']): { text: string; files: string[] } {
  const index = `screens/${screen}/index.html`;
  const used = [index];
  const filled = (path: string, depth: number): string =>
    (files.get(path) ?? '').trim().replace(PART, (_all, tag: string) => {
      const part = show[attribute(tag, 'name') ?? ''];
      const [open, close] = wrapper(tag);
      if (!part || depth >= deepestPart) return open + close;
      const file = partPath(screen, part);
      used.push(file);
      return open + filled(file, depth + 1) + close;
    });
  return { text: filled(index, 0), files: used };
}

/** The screen's index with each place filled by every part some state shows there. Each file is in it
    once and each line of it is a line of one file. */
export function unionOf(files: Files, screen: string, states: readonly FolderState[]) {
  const shown = new Map<string, Set<string>>();
  for (const { show } of states)
    for (const [place, part] of Object.entries(show))
      if (part) shown.set(place, (shown.get(place) ?? new Set()).add(part));
  const out: string[] = [];
  const lines: Line[] = [];
  const used = new Set<string>();
  const add = (path: string, depth: number) => {
    if (used.has(path) || depth > deepestPart) return;
    used.add(path);
    const text = files.get(path) ?? '';
    let from = 0;
    const put = (to: number) => {
      const first = text.slice(0, from).split('\n').length;
      text
        .slice(from, to)
        .split('\n')
        .forEach((line, i) => {
          out.push(line);
          lines.push({ path, line: first + i });
        });
    };
    const own = (line: string) => {
      if (!line) return;
      out.push(line);
      lines.push({ path, line: text.slice(0, from).split('\n').length });
    };
    for (const found of text.matchAll(PART)) {
      put(found.index);
      from = found.index + found[0].length;
      const [open, close] = wrapper(found[1] ?? '');
      own(open);
      for (const part of shown.get(attribute(found[1] ?? '', 'name') ?? '') ?? [])
        add(partPath(screen, part), depth + 1);
      own(close);
    }
    put(text.length);
  };
  add(`screens/${screen}/index.html`, 0);
  return { text: out.join('\n'), lines, files: used };
}

export const idsIn = (text: string): string[] =>
  [...text.matchAll(/\sdata-id\s*=\s*["']([^"']+)["']/g)].map((m) => m[1] as string);

/** Whether the file is the screen's own markup, which shares one set of ids; its components do not. */
const isPageFile = (path: string, folder: string) =>
  path.startsWith(folder) && path.endsWith('.html') && !OWN_COMPONENT.test(path);

/** The ids the other files of the same folder screen write; none for any other file. */
export function idsBeside(files: Files, path: string): string[] {
  const folder = /^screens\/[a-z0-9-]+\//.exec(path)?.[0];
  if (folder === undefined || OWN_COMPONENT.test(path)) return [];
  const others = [...files.keys()].filter((p) => p !== path && isPageFile(p, folder));
  return others.flatMap((p) => idsIn(files.get(p) ?? ''));
}

/** The file of a folder screen that writes the element; the path itself for any other file, and for an
    element no file writes. */
export function fileHolding(files: Files, path: string, id: string): string {
  const screen = /^screens\/([a-z0-9-]+)\.html$/.exec(path)?.[1];
  if (screen === undefined || files.has(path)) return sourceOf(files, path);
  const own = [...files.keys()].filter((p) => isPageFile(p, `screens/${screen}/`));
  return own.find((p) => idsIn(files.get(p) ?? '').includes(id)) ?? path;
}

/** The file of a component or layout, whichever folder it is in, a screen's included. */
function sourceOf(files: Files, path: string): string {
  const name = /^components\/([a-z0-9-]+\.html)$/.exec(path)?.[1];
  if (name === undefined || files.has(path)) return path;
  const held = (p: string) =>
    p === `layouts/${name}` ||
    p === `patterns/${name}` ||
    (p.startsWith('components/') && p.endsWith(`/${name}`)) ||
    `${OWN_COMPONENT.exec(p)?.[2]}.html` === name;
  return [...files.keys()].find(held) ?? path;
}

const TYPES: Record<string, string> = { svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png' };

/** The path is a picture kept as base64, since a design's files are text. */
export const isBase64 = (path: string): boolean => /^(design\/)?assets\/.+\.(webp|png)$/.test(path);

/** A picture as an address the page can draw by itself. Only SVG is text; the others are base64. */
function pictureOf(files: Files, path: string): string {
  const text = files.get(path);
  const type = path.slice(path.lastIndexOf('.') + 1);
  if (text === undefined) return path;
  return type === 'svg'
    ? `data:${TYPES.svg},${encodeURIComponent(text)}`
    : `data:${TYPES[type]};base64,${text.replace(/\s/g, '')}`;
}

/** Markup as the runtime reads it: pictures are in place. */
export function readable(files: Files, text: string): string {
  if (!text.includes('assets/')) return text;
  return text.replace(
    /(\ssrc\s*=\s*)(["'])(assets\/[a-z0-9-]+\.(?:svg|webp|png))\2/g,
    (_all, before: string, quote: string, path: string) => `${before}${quote}${pictureOf(files, path)}${quote}`,
  );
}

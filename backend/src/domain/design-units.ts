/* What is approved beside states: a component, and each page of the Stylesheet section
   (docs/system/designs.md#approving-components-and-pages). Here: what each covers in a version, and a
   version with some of them put back as another has them. Pure. */
import { usedBy } from '@beetle-design/contracts/attributes';
import {
  iconComponent,
  iconKinds,
  stylePageOf,
  stylesheetPages,
  drawnPieces,
  isBrandColour,
  type DrawnPiece,
  type DesignInteractionApproval,
  type DesignPartApproval,
  type DesignPartRef,
} from '@beetle-design/contracts';
import { KIND_ATTR } from '@beetle-design/contracts/attributes';
import { rulesOf } from './css-rules.js';
import type { Element } from './design-html.js';
import type { Files } from './handoff-parts.js';
import type { Memo } from './screen-differs.js';

export type PartRef = DesignPartRef;

export const pageIds: readonly string[] = stylesheetPages;

export const partKey = ({ kind, name }: { kind: string; name: string }): string => `${kind}/${name}`;

/** A row of the approvals' table, which holds interactions' beside those of parts. */
export type StoredApproval = DesignPartApproval | DesignInteractionApproval;

export function approvalsOf(rows: readonly StoredApproval[]) {
  const parts: DesignPartApproval[] = [];
  const interactions: DesignInteractionApproval[] = [];
  for (const row of rows) {
    if (row.kind === 'interaction') interactions.push(row);
    else parts.push(row);
  }
  return { parts, interactions };
}

const componentPath = /^components\/([a-z0-9][a-z0-9-]*)\.html$/;
export const componentFile = (name: string) => `components/${name}.html`;

/** What the elements of a component's template say in `data-kind`, in the order written. */
function kindsSaid(source: string, memo: Memo): string[] {
  const template = memo.elements(source).find((el) => el.tag === 'template');
  const inside = (el: Element): string[] =>
    el.children.flatMap((child) => [
      child.attrs.get(KIND_ATTR) ?? '',
      // A template inside it is not drawn, so what it holds names nothing.
      ...(child.tag === 'template' ? [] : inside(child)),
    ]);
  return template ? inside(template) : [];
}

/** Whether the Icons page shows `icon`, which then is not a component to approve. */
export function hasIcons(files: Files, memo: Memo): boolean {
  const source = files.get(componentFile(iconComponent)) ?? '';
  return iconKinds(source, kindsSaid(source, memo)).length > 0;
}

/** `brand`, `artwork` or `piece` for a component whose template says `data-piece` (the first two
    also on the element in it); undefined for one that is a component. */
export function pieceOf(files: Files, path: string, memo: Memo): DrawnPiece | 'piece' | undefined {
  const text = files.get(path);
  const template = text === undefined ? undefined : memo.elements(text).find((el) => el.tag === 'template');
  const marked = [template, template?.children[0]];
  const drawn = drawnPieces.find((piece) => marked.some((el) => el?.attrs.get('data-piece') === piece));
  return drawn ?? (template?.attrs.has('data-piece') ? 'piece' : undefined);
}

const isDrawnPiece = (name: string): name is DrawnPiece => drawnPieces.some((piece) => piece === name);

/** The components a page of drawings shows. */
const drawnIn = (files: Files, piece: DrawnPiece, memo: Memo) =>
  [...files.keys()].filter((p) => componentPath.test(p) && pieceOf(files, p, memo) === piece).sort();

type Sets = Record<string, Record<string, string> | undefined>;
interface TokenFile {
  all?: Record<string, string>;
  skins?: Sets;
}

const tokensIn = (files: Files): TokenFile => JSON.parse(files.get('tokens.json') ?? '{}') as TokenFile;

/** The set's tokens that are on the page, or those that are not. */
const named = (set: Record<string, string> | undefined, page: string, on: boolean) =>
  Object.entries(set ?? {}).filter(([name]) => (stylePageOf(name) === page) === on);

/** The page's tokens as `name in skin` to value. */
function tokenValues(files: Files, page: string): Map<string, string> {
  const { all, skins = {} } = tokensIn(files);
  const sets: [string, Record<string, string> | undefined][] = [['all', all], ...Object.entries(skins)];
  return new Map(
    sets.flatMap(([skin, set]) => named(set, page, true).map(([name, value]) => [`${name} (${skin})`, value] as const)),
  );
}

const keyframes = /^@(-\w+-)?keyframes\b/i;

/** The movements the Motion page shows beside its tokens. */
const motionsIn = (files: Files): [string, string][] =>
  rulesOf(files.get('styles/motion.css') ?? '')
    .filter((rule) => keyframes.test(rule.selector))
    .map((rule) => [rule.selector, rule.body]);

/** The pieces a component draws, also through other pieces, without the brand and artwork, which
    their pages cover. A component it places is approved by itself. */
function piecesIn(files: Files, path: string, memo: Memo, found: Set<string>): Set<string> {
  for (const el of memo.elements(files.get(path) ?? '')) {
    const name = usedBy(el.tag);
    if (name === undefined) continue;
    const used = componentFile(name);
    if (found.has(used) || pieceOf(files, used, memo) !== 'piece') continue;
    found.add(used);
    piecesIn(files, used, memo, found);
  }
  return found;
}

/** The Brand page also shows the brand colours, so a change of one ends its approval too. */
function drawnCover(files: Files, piece: DrawnPiece, drawings: Map<string, string>): Map<string, string> {
  if (piece !== 'brand' || drawings.size === 0) return drawings;
  const colours = [...tokenValues(files, 'colours')].filter(([name]) => isBrandColour(name));
  return new Map([...drawings, ...colours]);
}

/** What the part covers in a version, by file or token; empty when there is nothing of it there. */
export function coverOf(files: Files, { kind, name }: PartRef, memo: Memo): Map<string, string> {
  const paths = (list: string[]) => new Map(list.flatMap((p) => (files.has(p) ? [[p, files.get(p) ?? '']] : [])));
  if (kind === 'component') {
    const own = componentFile(name);
    if ((name === iconComponent && hasIcons(files, memo)) || !files.has(own) || pieceOf(files, own, memo))
      return new Map();
    return paths([own, ...[...piecesIn(files, own, memo, new Set())].sort()]);
  }
  if (name === 'icons') return paths(hasIcons(files, memo) ? [componentFile(iconComponent)] : []);
  if (isDrawnPiece(name)) return drawnCover(files, name, paths(drawnIn(files, name, memo)));
  const tokens = tokenValues(files, name);
  if (name !== 'motion') return tokens;
  return new Map([...tokens, ...motionsIn(files)]);
}

/** The files or tokens of the part that differ between two versions of it. */
export function changedBetween(before: Map<string, string>, after: Map<string, string>): string[] {
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((key) => before.get(key) !== after.get(key)).sort();
}

/** Everything a version could have approved. */
export function partsIn(files: Files, memo: Memo): PartRef[] {
  const components = [...files.keys()]
    .flatMap((path) => componentPath.exec(path)?.[1] ?? [])
    .sort()
    .map((name) => ({ kind: 'component' as const, name }));
  const pages = pageIds.map((name) => ({ kind: 'page' as const, name }));
  return [...components, ...pages].filter((ref) => coverOf(files, ref, memo).size > 0);
}

/** The part's files, to be put back: a component's own file only, since a piece is nobody's. */
function filesOfPart(before: Files, after: Files, { kind, name }: PartRef, memo: Memo): string[] {
  if (kind === 'component') return [componentFile(name)];
  if (name === 'icons') return [componentFile(iconComponent)];
  if (!isDrawnPiece(name)) return [];
  return [...new Set([...drawnIn(before, name, memo), ...drawnIn(after, name, memo)])];
}

function putTokens(target: TokenFile, from: TokenFile, page: string): TokenFile {
  const put = (now: Record<string, string> | undefined, was: Record<string, string> | undefined) =>
    Object.fromEntries([...named(now, page, false), ...named(was, page, true)]);
  const skins = Object.fromEntries(
    Object.entries(target.skins ?? {}).map(([skin, set]) => [skin, put(set, from.skins?.[skin])]),
  );
  return { all: put(target.all, from.all), skins };
}

/** `after` with these parts as `before` has them: its files, or its tokens of the page. */
export function withPartsOf(before: Files, after: Files, parts: readonly PartRef[], memo: Memo): Files {
  const out = new Map(after);
  for (const ref of parts) {
    for (const path of filesOfPart(before, after, ref, memo)) {
      const text = before.get(path);
      if (text === undefined) out.delete(path);
      else out.set(path, text);
    }
    // The brand colours are put back with Colours, whose tokens they are.
    if (ref.kind !== 'page' || ref.name === 'icons' || isDrawnPiece(ref.name)) continue;
    out.set('tokens.json', JSON.stringify(putTokens(tokensIn(out), tokensIn(before), ref.name)));
  }
  return out;
}

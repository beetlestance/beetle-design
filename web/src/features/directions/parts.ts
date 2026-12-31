/* A component or Stylesheet page across today's design and the variants: which there are, which the
   link puts on the stage, and whether a variant changes one from the version it began from. What
   counts as changed is what Changed counts: a component's own file or one it places
   (design/changed/components.ts), a page's items (stylesheet/pages.ts). Pure. */
import type { DesignPartRef } from '@beetle-design/contracts';
import { changedSince } from '../design/changed/components.js';
import { componentPages, pageOf } from '../design/componentSheets.js';
import { titleOf, type Design } from '../design/model.js';
import { pageChanged, pageOfComponent, pagesOf } from '../design/stylesheet/pages.js';

/** A component, or the sheet it shares, or a Stylesheet page. */
export interface VariantPart {
  ref: DesignPartRef;
  /** One for the page it is shown on, whichever of a sheet's components the link names. */
  key: string;
  title: string;
  /** The components on it; a Stylesheet page has its own id alone. */
  names: string[];
  sheet: boolean;
}

export interface PartLists {
  components: VariantPart[];
  pages: VariantPart[];
}

const keyOf = (kind: DesignPartRef['kind'], key: string) => `${kind}/${key}`;

/** Every part any of the designs has, the first design's first; a sheet has the components of all. */
export function listParts(designs: readonly Design[], skin: string): PartLists {
  const components = new Map<string, VariantPart>();
  const pages = new Map<string, VariantPart>();
  for (const design of designs) {
    for (const { key, title, names, sheet } of componentPages(design)) {
      const found = components.get(key);
      if (found) found.names = [...new Set([...found.names, ...names])];
      else
        components.set(key, {
          ref: { kind: 'component', name: names[0] as string },
          key: keyOf('component', key),
          title,
          names: [...names],
          sheet,
        });
    }
    for (const { id, title } of pagesOf(design, skin))
      pages.set(id, {
        ref: { kind: 'page', name: id },
        key: keyOf('page', id),
        title,
        names: [id],
        sheet: false,
      });
  }
  const byTitle = [...components.values()].sort((a, b) => a.title.localeCompare(b.title));
  return { components: byTitle, pages: [...pages.values()] };
}

/** The listed part a link means; one that is not listed, such as a piece, stands alone. */
export function partNamed({ components, pages }: PartLists, ref: DesignPartRef): VariantPart {
  const { kind, name } = ref;
  const found = (kind === 'page' ? pages : components).find((p) => p.names.includes(name));
  return found ?? { ref, key: keyOf(kind, name), title: titleOf(name), names: [name], sheet: false };
}

/** The part the link puts on the stage. A component may be only a variant's, so it need not be in
    today's design; an icon or artwork is on its page. */
export function linkedPart(today: Design, params: URLSearchParams): DesignPartRef | undefined {
  const style = params.get('style');
  if (style !== null) return { kind: 'page', name: style };
  const name = params.get('component');
  if (name === null) return undefined;
  const piece = Object.hasOwn(today.components, name) ? pageOfComponent(today, name) : undefined;
  return piece ? { kind: 'page', name: piece } : { kind: 'component', name };
}

export function hasPart(design: Design, part: VariantPart, skin: string): boolean {
  if (part.ref.kind === 'page') return pagesOf(design, skin).some((p) => p.id === part.ref.name);
  return part.names.some((name) => Object.hasOwn(design.components, name));
}

const changes = new WeakMap<Design, WeakMap<Design, Set<string>>>();

/** The components of either design that are not as they were, the removed ones among them. */
function componentsChanged(design: Design, base: Design): Set<string> {
  const mine = changes.get(design) ?? new WeakMap<Design, Set<string>>();
  changes.set(design, mine);
  let found = mine.get(base);
  if (!found) {
    found = changedSince(design, base);
    for (const name of Object.keys(base.components)) if (!Object.hasOwn(design.components, name)) found.add(name);
    mine.set(base, found);
  }
  return found;
}

/** The components that stand on the part's page in either design. */
function membersOf(design: Design, base: Design, part: VariantPart): string[] {
  const on = [design, base].flatMap((d) =>
    part.names.flatMap((name) => (Object.hasOwn(d.components, name) ? pageOf(d, name).names : [])),
  );
  return [...new Set([...part.names, ...on])];
}

export function partChanged(design: Design, base: Design, part: VariantPart, skin: string): boolean {
  if (part.ref.kind === 'component') {
    const changed = componentsChanged(design, base);
    return membersOf(design, base, part).some((name) => changed.has(name));
  }
  const find = (d: Design) => pagesOf(d, skin).find((p) => p.id === part.ref.name);
  const [now, was] = [find(design), find(base)];
  return now ? pageChanged(now, was) : was !== undefined;
}

/** What choosing a part changes in the link; Compare and the variant in focus go along. */
export const toPart = ({ kind, name }: DesignPartRef): Record<string, string | undefined> => ({
  ...(kind === 'page'
    ? { style: name, component: undefined, list: 'stylesheet' }
    : { component: name, style: undefined, list: 'components' }),
  comment: undefined,
  finding: undefined,
  case: undefined,
  break: undefined,
  sel: undefined,
  run: undefined,
  as: undefined,
  back: undefined,
});

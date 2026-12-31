/* The Components and Stylesheet sections of the side panel of Compare on variants: every part of
   today's design and of the variants, each changed one saying how many change it. */
import type { RailSection } from '../../components/RailSections.js';
import type { Steps } from '../../components/StateSteps.js';
import type { TreeScreen, TreeState } from '../../components/screenRows.js';
import { componentSection } from '../design/componentSection.js';
import { asGroup, type Found } from '../design/railRows.js';
import { styleSection } from '../design/stylesheet/section.js';
import { useQueryChange } from '../design/view.js';
import type { Direction } from './data.js';
import { variantsSaid } from './model.js';
import { linkedPart, partNamed, toPart, type VariantPart } from './parts.js';
import type { Parts } from './useParts.js';
import type { Design } from '../design/model.js';

interface Rows {
  parts: Parts;
  open: readonly Direction[];
  /** The key of the part on the stage. */
  here: string | undefined;
  onPick: (part: VariantPart, name?: string) => void;
}

function rowOf({ parts, open, here, onPick }: Rows, part: VariantPart) {
  const looks = open.map((d) => parts.looks(d, part));
  const n = looks.filter((is) => is === 'differs').length;
  const unread = looks.includes('unread');
  const row: TreeState = {
    key: part.key,
    title: part.title,
    current: part.key === here,
    mark: n > 0 ? 'changed' : undefined,
    unsaid: n > 0,
    note: n > 0 ? variantsSaid(n) : unread ? 'not compared' : undefined,
    facts: n > 0 ? ['changed'] : [],
    unread,
    onPick: () => onPick(part),
  };
  return { ...row, names: part.names, goTo: (name: string) => onPick(part, name) };
}

export interface PartSections {
  sections: RailSection[];
  /** What the one filter counts besides the screens. */
  rows: TreeScreen[];
  steps: Record<string, Steps>;
  /** Where Enter goes when no screen is found. */
  first: (() => void) | undefined;
  /** A part is still being read. */
  settling: boolean;
}

export function usePartSections(today: Design, parts: Parts, open: readonly Direction[]) {
  const [params, change] = useQueryChange();
  const linked = linkedPart(today, params);
  const at: Rows = {
    parts,
    open,
    here: linked && partNamed(parts.lists, linked).key,
    onPick: (part, name) => change(toPart(name === undefined ? part.ref : { ...part.ref, name })),
  };
  const components = parts.lists.components.map((part) => rowOf(at, part));
  const pages = parts.lists.pages.map((part) => rowOf(at, part));
  const every = [...parts.lists.components, ...parts.lists.pages];
  const settling = every.some((part) => open.some((d) => parts.looks(d, part) === 'comparing'));
  return (found: Found): PartSections => {
    const listed = { components: componentSection(components, found), stylesheet: styleSection(pages, found) };
    return {
      sections: [listed.components.section, listed.stylesheet.section].flatMap((s) => s ?? []),
      rows: [...asGroup('components', components), ...asGroup('stylesheet', pages)],
      steps: { components: listed.components.steps, stylesheet: listed.stylesheet.steps },
      first: listed.components.found[0]?.onPick ?? listed.stylesheet.found[0]?.onPick,
      settling,
    };
  };
}

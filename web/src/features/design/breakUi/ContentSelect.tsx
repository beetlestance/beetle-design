/* The side panel's Content menu, one flat card: under "Content" the design's own, under "Break UI"
   its sets beside them, one of all these chosen, and then the conditions, each on or off with any
   content. A content of the design's own with a set's name (`Empty`) is listed once, in the set's
   place, and picking it there draws the design's. */
import type { MenuEntry } from '../../../components/Menu.js';
import { PanelChoice } from '../../../components/PanelChoice.js';
import type { Design } from '../model.js';
import { useQueryChange, type Change } from '../view.js';
import { CONTENT_SETS, conditionChoices, conditionsIn, setIn, toggled } from './link.js';

type Profile = Design['file']['profiles'][number];

interface Tried {
  entries: MenuEntry[];
  /** The design's own content listed among the sets. */
  named: ReadonlySet<string>;
}

/** Break UI's sets and the conditions, beside the design's own content. */
function useTried(design: Design, profile: string): Tried {
  const [params, change] = useQueryChange();
  const set = setIn(params);
  const on = conditionsIn(design, params);
  // Two versions held against each other are drawn with the design's own content alone.
  if (params.has('against')) return { entries: [], named: new Set() };
  // The first is what the design is drawn with, and stays under Content whatever its name.
  const own = new Map(design.file.profiles.slice(1).map((p): [string, Profile] => [p.label.toLowerCase(), p]));
  const named = new Set<string>();
  const sets = CONTENT_SETS.map((s) => {
    const mine = own.get(s.label.toLowerCase());
    if (mine) named.add(mine.id);
    return {
      // Apart from a design's own content of the same name.
      id: ` ${s.id}`,
      name: s.label,
      hint: mine ? 'The design’s own content' : s.says,
      checked: set === s.id || (!set && mine?.id === profile),
      onPick: () =>
        change({ ...(mine ? { profile: mine.id, content: undefined } : { content: s.id }), break: undefined }),
    };
  });
  const entries: MenuEntry[] = [
    { head: 'Break UI' },
    ...sets,
    'line',
    ...conditionChoices(design).map((c) => ({
      id: ` at ${c.id}`,
      name: c.label,
      checked: on.includes(c.id),
      toggle: true,
      stays: true,
      onPick: () => change(toggled(on, c.id)),
    })),
  ];
  return { entries, named };
}

export function ContentSelect({ design, profile }: { design: Design; profile: string }) {
  const [params, change] = useQueryChange();
  const { profiles } = design.file;
  const tried = useTried(design, profile);
  const set = tried.entries.length > 0 ? setIn(params) : undefined;
  const chosen = CONTENT_SETS.find((s) => s.id === set)?.label ?? profiles.find((p) => p.id === profile)?.label;
  const pick = (next: Change) => change({ ...next, break: undefined });
  const entries: MenuEntry[] = [
    ...profiles
      .filter((p) => !tried.named.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.label,
        checked: !set && p.id === profile,
        onPick: () => pick({ profile: p.id, content: undefined }),
      })),
    ...tried.entries,
  ];
  return <PanelChoice label="Content" icon="lines" chosen={chosen ?? profile} entries={entries} />;
}

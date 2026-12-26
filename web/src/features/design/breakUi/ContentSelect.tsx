/* The side panel's Content menu, one flat card: under "Content" the design's own, under "Break UI"
   its sets beside them, one of all these chosen, and then the conditions, each on or off with any
   content. */
import type { MenuEntry } from '../../../components/Menu.js';
import { PanelChoice } from '../../../components/PanelChoice.js';
import type { Design } from '../model.js';
import { useQueryChange, type Change } from '../view.js';
import { CONTENT_SETS, conditionChoices, conditionsIn, setIn, toggled } from './link.js';

/** Break UI's sets and the conditions, beside the design's own content. */
function useTried(design: Design): MenuEntry[] {
  const [params, change] = useQueryChange();
  const set = setIn(params);
  const on = conditionsIn(design, params);
  // Two versions held against each other are drawn with the design's own content alone.
  if (params.has('against')) return [];
  return [
    { head: 'Break UI' },
    ...CONTENT_SETS.map((s) => ({
      // Apart from a design's own content of the same name.
      id: ` ${s.id}`,
      name: s.label,
      hint: s.says,
      checked: set === s.id,
      onPick: () => change({ content: s.id, break: undefined }),
    })),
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
}

export function ContentSelect({ design, profile }: { design: Design; profile: string }) {
  const [params, change] = useQueryChange();
  const { profiles } = design.file;
  const tried = useTried(design);
  const set = tried.length > 0 ? setIn(params) : undefined;
  const chosen = CONTENT_SETS.find((s) => s.id === set)?.label ?? profiles.find((p) => p.id === profile)?.label;
  const pick = (next: Change) => change({ ...next, break: undefined });
  const entries: MenuEntry[] = [
    ...profiles.map((p) => ({
      id: p.id,
      name: p.label,
      checked: !set && p.id === profile,
      onPick: () => pick({ profile: p.id, content: undefined }),
    })),
    ...tried,
  ];
  return <PanelChoice label="Content" icon="lines" chosen={chosen ?? profile} entries={entries} />;
}

/* The side panel's content choice: the design's own, then Break UI's sets beside them. No other
   place chooses content. */
import type { MenuEntry } from '../../../components/Menu.js';
import { PanelChoice } from '../../../components/PanelChoice.js';
import { useQueryChange, type Change } from '../view.js';
import { CONTENT_SETS, setIn } from './link.js';

export function ContentSelect(props: { profiles: readonly { id: string; label: string }[]; profile: string }) {
  const { profiles, profile } = props;
  const [params, change] = useQueryChange();
  const set = setIn(params);
  const chosen = CONTENT_SETS.find((s) => s.id === set)?.label ?? profiles.find((p) => p.id === profile)?.label;
  const pick = (next: Change) => change({ ...next, break: undefined });
  const entries: MenuEntry[] = [
    ...profiles.map((p) => ({
      id: p.id,
      name: p.label,
      checked: !set && p.id === profile,
      onPick: () => pick({ profile: p.id, content: undefined }),
    })),
    'line',
    {
      id: ' break',
      name: 'Break UI',
      menu: {
        heading: 'Break UI',
        entries: CONTENT_SETS.map((s) => ({
          id: s.id,
          name: s.label,
          hint: s.says,
          checked: set === s.id,
          onPick: () => pick({ content: s.id }),
        })),
      },
    },
  ];
  return <PanelChoice label="Content" icon="lines" chosen={chosen ?? profile} entries={entries} />;
}

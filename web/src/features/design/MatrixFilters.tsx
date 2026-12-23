/* The Matrix's screen, skin and viewport filters, kept in the link. One of each stays chosen. */
import type { Design } from './model.js';
import { useSheet } from './useSheet.js';

export type Filter = 'screens' | 'skins' | 'vps';

export interface Choices {
  screens: string[];
  skins: string[];
  vps: string[];
}

/** The ids the link chooses, in the design's order; none or only unknown ids is all of them. */
export function chosen(params: URLSearchParams, key: Filter, all: readonly { id: string }[]): string[] {
  const named = new Set(params.get(key)?.split(',') ?? []);
  const some = all.filter((x) => named.has(x.id));
  return (some.length ? some : all).map((x) => x.id);
}

export function MatrixFilters(props: {
  design: Design;
  choices: Choices;
  onChange: (key: Filter, ids: string[]) => void;
  open: boolean;
  onClose: () => void;
}) {
  const { design, choices, onChange, open, onClose } = props;
  const sheet = useSheet(open, onClose);
  const groups: [Filter, string, { id: string; label: string }[]][] = [
    ['screens', 'Screens', design.screens.map((s) => ({ id: s.id, label: s.title }))],
    ['skins', 'Skins', design.file.skins],
    ['vps', 'Viewports', design.file.viewports],
  ];
  const toggle = (key: Filter, id: string, all: { id: string }[]) => {
    const now = choices[key];
    const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
    if (next.length)
      onChange(
        key,
        all.map((x) => x.id).filter((x) => next.includes(x)),
      );
  };
  return (
    <aside
      ref={sheet}
      className={open ? 'dz-rail dz-filters is-open' : 'dz-rail dz-filters'}
      aria-label="Matrix filters"
    >
      <div className="dz-rail-head dz-narrow">
        <span>Filters</span>
        <button type="button" className="btn ghost" onClick={onClose}>
          Close
        </button>
      </div>
      {groups.map(([key, title, items]) => (
        <div key={key} role="group" aria-label={title}>
          <h2>{title}</h2>
          <div className="dz-chips">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="dz-chip"
                aria-pressed={choices[key].includes(item.id)}
                onClick={() => toggle(key, item.id, items)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </aside>
  );
}
